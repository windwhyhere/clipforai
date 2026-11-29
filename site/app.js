/* Interactive Claude Chrome Extension Workflow Prompt Library */
(function () {
  "use strict";

  const PROMPTS = [
    {
      title: "Executive Page Brief",
      category: "Research",
      body: "Summarize this webpage in 5 crisp bullets: core thesis, concrete metrics/evidence, unstated assumptions, and 1 actionable takeaway.\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Competitor & SEO Teardown",
      category: "Product",
      body: "Teardown this product page as a SaaS founder:\n1. Core job-to-be-done & ICP\n2. Main conversion hook & pricing friction\n3. Gaps a simpler, privacy-first tool could exploit\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Docs to Working Code",
      category: "Coding",
      body: "Distill this technical documentation into the minimal working setup steps, exact config/code snippets, and top 3 edge-case gotchas.\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Reddit Thread Pain-Point Miner",
      category: "Product",
      body: "Analyze this Reddit thread and extract:\n- Top 5 recurring user frustrations\n- Exact phrases users repeat (for landing page copy)\n- Features people explicitly say they would pay for\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Privacy Policy Red-Flag Audit",
      category: "Research",
      body: "Review this privacy policy or browser extension disclosure. List every sensitive data type collected (history, keystrokes, cookies, third-party sharing) in a plain-English risk table.\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Pricing & Plan Comparator",
      category: "Sales",
      body: "Extract all pricing tiers, hidden usage limits, seat restrictions, and enterprise lock-ins from this page into a clean comparison table.\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Action Checklist Extractor",
      category: "Productivity",
      body: "Turn this article or meeting doc into a sequenced, owner-ready checklist. Remove narrative filler and highlight blockers.\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Bilingual Clean Digest",
      category: "Writing",
      body: "Translate the key insights below into natural, idiomatic Chinese while keeping product names, technical concepts, and metrics exact.\n\n[Paste ClipForAI Markdown here]",
    },
    {
      title: "Steelman & Fact-Check",
      category: "Research",
      body: "First steelman the author's strongest claim, then list the 3 weakest assumptions or missing proofs that need independent verification.\n\n[Paste ClipForAI Markdown here]",
    },
  ];

  const categories = ["All", ...new Set(PROMPTS.map((p) => p.category))];
  let activeCategory = "All";

  const catsEl = document.getElementById("prompt-cats");
  const gridEl = document.getElementById("site-prompt-grid");
  const searchEl = document.getElementById("site-prompt-search");
  const toastEl = document.getElementById("site-toast");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function renderCats() {
    catsEl.innerHTML = categories
      .map(
        (cat) =>
          `<button type="button" class="cat-pill ${cat === activeCategory ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)}</button>`
      )
      .join("");
  }

  function renderGrid() {
    const q = (searchEl.value || "").trim().toLowerCase();
    const hits = PROMPTS.filter(
      (p) =>
        (activeCategory === "All" || p.category === activeCategory) &&
        (!q ||
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q))
    );
    if (!hits.length) {
      gridEl.innerHTML = `<p style="color:#6e685e;">No prompts match your filter.</p>`;
      return;
    }
    gridEl.innerHTML = hits
      .map(
        (p, idx) => `<article class="prompt-card">
          <div class="prompt-card-head">
            <h3>${esc(p.title)}</h3>
            <span class="tag muted">${esc(p.category)}</span>
          </div>
          <pre>${esc(p.body)}</pre>
          <button type="button" class="btn btn-outline copy-btn" data-copy-idx="${idx}">Copy Prompt</button>
        </article>`
      )
      .join("");
    gridEl._hits = hits;
  }

  catsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    renderCats();
    renderGrid();
  });

  searchEl.addEventListener("input", renderGrid);

  gridEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy-idx]");
    if (!btn) return;
    const item = gridEl._hits?.[Number(btn.dataset.copyIdx)];
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.body);
      showToast(`Copied "${item.title}"`);
    } catch {
      showToast("Copy failed — select text manually");
    }
  });

  renderCats();
  renderGrid();
})();
