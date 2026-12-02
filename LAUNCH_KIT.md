# ClipForAI Launch Kit — Chrome Web Store, Community & Backlink Assets

Ready-to-paste assets for publishing **ClipForAI** to the Chrome Web Store, syndicating technical backlinks, and launching authentically on developer & PKM communities.

---

## 1. Live URLs
- **Chrome Web Store (1-Click Install)**: `https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei`
- **Homepage (SEO Landing Page)**: `https://clipforai.app/`
- **Free Online Tool (HTML → Markdown)**: `https://clipforai.app/html-to-markdown`
- **Permission Audit Page**: `https://clipforai.app/claude-chrome-extension-privacy`
- **Privacy Policy URL (Required by Chrome Web Store)**: `https://clipforai.app/privacy`
- **Sitemap (Google Search Console)**: `https://clipforai.app/sitemap.xml`
- **Open-Source GitHub Repo (MIT)**: `https://github.com/windwhyhere/clipforai`
- **Dev.to / Hashnode Technical Article**: `./DEVTO_ARTICLE.md`
- **Local Extension Zip (generated via `bash scripts/package_ext.sh`)**: `dist/clipforai-extension.zip`

---

## 2. Chrome Web Store Listing Copy (Ready to Paste)

### Extension Name (≤ 75 chars, trademark-safe — kept unchanged to protect existing store keywords)
`ClipForAI — Privacy Clipper & Workspace for Claude, ChatGPT & Gemini`

### Short Description (≤ 132 chars — preserves all existing keywords + adds folders & NotebookLM)
`Zero-tracking clipper & folders for Claude, ChatGPT, Gemini & NotebookLM. Clip pages to Markdown, organize locally, export MD/PDF.`

### Detailed Description
```text
Want to use Claude, ChatGPT, Gemini, or NotebookLM with web pages without granting an extension access to your entire browsing history, mouse movements, or keystrokes?

ClipForAI is a lightweight, open-source, 100% local-first Chrome extension built for people who care about both speed and privacy.

KEY FEATURES
• On-Click Privacy Markdown Clipper
  Click ClipForAI on any webpage (or highlight a passage) to extract clean Markdown—stripping navigation bars, ads, cookie banners, and scripts. See token estimates instantly, optionally wrap with a reusable prompt, and send to Claude, ChatGPT, or Gemini in one click.

• Unified Local Workspace & Folders (Claude + ChatGPT + Gemini + NotebookLM)
  Organize important conversations and notebooks from claude.ai, chatgpt.com, gemini.google.com, and notebook.google.com (NotebookLM / Gemini Notebook) into local folders (including Gemini folders & NotebookLM research collections), add notes, search across all four platforms instantly, and export/import your workspace as JSON.

• Clean Local Markdown & PDF Export (Including NotebookLM PDF Export)
  Export any full AI conversation—plus Google NotebookLM / Gemini Notebook chats and open Studio notes—into Obsidian-ready Markdown (.md) or clean multi-page print-to-PDF directly inside your browser. Strips 3-pane sidebars, preserves inline citation numbers like [1], [2], and zero servers ever touch your chats or notes.

• Reusable Workflow Prompt Library
  Includes built-in research, product teardown, coding docs, and checklist prompts—plus custom templates with {{content}} injection.

STRICT PRIVACY ARCHITECTURE
• Zero browsing history permission
• Zero <all_urls> host permission
• Zero keystroke or mouse logging
• Zero external servers or analytics — everything stays in chrome.storage.local
• Open-source (MIT) for full auditability: https://github.com/windwhyhere/clipforai

Note: ClipForAI is an independent tool and is not affiliated with Anthropic, OpenAI, or Google.
```

### Category & Language
- **Category**: Productivity
- **Language**: English

---

## 3. Chrome Web Store Privacy Tab — Exact Permission Justifications

### Single Purpose Description
```text
ClipForAI helps users clip the active webpage into clean Markdown on click and locally organize, search, and export their conversations and notes on Claude, ChatGPT, Gemini, and NotebookLM.
```

### Permission Justifications
- **`activeTab`**:
  `Used solely to access the current tab's DOM on demand when the user explicitly clicks "Clip Active Tab" to convert the visible article or highlighted text into clean Markdown. Never accesses background tabs or browsing history.`
- **`scripting`**:
  `Used exclusively together with activeTab to inject the local Markdown extraction script (lib/markdown.js and content/clip.js) when the user initiates a manual page clip.`
- **`storage`**:
  `Used to persist the user's local folders, saved AI conversation bookmarks, custom prompt templates, and temporary clipped Markdown handoffs strictly inside chrome.storage.local on the user's device.`
- **Host permissions (`content_scripts` on `claude.ai`, `chatgpt.com`, `gemini.google.com`, `notebook.google.com`, `notebooklm.google.com`)**:
  `Scoped strictly to claude.ai, chatgpt.com, gemini.google.com, notebook.google.com, and notebooklm.google.com to render the optional local save/export dock, insert user-selected prompts or clipped Markdown into the chat composer, and extract visible conversation turns or open NotebookLM / Gemini Notebook notes locally for Markdown/PDF export.`
- **Remote code**: `No, I am not using remote code.`
- **Data usage certification**: Check all three boxes (does NOT collect/sell/transfer any user data).

---

## 4. Cold-Start Launch Post — `r/ClaudeAI`

**Title**:
`I built an open-source, activeTab-only Chrome extension for Claude (no history/keystroke permissions — also works with ChatGPT & Gemini)`

**Body**:
```text
After reading the permission breakdowns of autonomous AI browser extensions (browsing history, mouse position, keystroke logging, broad host access), I realized that for 90% of my daily workflow I don't want an agent clicking around my browser—I just want to:

1. Clip a webpage or highlighted passage into clean Markdown and send it to Claude without background page tracking
2. Organize my important Claude (plus ChatGPT & Gemini) threads into local folders and actually search them
3. Export a full conversation cleanly to Markdown (.md) or PDF without pasting through third-party servers

So I built **ClipForAI**, a tiny (~25 KB) open-source MV3 extension with strict minimal permissions:
- `permissions`: ONLY `activeTab`, `scripting`, and `storage`
- No `history`, no `<all_urls>`, zero remote servers, zero telemetry
- Content script only runs on `claude.ai`, `chatgpt.com`, and `gemini.google.com`
- Works on Free and Paid Claude plans

Chrome Web Store (Free): https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei
Full permission audit & site: https://clipforai.app/
Open-source code (MIT, easy to audit manifest.json): https://github.com/windwhyhere/clipforai

(You can also test the in-browser HTML-to-Markdown tool directly at https://clipforai.app/html-to-markdown without installing anything. Feedback on edge cases or privacy guarantees is super welcome!)
```

---

## 5. Community Post — `r/ObsidianMD` (Focus: Local Markdown Export)

**Title**:
`Built a zero-server Chrome extension to export Claude, ChatGPT & Gemini chats directly into clean Obsidian-ready Markdown`

**Body**:
```text
I keep my research and coding notes in Obsidian, and I kept getting annoyed by two things when archiving AI threads:
1. Official "Share" links create public URLs and don't give you clean local `.md` files.
2. Most AI export extensions ask for `<all_urls>` or route transcripts through external servers.

I put together a small open-source Chrome extension (**ClipForAI**) that runs 100% locally in your browser:
- Adds a minimal bottom-right dock on `claude.ai`, `chatgpt.com`, and `gemini.google.com`
- 1-click export of the full conversation to clean Markdown (`.md`) with preserved fenced code blocks, headings, and lists—ready to drop straight into an Obsidian vault
- Also includes an on-click `activeTab` web-to-Markdown clipper with a token estimator if you want to feed clean articles into an LLM
- Zero tracking, zero accounts, zero external servers (`activeTab`, `scripting`, `storage` only)

Chrome Web Store (Free): https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei
Open-source repo (MIT): https://github.com/windwhyhere/clipforai
Site & export guides: https://clipforai.app/export-claude-chat

If anyone wants specific YAML frontmatter fields (like `tags`, `platform`, `source_url`, `created`) in the exported `.md` file for Dataview, let me know and I'll add a toggle for it!
```

---

## 6. Show HN Submission (Hacker News)

**Title**:
`Show HN: ClipForAI – 25 KB activeTab-only Chrome clipper & local MD exporter for Claude, ChatGPT, Gemini`

**URL**:
`https://clipforai.app/` (or `https://github.com/windwhyhere/clipforai`)

**First Comment**:
```text
Hi HN, I built ClipForAI because I wanted a clean web-to-Markdown clipper and local conversation exporter for Claude, ChatGPT, and Gemini without granting `<all_urls>`, `history`, or sending anything to a third-party backend.

Chrome Web Store: https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei
GitHub (MIT): https://github.com/windwhyhere/clipforai

A few technical notes:
- Strict MV3 minimal permissions: only `activeTab`, `scripting`, and `storage`. Zero code runs on normal websites until you click the toolbar icon.
- Scoped `content_scripts` only on `claude.ai`, `chatgpt.com`, and `gemini.google.com` to provide a local folder workspace and `.md` / print-to-PDF export.
- Uses a 4-layer DOM extraction cascade (`extension/content/ai-bridge.js`) to survive frequent ChatGPT/Claude/Gemini frontend DOM changes.
- Zero dependencies, MIT licensed, ~25 KB zipped.

There's also a standalone browser-local HTML-to-Markdown converter + token estimator at https://clipforai.app/html-to-markdown if you want to try the conversion engine without installing an extension.

Happy to answer questions about MV3 permission scoping or DOM quirks across the three AI web apps!
```

---

## 7. Directory Submissions (High-DR Initial Backlinks)

Ready to submit now (both `clipforai.app` and the Chrome Web Store listing are live):
- **AlternativeTo** (`https://alternativeto.net/`): List **ClipForAI** as a free, open-source, privacy-focused alternative to *Claude in Chrome*, *WebChatGPT*, and *ChatGPT Exporter*. Tags: `Chrome Extension`, `Open Source`, `Privacy`, `Markdown`, `Claude`, `ChatGPT`, `Gemini`.
- **Dev.to** (`https://dev.to/new`) & **Hashnode**: Paste `./DEVTO_ARTICLE.md` verbatim, keeping `canonical_url: https://clipforai.app/claude-chrome-extension-privacy` so Google credits your main domain while passing discovery & referral traffic.
- **GitHub Topics** (already set via repo settings): `chrome-extension`, `claude`, `chatgpt`, `gemini`, `markdown`, `privacy`, `manifest-v3`, `obsidian`.
