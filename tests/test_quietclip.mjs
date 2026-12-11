import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

const promptsMod = require(path.join(ROOT, "extension/lib/prompts.js"));
const md = require(path.join(ROOT, "extension/lib/markdown.js"));
const store = require(path.join(ROOT, "extension/lib/store.js"));
const pro = require(path.join(ROOT, "extension/lib/pro.js"));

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

test("all sitemap pages use extensionless public URLs and matching canonical tags", () => {
  const site = path.join(ROOT, "site");
  const sitemap = fs.readFileSync(path.join(site, "sitemap.xml"), "utf8");
  const homepage = fs.readFileSync(path.join(site, "index.html"), "utf8");

  const slugs = [
    "html-to-markdown",
    "claude-chrome-extension-privacy",
    "claude-vs-chatgpt-chrome-extensions",
    "export-claude-chat",
    "export-chatgpt-chat",
    "export-gemini-chat",
    "export-notebooklm-to-pdf",
    "privacy",
    "terms",
    "refund",
  ];

  for (const slug of slugs) {
    const url = `https://clipforai.app/${slug}`;
    const page = fs.readFileSync(path.join(site, `${slug}.html`), "utf8");
    assert.ok(page.includes(`rel="canonical" href="${url}"`), `${slug} canonical`);
    assert.ok(page.includes(`property="og:url" content="${url}"`), `${slug} og:url`);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${slug} sitemap entry`);
    assert.ok(homepage.includes(`href="/${slug}"`), `${slug} homepage link`);
  }
  assert.ok(homepage.includes(`property="og:url" content="https://clipforai.app/"`), "homepage og:url");

  for (const file of fs.readdirSync(site).filter((name) => /\.(html|js|xml)$/.test(name))) {
    const content = fs.readFileSync(path.join(site, file), "utf8");
    assert.doesNotMatch(
      content,
      /\/(index|privacy|terms|refund|html-to-markdown|claude-chrome-extension-privacy|claude-vs-chatgpt-chrome-extensions|export-claude-chat|export-chatgpt-chat|export-gemini-chat|export-notebooklm-to-pdf)\.html\b/,
      file
    );
  }
});

test("worker permanently redirects www, .html suffixes, /index.html, and trailing slashes with 301", async () => {
  const { default: worker } = await import("../worker.js");
  let passedThrough = 0;
  const fakeEnv = {
    ASSETS: {
      async fetch(req) {
        passedThrough += 1;
        const pathname = new URL(req.url).pathname;
        const isXml = pathname.endsWith(".xml");
        return new Response("ok:" + pathname, {
          status: 200,
          headers: { "content-type": isXml ? "application/xml" : "text/html; charset=utf-8" },
        });
      },
    },
  };

  const cases = [
    [
      "https://www.clipforai.app/html-to-markdown?ref=test",
      "https://clipforai.app/html-to-markdown?ref=test",
    ],
    [
      "https://clipforai.app/privacy.html",
      "https://clipforai.app/privacy",
    ],
    [
      "https://clipforai.app/claude-vs-chatgpt-chrome-extensions.html?utm=1",
      "https://clipforai.app/claude-vs-chatgpt-chrome-extensions?utm=1",
    ],
    [
      "https://clipforai.app/index.html",
      "https://clipforai.app/",
    ],
    [
      "https://clipforai.app/export-gemini-chat/",
      "https://clipforai.app/export-gemini-chat",
    ],
    [
      "https://www.clipforai.app/privacy.html?from=gsc",
      "https://clipforai.app/privacy?from=gsc",
    ],
    [
      "https://clipforai.app/privacy.HTML",
      "https://clipforai.app/privacy",
    ],
    [
      "https://clipforai.app/claude-vs-chatgpt-chrome-extensions.html/",
      "https://clipforai.app/claude-vs-chatgpt-chrome-extensions",
    ],
    [
      "http://clipforai.app/claude-vs-chatgpt-chrome-extensions.html/?ref=gsc",
      "https://clipforai.app/claude-vs-chatgpt-chrome-extensions?ref=gsc",
    ],
    [
      "http://www.clipforai.app/export-gemini-chat.html/",
      "https://clipforai.app/export-gemini-chat",
    ],
    [
      "https://clipforai.app//export-gemini-chat.html",
      "https://clipforai.app/export-gemini-chat",
    ],
  ];

  for (const [input, expected] of cases) {
    const res = await worker.fetch(new Request(input), fakeEnv);
    assert.equal(res.status, 301, `expected 301 for ${input}`);
    assert.equal(res.headers.get("location"), expected, `location for ${input}`);
  }
  assert.equal(passedThrough, 0);

  for (const [cleanUrl, expectedLink] of [
    ["https://clipforai.app/", "<https://clipforai.app/>; rel=\"canonical\""],
    ["https://clipforai.app/html-to-markdown?utm=1", "<https://clipforai.app/html-to-markdown>; rel=\"canonical\""],
    ["https://clipforai.app/privacy", "<https://clipforai.app/privacy>; rel=\"canonical\""],
    ["https://clipforai.app/sitemap.xml", null],
  ]) {
    const res = await worker.fetch(new Request(cleanUrl), fakeEnv);
    assert.equal(res.status, 200, `expected 200 for ${cleanUrl}`);
    assert.equal(res.headers.get("link"), expectedLink, `canonical Link header for ${cleanUrl}`);
  }
  assert.equal(passedThrough, 4);
});

test("core export landing pages include visible FAQ, FAQPage schema, and target SEO semantics", () => {
  const site = path.join(ROOT, "site");
  const checks = [
    ["export-chatgpt-chat.html", /chatgpt extractor/i, /pdf/i, /markdown/i, /bulk/i],
    ["export-gemini-chat.html", /gemini to pdf/i, /pdf/i, /markdown/i, /bulk/i],
    ["export-claude-chat.html", /export.*claude chat.*markdown/i, /pdf/i, /markdown/i, /bulk/i],
  ];
  for (const [file, ...patterns] of checks) {
    const html = fs.readFileSync(path.join(site, file), "utf8");
    assert.match(html, /"@type":\s*"FAQPage"/, `${file} FAQPage schema`);
    assert.match(html, /<section id="faq"/, `${file} visible FAQ section`);
    for (const re of patterns) {
      assert.match(html, re, `${file} should match ${re}`);
    }
  }
  const homepage = fs.readFileSync(path.join(site, "index.html"), "utf8");
  assert.match(homepage, /href="\/export-chatgpt-chat"[^>]*>Export ChatGPT Chats to PDF &amp; Markdown/i);
  assert.match(homepage, /href="\/export-gemini-chat"[^>]*>Gemini Exporter: Save Gemini Chats to PDF &amp; Markdown/i);
  assert.match(homepage, /href="\/export-claude-chat"[^>]*>Export Claude Chats as Clean Markdown &amp; PDF/i);

  const geminiHtml = fs.readFileSync(path.join(site, "export-gemini-chat.html"), "utf8");
  const jsonLdBlocks = [...geminiHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(jsonLdBlocks.length, 3, "export-gemini-chat should have SoftwareApplication, HowTo, and FAQPage schemas");
  const schemaTypes = jsonLdBlocks.map((m) => JSON.parse(m[1])["@type"]);
  assert.deepEqual(schemaTypes, ["SoftwareApplication", "HowTo", "FAQPage"]);
  assert.match(geminiHtml, /<title>[^<]*Gemini Exporter Extension[^<]*activeTab-Only<\/title>/i);
  assert.ok((geminiHtml.match(/<h2\b/g) || []).length >= 6, "export-gemini-chat should use semantic H2 headings for core sections");
  assert.match(geminiHtml, /class="hero-cta"[\s\S]*?Add Gemini Exporter to Chrome/i);
  assert.match(geminiHtml, /class="trust-strip"/);
  assert.match(geminiHtml, /26 KB/i);
  assert.match(geminiHtml, /bulk export/i);
  assert.match(geminiHtml, /gemini backup extension/i);
  assert.match(geminiHtml, /gemini chat exporter/i);
  assert.match(geminiHtml, /gemini share link to pdf/i);
  assert.match(geminiHtml, /google takeout/i);
  assert.equal(JSON.parse(jsonLdBlocks[0][1]).softwareVersion, "0.1.3");

  for (const pageFile of [
    "claude-vs-chatgpt-chrome-extensions.html",
    "claude-chrome-extension-privacy.html",
    "html-to-markdown.html",
    "export-notebooklm-to-pdf.html",
  ]) {
    const content = fs.readFileSync(path.join(site, pageFile), "utf8");
    assert.ok(content.includes('href="/export-gemini-chat"'), `${pageFile} should link to /export-gemini-chat`);
  }

  const claudeHtml = fs.readFileSync(path.join(site, "export-claude-chat.html"), "utf8");
  const claudeJsonLd = [...claudeHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(claudeJsonLd.length, 3, "export-claude-chat should have SoftwareApplication, HowTo, and FAQPage schemas");
  assert.deepEqual(claudeJsonLd.map((m) => JSON.parse(m[1])["@type"]), ["SoftwareApplication", "HowTo", "FAQPage"]);
  assert.match(claudeHtml, /<title>[^<]*Export Claude Chat as Markdown[^<]*activeTab-Only<\/title>/i);
  assert.match(claudeHtml, /class="hero-cta"[\s\S]*?Add Claude Exporter to Chrome/i);
  assert.match(claudeHtml, /class="trust-strip"/);
  assert.match(claudeHtml, /id="permissions"/);
  assert.match(claudeHtml, /claude backup extension/i);

  const chatgptHtml = fs.readFileSync(path.join(site, "export-chatgpt-chat.html"), "utf8");
  const chatgptJsonLd = [...chatgptHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(chatgptJsonLd.length, 3, "export-chatgpt-chat should have SoftwareApplication, HowTo, and FAQPage schemas");
  assert.deepEqual(chatgptJsonLd.map((m) => JSON.parse(m[1])["@type"]), ["SoftwareApplication", "HowTo", "FAQPage"]);
  assert.match(chatgptHtml, /<title>[^<]*ChatGPT to Markdown[^<]*activeTab-Only[^<]*<\/title>/i);
  assert.ok((chatgptHtml.match(/<h2\b/g) || []).length >= 6, "export-chatgpt-chat should use semantic H2 headings for core sections");
  assert.match(chatgptHtml, /chatgpt\.com\/share\//i);
  assert.match(chatgptHtml, /CREATE INDEX CONCURRENTLY/);
  assert.match(chatgptHtml, /class="hero-cta"[\s\S]*?Add ChatGPT Exporter to Chrome/i);
  assert.match(chatgptHtml, /class="trust-strip"/);
  assert.match(chatgptHtml, /id="permissions"/);
  assert.match(chatgptHtml, /chatgpt to html/i);
});

test("subtle CWS rating prompt stays gated behind successful exports and respects dismiss/rated states", () => {
  let state = store.normalizeRatingState(null);
  assert.equal(store.shouldShowRatingPrompt(state), false);

  state = store.recordSuccessfulExport(state);
  assert.equal(state.exportCount, 1);
  assert.equal(store.shouldShowRatingPrompt(state), false);

  state = store.recordSuccessfulExport(state);
  assert.equal(state.exportCount, 2);
  assert.equal(store.shouldShowRatingPrompt(state), true);

  assert.equal(store.shouldShowRatingPrompt({ ...state, dismissed: true }), false);
  assert.equal(store.shouldShowRatingPrompt({ ...state, rated: true }), false);
  assert.match(store.CWS_REVIEW_URL, /^https:\/\/chromewebstore\.google\.com\/detail\/egagdpdjhdcgpmkbmchgeaadeildojei\/reviews$/);

  const popupHtml = fs.readFileSync(path.join(ROOT, "extension/popup/popup.html"), "utf8");
  assert.ok(popupHtml.includes('id="rating-nudge"'));
  assert.ok(popupHtml.includes(store.CWS_REVIEW_URL));
});

test("llms.txt exists and documents canonical URLs, store link, and minimal permissions", () => {
  const llms = fs.readFileSync(path.join(ROOT, "site/llms.txt"), "utf8");
  assert.ok(llms.startsWith("# ClipForAI"));
  assert.ok(llms.includes("https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei"));
  assert.ok(llms.includes("https://github.com/windwhyhere/clipforai"));
  assert.ok(llms.includes("https://clipforai.app/html-to-markdown"));
  assert.ok(llms.includes("`activeTab`"));
});

test("daily_metrics.py parses both multi-span and legacy Chrome Web Store HTML without related-card bleed", (t) => {
  if (!fs.existsSync(path.join(ROOT, "scripts/daily_metrics.py"))) {
    t.skip("local ops script not tracked in public repo");
    return;
  }
  const py = `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "scripts"))})
import daily_metrics
span_html = (
  '<div class="x5MnV"><span class="MH16jb">6</span><span class="OPaHCf">users</span></div>'
  '<span class="GlMWqe">0 out of 5</span>'
  + ("x" * 700)
  + '<span aria-label="Average rating 4.9 out of 5 stars.">4.9 out of 5</span>'
)
legacy_html = '<div>1,200+ users</div><span>4.9 out of 5</span><span>18 ratings</span>'
print(json.dumps([
  daily_metrics.parse_cws_public_html(span_html),
  daily_metrics.parse_cws_public_html(legacy_html),
]))
`;
  const out = execFileSync("python3", ["-c", py], { encoding: "utf8" });
  const [spanRes, legacyRes] = JSON.parse(out);
  assert.deepEqual(spanRes, { users: "6 users", users_count: 6, ratings: ["0 out of 5"] });
  assert.deepEqual(legacyRes, {
    users: "1,200+ users",
    users_count: 1200,
    ratings: ["4.9 out of 5", "18 ratings"],
  });
});

test("ClipForAI Pro builds a valid unzippable Obsidian Vault .zip and merged research brief locally", () => {
  let ws = store.createEmptyWorkspace();
  ws = store.upsertChat(ws, {
    url: "https://claude.ai/chat/pro-1",
    title: "Q4 Pricing Audit",
    platform: "Claude",
    folderId: "product",
    note: "Ship $12 early bird lifetime license",
    excerpt: "Short excerpt",
    transcript: "## User\n\nAudit pricing.\n\n## Claude\n\nOffer one-time Pro.",
  });
  ws = store.upsertChat(ws, {
    url: "https://notebooklm.google.com/notebook/pro-2",
    title: "NotebookLM Synthesis",
    platform: "NotebookLM",
    folderId: "research",
    excerpt: "Key citations [1].",
  });

  const bundle = pro.buildObsidianVaultBundle(ws, { exportedDate: "2026-12-09" });
  assert.equal(bundle.filename, "clipforai-obsidian-vault-2026-12-09.zip");
  assert.equal(bundle.chatCount, 2);
  assert.equal(bundle.fileCount, 3); // INDEX.md + 2 notes
  assert.equal(bundle.bytes[0], 0x50); // 'P'
  assert.equal(bundle.bytes[1], 0x4b); // 'K'

  // Verify the generated ZIP bytes parse cleanly with Python's standard zipfile module
  const pyCheck = `
import base64, io, json, zipfile
raw = base64.b64decode(${JSON.stringify(Buffer.from(bundle.bytes).toString("base64"))})
with zipfile.ZipFile(io.BytesIO(raw), "r") as zf:
    assert zf.testzip() is None
    names = zf.namelist()
    index_md = zf.read("INDEX.md").decode("utf-8")
    note_md = zf.read("product-seo/q4-pricing-audit.md").decode("utf-8")
print(json.dumps({"names": names, "index_md": index_md, "note_md": note_md}))
`;
  const parsed = JSON.parse(execFileSync("python3", ["-c", pyCheck], { encoding: "utf8" }));
  assert.deepEqual(parsed.names, [
    "INDEX.md",
    "research/notebooklm-synthesis.md",
    "product-seo/q4-pricing-audit.md",
  ]);
  assert.match(parsed.index_md, /\[\[product-seo\/q4-pricing-audit\|Q4 Pricing Audit\]\]/);
  assert.match(parsed.note_md, /tags: \[clipforai, ai-chat, claude, product-seo\]/);
  assert.match(parsed.note_md, /Offer one-time Pro\./);

  const brief = pro.buildMergedBrief(ws, {
    scopeName: "Product & SEO",
    exportedDate: "2026-12-09",
  });
  assert.equal(brief.filename, "clipforai-brief-product-seo-2026-12-09.md");
  assert.match(brief.markdown, /# Research Brief: Product & SEO/);
  assert.match(brief.markdown, /Offer one-time Pro\./);
});

test("ClipForAI Pro license validation supports offline keys, online MoR verification, and checkout wiring", async () => {
  const validKey = pro.generateOfflineLicenseKey("EARLY001");
  assert.equal(pro.isValidOfflineLicenseKey(validKey), true);
  assert.equal(pro.isValidOfflineLicenseKey("CFAI-PRO-EARLY-0001-0000"), false);

  const offRes = await pro.activateLicense(validKey);
  assert.equal(offRes.ok, true);
  assert.equal(offRes.state.isPro, true);
  assert.equal(offRes.state.provider, "offline");

  const lsRes = await pro.activateLicense("LS-TEST-KEY-9999", {
    config: { provider: "lemonsqueezy", lemonSqueezyProductId: "42" },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        activated: true,
        meta: { product_id: 42, customer_email: "buyer@example.com" },
      }),
    }),
  });
  assert.equal(lsRes.ok, true);
  assert.equal(lsRes.state.provider, "lemonsqueezy");
  assert.equal(lsRes.state.customerEmail, "buyer@example.com");

  const wrongProduct = await pro.activateLicense("LS-TEST-KEY-9999", {
    config: { provider: "lemonsqueezy", lemonSqueezyProductId: "99" },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ activated: true, meta: { product_id: 42 } }),
    }),
  });
  assert.equal(wrongProduct.ok, false);

  assert.equal(pro.shouldShowUpgradeNudge({ isPro: false, nudgeDismissed: false }, { exportCount: 2 }), false);
  assert.equal(pro.shouldShowUpgradeNudge({ isPro: false, nudgeDismissed: false }, { exportCount: 3 }), true);
  assert.equal(pro.shouldShowUpgradeNudge({ isPro: true, nudgeDismissed: false }, { exportCount: 5 }), false);

  const indexHtml = fs.readFileSync(path.join(ROOT, "site/index.html"), "utf8");
  assert.ok(indexHtml.includes("data-pro-checkout"));
  assert.ok(indexHtml.includes("pro-config.js"));
  assert.ok(indexHtml.includes("goodabear6@gmail.com"));
  assert.ok(!indexHtml.includes("coming soon"));
  assert.ok(!indexHtml.includes("being finalized"));

  const creemRes = await pro.activateLicense("CREEM-LIVE-KEY-1234", {
    config: { provider: "creem", creemVerifyEndpoint: "https://clipforai.app/api/license/activate" },
    fetchImpl: async (url, opts) => {
      assert.equal(url, "https://clipforai.app/api/license/activate");
      assert.equal(JSON.parse(opts.body).key, "CREEM-LIVE-KEY-1234");
      return {
        ok: true,
        json: async () => ({ ok: true, activated: true, provider: "creem" }),
      };
    },
  });
  assert.equal(creemRes.ok, true);
  assert.equal(creemRes.state.provider, "creem");
});

test("worker handles Creem /api/license/activate proxy cleanly and protects missing API key", async () => {
  const { default: worker } = await import("../worker.js");
  const unconfigured = await worker.fetch(
    new Request("https://clipforai.app/api/license/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "creem_test_key_123" }),
    }),
    {}
  );
  assert.equal(unconfigured.status, 503);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "https://api.creem.io/v1/licenses/activate");
    assert.equal(opts.headers["x-api-key"], "secret_test_key");
    return new Response(
      JSON.stringify({ status: "active", instance: { id: "inst_001" } }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const okResp = await worker.fetch(
      new Request("https://clipforai.app/api/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "creem_live_123456", instance_name: "ClipForAI Chrome" }),
      }),
      { CREEM_API_KEY: "secret_test_key" }
    );
    assert.equal(okResp.status, 200);
    const body = await okResp.json();
    assert.equal(body.ok, true);
    assert.equal(body.instance_id, "inst_001");
  } finally {
    globalThis.fetch = origFetch;
  }
});
