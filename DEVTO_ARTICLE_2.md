---
title: "How to Export Full Google Gemini & Claude Chats to Clean Markdown & PDF Locally (No Share Links, No Google Docs)"
published: true
description: "Why native AI chat exports break real developer workflows, and the zero-dependency DOM-to-Markdown + @media print architecture behind a 26 KB activeTab-only Chrome exporter."
tags: ai, claude, gemini, productivity
canonical_url: https://clipforai.app/export-gemini-chat
---

If you use Google Gemini or Claude for architecture notes, debugging, or technical writing, getting a **single multi-turn conversation** cleanly into Obsidian, Notion, or a client PDF is still surprisingly frustrating:

- **Google Gemini** only exports *one response at a time* to Google Docs or Gmail drafts. Pressing `Ctrl+P` captures the left sidebar, clips long scrollable containers, and splits code blocks awkwardly across pages.
- **Claude** offers an official full-account JSON export—emailed later as a raw archive you have to parse with a script just to recover one conversation.
- **Web-based "Gemini share link to PDF" converters** ask you to turn a private thread into a public URL and send it to a third-party server.
- **Many Chrome exporter extensions** bundle 2–5 MB of scripts and request `<all_urls>` (*"Read and change all your data on all websites"*).

When building **[ClipForAI](https://clipforai.app/)** (~26 KB zipped, MIT open-source, `activeTab`-only), I wanted full-thread Markdown (`.md`) and clean PDF exports for [Google Gemini](https://clipforai.app/export-gemini-chat), [Claude](https://clipforai.app/export-claude-chat), and [ChatGPT](https://clipforai.app/export-chatgpt-chat) to run **100% locally in the browser** with zero dependencies and zero backend servers.

Here are the three vanilla JavaScript patterns that actually made local Gemini and Claude exports reliable.

---

## 1. Extract Turns with Deduplication & UI Chrome Stripping

The #1 bug in AI chat exporters is duplicated text and leaked UI labels (`Copy code`, `Edit`, `Regenerate`, hidden screen-reader labels).

Both `gemini.google.com` (Angular custom elements like `user-query` and `model-response`) and `claude.ai` (nested test-ID wrappers) frequently nest matching containers. Before converting any node to Markdown, **deduplicate ancestors** and clone-strip interactive chrome:

```js
function dedupeRoots(nodes) {
  const unique = [];
  for (const node of nodes) {
    if (!node) continue;
    const isNested = unique.some((parent) => parent.contains(node));
    if (!isNested) unique.push(node);
  }
  return unique;
}

function cleanTurnNode(node) {
  const clone = node.cloneNode(true);
  clone
    .querySelectorAll(
      "button, [role='button'], form, textarea, [contenteditable='true'], .sr-only, [aria-hidden='true']"
    )
    .forEach((el) => el.remove());
  return clone;
}
```

Why this matters in practice:
- On **Gemini**, you get clean user prompts and model replies without `"Show drafts"` or feedback toolbar buttons mixed into your Markdown.
- On **Claude**, copy-code headers and message action bars vanish before serialization, keeping fenced code blocks intact.

---

## 2. Preserve Fenced Code Blocks & Markdown Tables Without Heavy Libraries

You don't need a 150 KB HTML-to-Markdown dependency to get clean Obsidian/Notion `.md` output. Walking the cleaned DOM tree recursively handles 99% of LLM output cleanly if you pay attention to two edge cases:

1. **Detecting code block languages** from `class="language-ts"` / `class="lang-python"` on `<code>` inside `<pre>`, and falling back to plain triple backticks without escaping inner code characters.
2. **Normalizing HTML `<table>` elements** into GFM pipe tables (`| Col A | Col B |`), stripping stray newlines inside `<td>` cells so Obsidian and GitHub render the table instead of breaking it into raw pipes.

Here is the compact table serializer pattern:

```js
function tableToMarkdown(tableEl) {
  const rows = [...tableEl.querySelectorAll("tr")].map((tr) =>
    [...tr.querySelectorAll("th, td")].map((cell) =>
      cell.textContent.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim()
    )
  ).filter((r) => r.length > 0);

  if (!rows.length) return "";
  const colCount = Math.max(...rows.map((r) => r.length));
  const pad = (row) => Array.from({ length: colCount }, (_, i) => row[i] || "");
  const header = pad(rows[0]);
  const sep = header.map(() => "---");
  const body = rows.slice(1).map(pad);

  return [
    `| ${header.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...body.map((r) => `| ${r.join(" | ")} |`),
  ].join("\n");
}
```

---

## 3. Generate Clean Multi-Page PDFs Using Native Print CSS (0 KB PDF Library)

Shipping `html2canvas` + `jsPDF` bloats an extension by hundreds of kilobytes and produces blurry rasterized PDFs where you can't even select or search code snippets.

Instead, once you have clean structured turns, render a minimal standalone HTML document into a local print window with `@media print` rules and trigger `window.print()`:

```css
@page {
  margin: 16mm;
}
@media print {
  body {
    max-width: 740px;
    margin: 0 auto;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    line-height: 1.6;
    color: #181715;
  }
  pre, table, blockquote {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  pre {
    white-space: pre-wrap;
    word-break: break-word;
    background: #f6f5f2;
    padding: 10px 12px;
    border-radius: 6px;
  }
}
```

The result is a **vector, text-selectable, sidebar-free PDF** generated 100% on the user's machine—no public Gemini share link, no cloud converter, and no rasterized screenshots.

---

## Why Keep It `activeTab`-Only?

AI conversations often contain internal specs, client notes, or proprietary code. In Manifest V3, ClipForAI declares only three permissions:

- `activeTab` (for on-click webpage-to-Markdown clipping—zero code runs on normal websites until you click)
- `scripting` (injects the local clipper on demand)
- `storage` (stores local folders & bulk JSON workspace backups in `chrome.storage.local`)

Content scripts are scoped strictly to `gemini.google.com`, `claude.ai`, `chatgpt.com`, and `notebook.google.com` (`notebooklm.google.com`)—never `<all_urls>`, never `history`, and zero analytics.

---

## Try It or Inspect the Code

- **Gemini Exporter (Save Gemini Chats to PDF & Markdown)**: [Gemini to PDF & Markdown Export Guide](https://clipforai.app/export-gemini-chat)
- **Export Claude Chats as Clean Markdown (.md) & PDF**: [Claude Markdown & PDF Export Guide](https://clipforai.app/export-claude-chat)
- **ChatGPT to Markdown & PDF Extractor (No Share Links)**: [Export ChatGPT Chats to Markdown & PDF Guide](https://clipforai.app/export-chatgpt-chat)
- **Chrome Web Store (Free, ~26 KB)**: [Install ClipForAI](https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei)
- **MIT Open-Source Repo**: [github.com/windwhyhere/clipforai](https://github.com/windwhyhere/clipforai)

What's the nastiest DOM quirk you've hit when trying to archive long Gemini or Claude threads (nested code blocks, Artifacts, Canvas, or LaTeX math)? Drop it in the comments—I'm collecting real-world edge cases to harden the local extractor further.
