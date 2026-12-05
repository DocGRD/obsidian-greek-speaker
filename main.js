const { Plugin, Notice, PluginSettingTab, Setting, requestUrl, normalizePath } = require("obsidian");

const DIR = "Attachments/Audio/Greek";
const MAX_Q = 200;
const TTS = "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=el&q=";
// Placeholder until the real Ko-fi page is set. Keep in sync with manifest.json fundingUrl
// and .github/FUNDING.yml.
const FUNDING_URL = "https://ko-fi.com/PLACEHOLDER";
const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Referer": "https://translate.google.com/",
  "Accept": "audio/mpeg, audio/*;q=0.9, */*;q=0.8",
};
// Tiny silent WAV so the first tap can "unlock" playback on mobile before the download finishes.
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";

function isMp3(buf) {
  if (!buf) return false;
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 64) return false;
  // ID3 tag or MPEG frame sync
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true;
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return true;
  return false;
}

function concatBuffers(bufs) {
  const total = bufs.reduce((n, b) => n + b.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const b of bufs) {
    out.set(new Uint8Array(b), off);
    off += b.byteLength;
  }
  return out.buffer;
}

function splitText(text, max) {
  const t = String(text || "");
  if (t.length <= max) return [t];
  const parts = [];
  let i = 0;
  while (i < t.length) {
    let end = Math.min(i + max, t.length);
    if (end < t.length) {
      const sp = t.lastIndexOf(" ", end);
      if (sp > i) end = sp;
    }
    const piece = t.slice(i, end).trim();
    if (piece) parts.push(piece);
    i = end === i ? end + max : end;
  }
  return parts.length ? parts : [t.slice(0, max)];
}

function statusOf(errOrRes) {
  if (!errOrRes) return "";
  if (typeof errOrRes.status === "number") return errOrRes.status;
  if (typeof errOrRes.statusCode === "number") return errOrRes.statusCode;
  const m = String(errOrRes.message || errOrRes).match(/\b(?:status|HTTP)\s*:?\s*(\d{3})\b/i);
  return m ? m[1] : "";
}

function errDetail(step, err) {
  const status = statusOf(err);
  const msg = err && err.message ? String(err.message) : String(err || "unknown error");
  const bits = [];
  if (step) bits.push(step);
  if (status) bits.push("HTTP " + status);
  if (msg && !String(status).includes(String(msg)) && !/^HTTP\s*\d/i.test(msg)) bits.push(msg);
  return bits.length ? " (" + bits.join(", ") + ")" : "";
}

class GreekSpeakerSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("If you find this useful, you can give a gift")
      .setDesc("Greek Speaker is free and non-commercial, for personal study.")
      .addButton((button) => {
        button
          .setButtonText("Give a gift")
          .setCta()
          .onClick(() => {
            window.open(FUNDING_URL);
          });
      });
  }
}

module.exports = class GreekSpeaker extends Plugin {
  async onload() {
    this.addSettingTab(new GreekSpeakerSettingTab(this.app, this));

    this.registerMarkdownPostProcessor((el, ctx) => {
      el.querySelectorAll("a[href*='translate.google.com']").forEach((a) => {
        const href = a.getAttribute("href") || "";
        const m = href.match(/[?&]text=([^&]+)/);
        if (!m) return;
        let word;
        try { word = decodeURIComponent(m[1]); } catch (e) { return; }
        const btn = createEl("button", { text: "\u{1F50A}", cls: "greek-speaker-btn" });
        btn.setAttr("aria-label", "Speak " + word);
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          // Create and unlock the audio element inside the tap so mobile browsers allow later playback.
          const audio = new Audio();
          try {
            audio.src = SILENT_WAV;
            const unlock = audio.play();
            if (unlock && unlock.catch) unlock.catch(() => {});
          } catch (e) { /* unlock is best-effort */ }
          this.speak(audio, word, ctx.sourcePath);
        });
        a.replaceWith(btn);
      });
    });
  }

  keyFor(word, sourcePath) {
    const f = this.app.vault.getAbstractFileByPath(sourcePath);
    const fm = f && this.app.metadataCache.getFileCache(f)?.frontmatter;
    const strongs = fm && fm.strongs != null ? String(fm.strongs).trim() : "";
    if (strongs && !/^n\/?a$/i.test(strongs)) return DIR + "/" + strongs + ".mp3";
    return DIR + "/forms/" + word + ".mp3";
  }

  async speak(audio, word, sourcePath) {
    const adapter = this.app.vault.adapter;
    const path = normalizePath(this.keyFor(word, sourcePath));
    let step = "read";
    let data = null;
    let saved = false;
    try {
      if (await adapter.exists(path)) {
        data = await adapter.readBinary(path);
        if (!isMp3(data)) {
          console.warn("greek-speaker: cached file is not a valid MP3, re-downloading", path);
          data = null;
        }
      }
      if (!data) {
        step = "download";
        data = await this.downloadTts(word);
        step = "save";
        await this.saveBinary(path, data);
        saved = true;
      }
      step = "play";
      await this.playAudio(audio, path, data);
    } catch (e) {
      console.error("greek-speaker", step, word, e);
      if (step === "play" && saved) {
        new Notice("Saved audio for " + word + ", but couldn't play it yet. Tap again to play.");
      } else {
        new Notice("Couldn't " + step + " audio for " + word + errDetail(step, e));
      }
    }
  }

  async downloadTts(word) {
    const parts = splitText(word, MAX_Q);
    const bufs = [];
    for (const part of parts) {
      const url = TTS + encodeURIComponent(part);
      let res;
      try {
        res = await requestUrl({ url, headers: BROWSER_HEADERS, throw: false });
      } catch (e) {
        e.status = e.status || statusOf(e);
        throw e;
      }
      if (!res || res.status !== 200) {
        const err = new Error("Google TTS returned HTTP " + (res ? res.status : "no response"));
        err.status = res ? res.status : 0;
        throw err;
      }
      const ctype = String((res.headers && (res.headers["content-type"] || res.headers["Content-Type"])) || "").toLowerCase();
      const data = res.arrayBuffer;
      const bytes = data ? data.byteLength : 0;
      if (ctype && ctype.includes("text/html")) {
        const err = new Error("Google TTS returned a web page, not audio");
        err.status = res.status;
        throw err;
      }
      if (!isMp3(data)) {
        const err = new Error("response was not a valid MP3 (" + (ctype || "no content-type") + ", " + bytes + " bytes)");
        err.status = res.status;
        throw err;
      }
      bufs.push(data);
    }
    return bufs.length === 1 ? bufs[0] : concatBuffers(bufs);
  }

  async saveBinary(path, data) {
    const adapter = this.app.vault.adapter;
    const parts = path.split("/");
    parts.pop();
    let cur = "";
    for (const p of parts) {
      cur = cur ? cur + "/" + p : p;
      try {
        const exists = await adapter.exists(cur);
        if (!exists) await adapter.mkdir(cur);
      } catch (e) {
        // mkdir can throw if another tap created the folder first
      }
    }
    await adapter.writeBinary(path, data);
  }

  async playAudio(audio, path, data) {
    const tryPlay = async (src) => {
      audio.src = src;
      await audio.play();
    };
    try {
      const src = this.app.vault.adapter.getResourcePath(path);
      await tryPlay(src);
      return;
    } catch (e) {
      console.warn("greek-speaker: play via vault path failed, trying blob URL", e);
    }
    const blob = new Blob([data], { type: "audio/mpeg" });
    const url = URL.createObjectURL(blob);
    try {
      await tryPlay(url);
    } catch (e) {
      try { URL.revokeObjectURL(url); } catch (e2) {}
      throw e;
    }
  }
};
