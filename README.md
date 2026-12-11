# Flash Dictionary

![Flash Dictionary Banner](screenshots/banner.png)

A Firefox add-on for quick dictionary lookups. Highlight 1–3 words on any page and click the floating button to look them up.

## Screenshots

| Instant Lookup | Multiple Dictionaries |
| :---: | :---: |
| ![Instant Lookup](screenshots/screenshot-1.png) | ![Multiple Dictionaries](screenshots/screenshot-2.png) |

| Floating Button & Context Menu | Clean Controls & History |
| :---: | :---: |
| ![Floating Button and Context Menu](screenshots/screenshot-3.png) | ![Clean Controls and History](screenshots/screenshot-4.png) |

## Features

- Floating lookup button rendered inside a Shadow DOM (auto light/dark theme, won't clash with page CSS).
- Only triggers on 1–3 word text selections; ignores editable fields (`<input>`, `<textarea>`, `<select>`, `contenteditable`), numbers, URLs, and emails.
- Opens lookups in a **new window** by default, or in a **new tab** next to the current tab — configurable in the toolbar popup.
- Reuses the open dictionary window/tab by default (won't hijack it if you navigated away to another site).
- Built-in presets: Cambridge (default), Oxford Learner's, Merriam-Webster, Wiktionary, Urban Dictionary, plus custom URL templates (`%s`).
- Right-click context menu fallback ("Look up '%s' in Flash Dictionary"), which still works when the floating button is toggled off.
- Recent lookup history (last 20 words) in the toolbar popup.

## Loading in Firefox

1. Go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and pick `manifest.json`.

## Tests

```bash
node --test tests/core.test.js
```
