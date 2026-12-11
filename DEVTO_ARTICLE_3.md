---
title: "Building a Zero-Dependency Pure-JS PKZIP & Obsidian Vault Exporter Inside a 30 KB Chrome Extension"
published: true
description: "How to generate valid .zip archives with CRC32, UTF-8 filenames, YAML frontmatter, and clickable INDEX.md wikilinks in ~110 lines of vanilla JS—no JSZip, no backend."
tags: javascript, chrome, obsidian, ai
---

When you archive AI research threads from Claude, ChatGPT, Google Gemini, or NotebookLM into Obsidian, exporting conversations **one by one** gets tedious fast.

Users asked for a 1-click **Bulk Obsidian Vault (`.zip`)** export directly from my open-source Chrome extension (**[ClipForAI](https://clipforai.app/)**), but I had two strict constraints:

1. **Zero remote backend** — conversations stay 100% in `chrome.storage.local` (still strictly `activeTab`, `scripting`, and `storage` permissions only).
2. **Zero bloated bundles** — I didn't want to pull in a 100 KB+ zip library just to bundle plain Markdown files.

It turns out the **PKZIP STORE format** (uncompressed entries with standard CRC32 checksums and UTF-8 flags) takes only ~110 lines of dependency-free JavaScript and opens natively on macOS, Windows, Linux, and Obsidian without a hiccup.

---

## 1. The 3 Binary Structures Every `.zip` Needs

A valid ZIP file is just three concatenated byte sequences:

1. **Local File Header (`0x04034b50`) + raw UTF-8 bytes** for each file
2. **Central Directory Header (`0x02014b50`)** repeating metadata + byte offsets for each file
3. **End of Central Directory (`0x06054b50`)** pointing to the Central Directory offset and total count

Two small details prevent 99% of cross-platform headaches:
- Set general-purpose bit flag **`0x0800`** (bit 11) in both the Local File Header and Central Directory Header so macOS Finder and Windows Explorer decode UTF-8 filenames (CJK, emojis, accented characters) properly.
- Use `DataView` with little-endian (`true`) writes and precompute a 256-entry IEEE `CRC32` table (`0xedb88320`) so every unzipper passes integrity verification (`zipfile.testzip() === None`).

```js
function createZipBytes(files) {
  const entries = [];
  const localParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new TextEncoder().encode(file.path.replace(/^\/+/, ""));
    const dataBytes = new TextEncoder().encode(file.content || "");
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);     // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true);      // method 0: STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);
    entries.push({ nameBytes, crc, size, offset });
    offset += lh.length + dataBytes.length;
  }
  // ...append Central Directory (0x02014b50) + EOCD (0x06054b50)
}
```

You can read the complete 110-line implementation in [`extension/lib/pro.js`](https://github.com/windwhyhere/clipforai/blob/main/extension/lib/pro.js).

---

## 2. Structuring an Obsidian-Ready Vault (`YAML Frontmatter + INDEX.md`)

Raw dumped `.md` files aren't immediately useful in Obsidian unless Dataview and Graph View can index them cleanly. For each saved conversation, we generate:

- **Folder-mirrored paths** (`research/paper-synthesis.md`, `product-seo/pricing-audit.md`) with automatic deduplication (`-2.md`)
- **Valid JSON-escaped YAML frontmatter** so quotes or colons in AI chat titles never break Obsidian's Properties parser:

```yaml
---
title: "Q4 Pricing Audit"
platform: "Claude"
folder: "Product & SEO"
source: "https://claude.ai/chat/..."
saved_at: "2026-12-11"
tags: [clipforai, ai-chat, claude, product-seo]
---
```

- **A root `INDEX.md` Map of Content (MOC)** grouping every exported thread by folder with clickable Obsidian wikilinks like `[[product-seo/q4-pricing-audit|Q4 Pricing Audit]]`.

We also added a **Merged Multi-Chat Research Brief (`.md`)** option that stitches an entire folder into a single Table-of-Contents Markdown document—handy when you want to drop 10 related Claude/Gemini threads straight into NotebookLM or print a single project dossier.

---

## 3. Verifying the Generated `.zip` in Automated Tests

In our Node test suite (`tests/test_quietclip.mjs`), we pipe the generated `Uint8Array` directly into Python's `zipfile.ZipFile` and assert `zf.testzip() is None` plus exact file paths and frontmatter tags. That catches any off-by-one header offset immediately.

---

## Try It Locally

- **Core Clipper & Single-Chat Exporter (Free, MIT Open Source)**: [ClipForAI on Chrome Web Store](https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei)
- **Pro Early Bird One-Time License ($12 lifetime, no subscription)** — Bulk Obsidian Vault `.zip`, Merged Research Briefs & full local transcript archival: [clipforai.app/#pricing](https://clipforai.app/#pricing)
- **Source Code**: [github.com/windwhyhere/clipforai](https://github.com/windwhyhere/clipforai)

If you use Dataview or a custom Obsidian folder convention, what frontmatter properties do you rely on most? Happy to add customizable templates next!
