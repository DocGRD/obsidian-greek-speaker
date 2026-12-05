# Greek Speaker

Greek Speaker is a free Obsidian plugin for personal, non-commercial study of Greek. It turns Greek pronunciation links in word notes into speaker buttons, and it caches the audio in the vault.

In preview, a link whose address contains `translate.google.com` and a `text` parameter is replaced with a speaker button. The button speaks the word from that parameter. The first successful play saves an MP3 in the vault. Later plays use the saved file.

```markdown
[λόγος](https://translate.google.com/?sl=el&tl=en&text=%CE%BB%CF%8C%CE%B3%CE%BF%CF%82)
```

Cached clips live under `Attachments/Audio/Greek/` in the vault:

- When the note's frontmatter `strongs` field is a Strong's number, the file is `Attachments/Audio/Greek/<strongs>.mp3`.
- When `strongs` is missing, empty, `n/a`, or `na`, the file is `Attachments/Audio/Greek/forms/<word>.mp3`.

A cached file that is not a valid MP3 is downloaded again.

## Audio source

Audio for words that are not already saved is fetched from Google's unofficial Translate text-to-speech endpoint. That endpoint is not a supported public API. It may change or stop working, and the plugin will then be unable to fetch audio for words that are not already saved.

This use is personal and non-commercial. After the first successful play, the clip is saved locally in the vault and is not fetched again unless that file is missing or not a valid MP3.

## Install

A Community Plugin directory listing may come later. For now, copy the folder into the vault, or install it with BRAT using this repository URL.

### Copy the folder

1. Download this repository.
2. Copy it into your vault as `.obsidian/plugins/greek-speaker`. The folder name must be `greek-speaker`.
3. That folder needs `main.js`, `manifest.json`, and `styles.css`.
4. Leave `data.json` out of the folder. That file is per-vault settings, written by Obsidian on your machine, and this repository ignores it.
5. In Obsidian, open **Settings → Community plugins**, turn off Restricted mode if it is on, and enable **Greek Speaker**.
6. Reload Obsidian if the plugin does not appear in the list.

### BRAT

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from Community plugins.
2. Run **BRAT: Add a beta plugin for testing**.
3. Enter this repository URL: `https://github.com/DocGRD/obsidian-greek-speaker`
4. Enable **Greek Speaker** under **Settings → Community plugins**.

BRAT installs `main.js`, `manifest.json`, and `styles.css` from a GitHub release. Until a release is published, use the folder copy above.

## Give a gift

Greek Speaker is free. If you find it useful, you can give a gift from **Settings → Greek Speaker**. The setting reads “If you find this useful, you can give a gift,” and the **Give a gift** button opens a Ko-fi page.

The Ko-fi address in this repository is a placeholder, `https://ko-fi.com/PLACEHOLDER`, until the real page is added.

## License

Released under the [MIT License](LICENSE).
