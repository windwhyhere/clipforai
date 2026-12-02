import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

const promptsMod = require(path.join(ROOT, "extension/lib/prompts.js"));
const md = require(path.join(ROOT, "extension/lib/markdown.js"));
const store = require(path.join(ROOT, "extension/lib/store.js"));

test("manifest.json enforces strict minimal-privacy permissions", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, "extension/manifest.json"), "utf8")
  );
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting", "storage"]);
  assert.equal(manifest.host_permissions, undefined);

  const forbidden = new Set([
    "history",
    "tabs",
    "webRequest",
    "debugger",
    "cookies",
    "<all_urls>",
  ]);
  for (const p of manifest.permissions) {
    assert.equal(forbidden.has(p), false, `Forbidden permission found: ${p}`);
  }

  const cs = manifest.content_scripts[0];
  assert.deepEqual(cs.matches, [
    "https://claude.ai/*",
    "https://chatgpt.com/*",
    "https://gemini.google.com/*",
    "https://notebook.google.com/*",
    "https://notebooklm.google.com/*",
  ]);
});

test("manifest name & description preserve core keywords and fit Chrome Web Store limits", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, "extension/manifest.json"), "utf8")
  );
  assert.ok(manifest.name.length > 0 && manifest.name.length <= 75);
  assert.match(manifest.name, /Claude.*ChatGPT.*Gemini/);
  assert.ok(manifest.description.length > 0 && manifest.description.length <= 132);
  assert.match(manifest.description, /Claude.*ChatGPT.*Gemini.*NotebookLM/);
  assert.match(manifest.description, /folders/i);
});

test("markdown formatter builds clean clipped pages, transcripts and filenames", () => {
  const clipped = md.formatClippedPage({
    title: "Claude Privacy Review",
    url: "https://example.com/claude",
    markdown: "  Line one\n\n\n\nLine two  ",
    clippedAt: "2026-11-28",
  });
  assert.equal(
    clipped,
    "# Claude Privacy Review\n> Source: https://example.com/claude · Clipped: 2026-11-28\n\nLine one\n\nLine two"
  );

  const transcript = md.formatChatTranscript({
    title: "MCP Architecture",
    platform: "Claude",
    url: "https://claude.ai/chat/123",
    exportedAt: "2026-11-28 22:00",
    messages: [
      { role: "user", content: "Compare permissions." },
      { role: "assistant", content: "Use activeTab only." },
    ],
  });
  assert.match(transcript, /^# MCP Architecture/);
  assert.match(transcript, /## User\n\nCompare permissions\./);
  assert.match(transcript, /## Claude\n\nUse activeTab only\./);

  const nbTranscript = md.formatChatTranscript({
    title: "Paper Synthesis",
    platform: "NotebookLM",
    url: "https://notebooklm.google.com/notebook/abc",
    exportedAt: "2026-12-02 00:10",
    messages: [
      { role: "note", heading: "Study Guide", content: "Key finding [1]." },
      { role: "user", content: "Summarize section 2." },
      { role: "assistant", content: "Section 2 shows zero tracking [2]." },
    ],
  });
  assert.match(nbTranscript, /## Study Guide\n\nKey finding \[1\]\./);
  assert.match(nbTranscript, /## NotebookLM\n\nSection 2 shows zero tracking \[2\]\./);

  assert.equal(md.slugifyFilename("Hello, Claude / World!", "md"), "hello-claude-world.md");
  assert.ok(md.estimateTokens("Hello world from ClipForAI") >= 5);
});

test("prompt template helper injects clipped Markdown cleanly", () => {
  const rendered = promptsMod.applyPromptTemplate(
    "Summarize:\n\n{{content}}",
    "# Doc\nBody"
  );
  assert.equal(rendered, "Summarize:\n\n# Doc\nBody");
  assert.equal(
    promptsMod.applyPromptTemplate("Explain clearly.", "Code snippet"),
    "Explain clearly.\n\nCode snippet"
  );
});

test("workspace store supports cross-platform folders, search, CRUD and safe deletion", () => {
  let ws = store.createEmptyWorkspace();
  assert.equal(store.detectPlatform("https://claude.ai/chat/abc"), "Claude");
  assert.equal(store.detectPlatform("https://chatgpt.com/c/123"), "ChatGPT");
  assert.equal(store.detectPlatform("https://gemini.google.com/app/xyz"), "Gemini");
  assert.equal(store.detectPlatform("https://notebook.google.com/notebook/n1"), "NotebookLM");
  assert.equal(store.detectPlatform("https://notebooklm.google.com/notebook/n1"), "NotebookLM");

  const added = store.addFolder(ws, "SEO Research");
  ws = added.workspace;
  const folderId = added.folderId;

  ws = store.upsertChat(ws, {
    url: "https://claude.ai/chat/1",
    title: "Privacy Clipper Plan",
    folderId,
    note: "KD 0 window",
    excerpt: "Use activeTab instead of history",
  });
  ws = store.upsertChat(ws, {
    url: "https://chatgpt.com/c/2",
    title: "Pricing Ideas",
    folderId: "inbox",
    note: "$19 one-time",
  });

  assert.equal(store.filterChats(ws, { platform: "Claude" }).length, 1);
  assert.equal(store.filterChats(ws, { folderId }).length, 1);
  assert.equal(store.filterChats(ws, { search: "activetab" }).length, 1);

  // Deleting a folder safely moves its chats to fallback folder rather than losing them
  ws = store.deleteFolder(ws, folderId);
  assert.equal(ws.chats.length, 2);
  assert.equal(ws.chats.find((c) => c.url === "https://claude.ai/chat/1").folderId, ws.folders[0].id);

  ws = store.addPrompt(ws, "My Teardown", "Product", "Analyze {{content}}");
  assert.equal(ws.prompts[0].title, "My Teardown");
  ws = store.deletePrompt(ws, ws.prompts[0].id);
  assert.notEqual(ws.prompts[0].title, "My Teardown");

  ws = store.removeChat(ws, "https://chatgpt.com/c/2");
  assert.equal(ws.chats.length, 1);
});

test("SEO landing page contains required structured data and privacy table", () => {
  const html = fs.readFileSync(path.join(ROOT, "site/index.html"), "utf8");
  assert.match(html, /SoftwareApplication/);
  assert.match(html, /FAQPage/);
  assert.match(html, /Claude Chrome Extension/i);
  assert.match(html, /activeTab/);
});

test("the converter and privacy audit use extensionless public URLs", () => {
  const site = path.join(ROOT, "site");
  const sitemap = fs.readFileSync(path.join(site, "sitemap.xml"), "utf8");
  const homepage = fs.readFileSync(path.join(site, "index.html"), "utf8");

  for (const slug of [
    "html-to-markdown",
    "claude-chrome-extension-privacy",
    "export-claude-chat",
    "export-chatgpt-chat",
    "export-gemini-chat",
    "export-notebooklm-to-pdf",
  ]) {
    const url = `https://clipforai.app/${slug}`;
    const page = fs.readFileSync(path.join(site, `${slug}.html`), "utf8");
    assert.ok(page.includes(`rel="canonical" href="${url}"`), `${slug} canonical`);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${slug} sitemap entry`);
    assert.ok(homepage.includes(`href="/${slug}"`), `${slug} homepage link`);
  }

  for (const file of fs.readdirSync(site).filter((name) => /\.(html|js|xml)$/.test(name))) {
    const content = fs.readFileSync(path.join(site, file), "utf8");
    assert.doesNotMatch(
      content,
      /\/(html-to-markdown|claude-chrome-extension-privacy|export-claude-chat|export-chatgpt-chat|export-gemini-chat|export-notebooklm-to-pdf)\.html\b/,
      file
    );
  }
});

test("worker permanently redirects www.clipforai.app to apex domain", async () => {
  const { default: worker } = await import("../worker.js");
  let passedThrough = false;
  const fakeEnv = {
    ASSETS: {
      async fetch(req) {
        passedThrough = true;
        return new Response("ok:" + new URL(req.url).pathname, { status: 200 });
      },
    },
  };

  const wwwRes = await worker.fetch(
    new Request("https://www.clipforai.app/html-to-markdown?ref=test"),
    fakeEnv
  );
  assert.equal(wwwRes.status, 301);
  assert.equal(
    wwwRes.headers.get("location"),
    "https://clipforai.app/html-to-markdown?ref=test"
  );
  assert.equal(passedThrough, false);

  const apexRes = await worker.fetch(
    new Request("https://clipforai.app/html-to-markdown"),
    fakeEnv
  );
  assert.equal(apexRes.status, 200);
  assert.equal(passedThrough, true);
});

test("llms.txt exists and documents canonical URLs, store link, and minimal permissions", () => {
  const llms = fs.readFileSync(path.join(ROOT, "site/llms.txt"), "utf8");
  assert.ok(llms.startsWith("# ClipForAI"));
  assert.ok(llms.includes("https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei"));
  assert.ok(llms.includes("https://github.com/windwhyhere/clipforai"));
  assert.ok(llms.includes("https://clipforai.app/html-to-markdown"));
  assert.ok(llms.includes("`activeTab`"));
});
