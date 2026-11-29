/* On-demand activeTab page clipper: runs ONLY when the user explicitly clicks ClipForAI. */
(function () {
  "use strict";

  const md = globalThis.ClipForAIMarkdown;
  if (!md) return { error: "Markdown engine not loaded" };

  const NOISE_SELECTORS = [
    "script", "style", "noscript", "iframe", "nav", "footer", "aside",
    "[role='navigation']", "[role='banner']", "[role='contentinfo']",
    "[aria-hidden='true']", ".cookie-banner", ".newsletter", ".comments",
    "#comments", ".sidebar", ".advertisement", ".ad-container",
  ];

  function extractSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return "";
    const text = sel.toString().trim();
    if (text.length < 12) return "";
    const wrapper = document.createElement("div");
    for (let i = 0; i < sel.rangeCount; i++) {
      wrapper.appendChild(sel.getRangeAt(i).cloneContents());
    }
    return md.cleanBlankLines(
      md.domNodeToMarkdown(wrapper, { baseUrl: location.href })
    );
  }

  function findPrimaryContainer() {
    const prioritySelectors = [
      "article",
      "main",
      "[role='main']",
      ".markdown-body",
      ".prose",
      "#content",
      ".post-content",
      ".article-content",
    ];
    let best = null;
    let bestLen = 0;
    for (const selector of prioritySelectors) {
      const nodes = document.querySelectorAll(selector);
      for (const node of nodes) {
        const len = (node.innerText || "").trim().length;
        if (len > bestLen && len >= 200) {
          best = node;
          bestLen = len;
        }
      }
      if (bestLen >= 600) break;
    }
    return best || document.body;
  }

  const selectionMd = extractSelection();
  let bodyMd = selectionMd;
  const selectionOnly = Boolean(selectionMd);

  if (!bodyMd) {
    const container = findPrimaryContainer();
    const clone = container.cloneNode(true);
    for (const sel of NOISE_SELECTORS) {
      clone.querySelectorAll(sel).forEach((el) => el.remove());
    }
    bodyMd = md.cleanBlankLines(
      md.domNodeToMarkdown(clone, { baseUrl: location.href })
    );
  }

  // Keep payload practical for LLM context windows (cap at 45,000 chars)
  const truncated = bodyMd.length > 45000;
  if (truncated) {
    bodyMd = bodyMd.slice(0, 45000) + "\n\n...(truncated by ClipForAI for context safety)";
  }

  const title = (document.title || location.hostname || "Untitled Page").trim();
  const formatted = md.formatClippedPage({
    title,
    url: location.href,
    markdown: bodyMd,
  });

  return {
    title,
    url: location.href,
    markdown: formatted,
    rawMarkdown: bodyMd,
    selectionOnly,
    truncated,
    tokens: md.estimateTokens(formatted),
  };
})();
