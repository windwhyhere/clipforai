# ClipForAI

**Zero-tracking, minimal-permission Chrome MV3 extension for Claude, ChatGPT & Gemini.**

Clip any webpage or highlighted passage to clean Markdown on click, organize conversations across `claude.ai`, `chatgpt.com`, and `gemini.google.com` in unified local folders, and export full chats to Obsidian-ready Markdown (`.md`) or print-ready PDF—without ever sending your browsing history or chats to a third-party server.

- **Chrome Web Store (1-Click Install)**: [Add ClipForAI to Chrome — Free](https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei)
- **Website**: [https://clipforai.app](https://clipforai.app/)
- **Gemini Export Guide**: [Gemini Chat Exporter & Backup Chrome Extension (PDF, Markdown & Bulk JSON)](https://clipforai.app/export-gemini-chat)
- **Other Export Guides**: [Export ChatGPT to Markdown & PDF](https://clipforai.app/export-chatgpt-chat) · [Export Claude Chats as Markdown & PDF](https://clipforai.app/export-claude-chat) · [Export NotebookLM to PDF & Markdown](https://clipforai.app/export-notebooklm-to-pdf)
- **Free Online Tool (No Install)**: [HTML to Markdown Converter & Token Estimator](https://clipforai.app/html-to-markdown)
- **Permission Audit**: [Official Claude Chrome Extension vs. ClipForAI](https://clipforai.app/claude-chrome-extension-privacy)
- **License**: [MIT](./LICENSE)

---

## Permission Audit (`extension/manifest.json`)

Every permission requested by ClipForAI is visible in [`extension/manifest.json`](./extension/manifest.json) (48 lines total, zero remote code, zero analytics):

| Permission / Scope | Requested? | Purpose |
| :--- | :--- | :--- |
| `activeTab` | **Yes** | Reads ONLY the active tab DOM when you explicitly click **Clip Active Tab**. |
| `scripting` | **Yes** | Injects the local Markdown clipper (`lib/markdown.js`, `content/clip.js`) on click. |
| `storage` | **Yes** | Saves your local folders, chat bookmarks, and custom prompt templates in `chrome.storage.local`. |
| `content_scripts` | **Scoped AI hosts only** | Scoped strictly to `claude.ai`, `chatgpt.com`, `gemini.google.com`, `notebook.google.com`, and `notebooklm.google.com` for local save/export and prompt handoff. |
| `history` | **No** | Never requested. |
| `<all_urls>` / `webRequest` | **No** | Never requested. Zero background browsing access. |
| External backend / telemetry | **None** | Zero network requests to any ClipForAI server. |

---

## Key Features

- **On-Click Privacy Web Clipper**: Strips navigation bars, cookie banners, ads, and scripts directly in your tab. Preserves headings, links, tables, and fenced code blocks, estimates token count, and lets you wrap clips in reusable prompts before sending to **Claude**, **ChatGPT**, or **Gemini**.
- **Unified Local Workspace**: Organize threads across Claude, ChatGPT, and Gemini in local folders, search across all three platforms, and back up/restore as JSON.
- **Local Markdown & PDF Export**: Export full conversations from `claude.ai`, `chatgpt.com`, or `gemini.google.com` to clean `.md` or print-to-PDF without creating public share links or uploading chats to external servers.
- **Resilient Multi-Layer DOM Extractor**: Handles 2026 UI changes across Claude, ChatGPT, and Gemini with clean fallbacks in [`extension/content/ai-bridge.js`](./extension/content/ai-bridge.js).

---

## Install

### Option A: Chrome Web Store (Recommended — 1 Click)
Install directly on Chrome, Arc, Brave, or Edge:
**[ClipForAI on Chrome Web Store ↗](https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei)**

### Option B: Load Unpacked from Audited Source (30 Seconds)
If you prefer auditing and running directly from local source:

```bash
git clone https://github.com/windwhyhere/clipforai.git
```

1. Open `chrome://extensions` in Chrome, Arc, Brave, or Edge.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder inside this repository.
4. Pin **ClipForAI** to your toolbar, open any webpage, click **Clip Active Tab**, and send to **Claude**, **ChatGPT**, or **Gemini**.

---

## Repository Structure

```text
├── extension/              # Chrome MV3 extension (~25 KB packaged, zero dependencies)
│   ├── manifest.json       # Minimal permissions: activeTab, scripting, storage
│   ├── background.js       # On-click script injection & handoff coordinator
│   ├── content/            # ai-bridge.js (Claude/ChatGPT/Gemini dock) & clip.js
│   ├── lib/                # Local Markdown converter, prompt templates, storage helpers
│   └── popup/              # Extension popup UI
├── site/                   # Static SEO site & browser-local HTML→Markdown tool (clipforai.app)
├── scripts/package_ext.sh  # Deterministic Chrome Web Store .zip builder
└── tests/test_quietclip.mjs # Automated Node unit tests (Markdown, storage, SEO invariants)
```

---

## Run Tests & Build Zip

Requires Node.js 20+ (zero `npm install` needed):

```bash
# Run automated unit & SEO invariant tests
node --test tests/test_quietclip.mjs

# Build Chrome Web Store package -> dist/clipforai-extension.zip
bash scripts/package_ext.sh
```

Preview the static site locally:

```bash
python3 -m http.server 8770 --bind 127.0.0.1 --directory site
```

---

*Disclaimer: ClipForAI is an independent open-source project and is not affiliated with Anthropic, OpenAI, or Google.*
