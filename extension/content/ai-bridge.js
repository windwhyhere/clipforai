/* ClipForAI AI Bridge — runs ONLY on claude.ai, chatgpt.com, gemini.google.com, notebook.google.com, and notebooklm.google.com */
(function () {
  "use strict";

  const store = globalThis.ClipForAIStore;
  const md = globalThis.ClipForAIMarkdown;
  if (!store || !md) return;

  const platform = store.detectPlatform(location.href);

  function showToast(text, opts) {
    let el = document.getElementById("clipforai-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "clipforai-toast";
      document.body.appendChild(el);
    }
    el.textContent = "";
    const msg = document.createElement("span");
    msg.textContent = text;
    el.appendChild(msg);

    const hasRate = Boolean(opts && opts.showRate);
    el.classList.toggle("qc-interactive", hasRate);
    if (hasRate) {
      const rateLink = document.createElement("a");
      rateLink.className = "qc-toast-rate";
      rateLink.href = store.CWS_REVIEW_URL;
      rateLink.target = "_blank";
      rateLink.rel = "noopener noreferrer";
      rateLink.textContent = "Rate ★";
      rateLink.addEventListener("click", () => {
        store.markRated().catch(() => {});
        el.classList.remove("qc-show");
      });

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "qc-toast-close";
      closeBtn.setAttribute("aria-label", "Dismiss rating prompt");
      closeBtn.textContent = "×";
      closeBtn.addEventListener("click", () => {
        store.dismissRatingPrompt().catch(() => {});
        el.classList.remove("qc-show");
      });

      el.appendChild(rateLink);
      el.appendChild(closeBtn);
    }

    el.classList.add("qc-show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("qc-show"), hasRate ? 6500 : 2800);
  }

  function findComposer() {
    const selectors =
      platform === "Claude"
        ? [
            'div.ProseMirror[contenteditable="true"]',
            'div[contenteditable="true"][data-testid="chat-input"]',
            'fieldset div[contenteditable="true"]',
            'div[contenteditable="true"]',
          ]
        : platform === "ChatGPT"
          ? [
              "#prompt-textarea",
              'div.ProseMirror[contenteditable="true"]',
              'textarea[data-id="root"]',
            ]
          : platform === "NotebookLM"
            ? [
                "textarea.query-box-input",
                'textarea[aria-label*="Query"]',
                'textarea[placeholder*="Start typing"]',
                'textarea[placeholder*="Ask"]',
                "textarea",
              ]
            : [
                'rich-textarea div.ql-editor[contenteditable="true"]',
                'div.ql-editor[contenteditable="true"]',
                'div[contenteditable="true"][role="textbox"]',
              ];

    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function insertIntoComposer(text) {
    const el = findComposer();
    if (!el) return false;
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value"
      )?.set;
      const nextVal = el.value ? `${el.value}\n\n${text}` : text;
      if (setter) setter.call(el, nextVal);
      else el.value = nextVal;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    // ContentEditable (ProseMirror / Quill)
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand("insertText", false, text);
      if (!ok) {
        el.textContent = (el.textContent ? el.textContent + "\n\n" : "") + text;
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      }
      return true;
    } catch {
      el.textContent = (el.textContent ? el.textContent + "\n\n" : "") + text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
  }

  function extractConversationTitle() {
    if (platform === "NotebookLM") {
      const titleInput = document.querySelector(
        'notebook-header input.title-input, notebook-header input[type="text"], notebook-header .title-label-inner, .notebook-title'
      );
      const nbTitle = String(titleInput?.value || titleInput?.textContent || "").trim();
      const nbLow = nbTitle.toLowerCase();
      if (nbTitle && nbLow !== "notebooklm" && nbLow !== "gemini notebook" && nbLow !== "untitled notebook") {
        return nbTitle;
      }
    }
    const raw = (document.title || "").trim();
    const cleaned = raw
      .replace(/\s*[-|–—]\s*(Claude|ChatGPT|Gemini Notebook|Google Gemini|Gemini|NotebookLM).*$/i, "")
      .trim();
    const cleanedLow = cleaned.toLowerCase();
    if (cleaned && cleanedLow !== platform.toLowerCase() && cleanedLow !== "gemini notebook") {
      return cleaned;
    }
    const msgs = extractMessages();
    if (msgs.length) {
      return msgs[0].content.replace(/\s+/g, " ").slice(0, 72);
    }
    return platform === "NotebookLM" ? "NotebookLM Notes" : `${platform} Chat`;
  }

  function extractNodeMarkdown(node) {
    if (!node) return "";
    const clone = node.cloneNode(true);
    if (platform === "NotebookLM") {
      // Remove reasoning/thinking traces and UI chrome before extracting answer text
      clone
        .querySelectorAll(
          "thinking-chain-view, thinking-animation, mat-icon, .material-icons, .material-symbols-outlined, .google-symbols, .feedback-buttons, .message-actions, .artifact-header, .artifact-footer, .source-attribution-button, .feedback-button"
        )
        .forEach((el) => el.remove());
      // Preserve inline numeric citation numbers (e.g. [1], [2]) before stripping action buttons
      clone
        .querySelectorAll('button.citation-marker, button, [role="button"], [class*="citation"]')
        .forEach((el) => {
          const txt = (el.textContent || "").trim();
          const cls = String(el.className || "").toLowerCase();
          if (/^\d{1,3}$/.test(txt) && (cls.includes("citation") || el.tagName === "BUTTON")) {
            el.replaceWith(document.createTextNode(` [${txt}]`));
          }
        });
    }
    clone
      .querySelectorAll(
        "button, [role='button'], form, textarea, [contenteditable='true'], .sr-only, [aria-hidden='true'], #clipforai-dock, #clipforai-toast"
      )
      .forEach((el) => el.remove());
    return md.cleanBlankLines(md.domNodeToMarkdown(clone, { baseUrl: location.href }));
  }

  function dedupeRoots(nodes) {
    const list = Array.from(nodes || []);
    const keep = [];
    for (const node of list) {
      if (!node || keep.includes(node)) continue;
      if (node.closest && node.closest("#clipforai-dock, #clipforai-toast, nav, aside, form")) {
        continue;
      }
      if (keep.some((existing) => existing.contains(node))) continue;
      for (let i = keep.length - 1; i >= 0; i--) {
        if (node.contains(keep[i])) keep.splice(i, 1);
      }
      keep.push(node);
    }
    return keep;
  }

  function inferRoleFromNode(node, fallbackIndex) {
    const explicit =
      node.getAttribute("data-message-author-role") ||
      node.getAttribute("data-turn") ||
      node.querySelector("[data-message-author-role]")?.getAttribute("data-message-author-role") ||
      "";
    if (explicit.toLowerCase() === "user") return "user";
    if (explicit.toLowerCase() === "assistant" || explicit.toLowerCase() === "model") {
      return "assistant";
    }
    const testId = (node.getAttribute("data-testid") || "").toLowerCase();
    if (testId.includes("user")) return "user";
    if (testId.includes("assistant") || testId.includes("agent") || testId.includes("model")) {
      return "assistant";
    }
    const srText = (
      node.querySelector("h5, h6, .sr-only")?.textContent || ""
    ).toLowerCase();
    if (srText.includes("you said") || srText.includes("你说") || srText.includes("user")) {
      return "user";
    }
    if (
      srText.includes("chatgpt") ||
      srText.includes("claude") ||
      srText.includes("gemini") ||
      srText.includes("assistant")
    ) {
      return "assistant";
    }
    const cls = String(node.className || "").toLowerCase();
    if (cls.includes("user")) return "user";
    if (cls.includes("assistant") || cls.includes("agent") || cls.includes("model")) {
      return "assistant";
    }
    return fallbackIndex % 2 === 0 ? "user" : "assistant";
  }

  function extractMessages() {
    const out = [];
    const mainEl = document.querySelector("main");
    const scope =
      mainEl && (mainEl.innerText || "").trim().length >= 20 ? mainEl : document.body;

    if (platform === "ChatGPT") {
      // Strategy 1: explicit role attribute
      const roleNodes = dedupeRoots(scope.querySelectorAll("[data-message-author-role]"));
      for (let i = 0; i < roleNodes.length; i++) {
        const node = roleNodes[i];
        const role = inferRoleFromNode(node, i);
        const inner = node.querySelector(".markdown, [class*='markdown'], .whitespace-pre-wrap");
        const content = (inner && extractNodeMarkdown(inner)) || extractNodeMarkdown(node);
        if (content) out.push({ role, content });
      }
      if (out.length) return out;

      // Strategy 2: conversation turn wrappers (article / section / div across ChatGPT UI versions)
      const turnNodes = dedupeRoots(
        scope.querySelectorAll(
          '[data-testid^="conversation-turn-"], [data-turn], [data-turn-id], article, section'
        )
      );
      for (let i = 0; i < turnNodes.length; i++) {
        const node = turnNodes[i];
        const content = extractNodeMarkdown(node);
        if (content) out.push({ role: inferRoleFromNode(node, i), content });
      }
      if (out.length) return out;
    }

    if (platform === "Claude") {
      const turns = dedupeRoots(
        scope.querySelectorAll(
          '[data-testid="user-message"], [data-testid="chat-message-content"], .font-claude-response, .font-claude-message, .standard-markdown, .progressive-markdown'
        )
      );
      for (let i = 0; i < turns.length; i++) {
        const node = turns[i];
        const content = extractNodeMarkdown(node);
        if (content) out.push({ role: inferRoleFromNode(node, i), content });
      }
      if (out.length) return out;
    }

    if (platform === "Gemini") {
      const turns = dedupeRoots(
        scope.querySelectorAll(
          "user-query, model-response, .user-query-container, .model-response-text, message-content"
        )
      );
      for (let i = 0; i < turns.length; i++) {
        const node = turns[i];
        const tag = (node.tagName || "").toLowerCase();
        const role =
          tag === "user-query" || node.classList.contains("user-query-container")
            ? "user"
            : "assistant";
        const content = extractNodeMarkdown(node);
        if (content) out.push({ role, content });
      }
      if (out.length) return out;
    }

    if (platform === "NotebookLM") {
      const isSidebarNoise = (node) =>
        Boolean(
          node.closest &&
            node.closest(
              'mat-sidenav, source-picker, .source-panel, [class*="source-panel"], [class*="sources-list"], [class*="source-picker"], [class*="sources-panel"]'
            )
        );

      // Strategy A: Capture any open Studio Note / Study Guide / Briefing Doc cleanly
      const noteNodes = dedupeRoots(
        document.querySelectorAll(
          'artifact-viewer, .artifact-viewer, note-editor, .note-editor, [class*="note-content"], [class*="studio-note-viewer"]'
        )
      ).filter((n) => !isSidebarNoise(n));
      for (const node of noteNodes) {
        const headingEl = node.querySelector(
          'form.artifact-title-form input, .artifact-header input, input[type="text"], .artifact-title, .note-title, h1, h2'
        );
        const heading = String(headingEl?.value || headingEl?.textContent || "").trim();
        const bodyEl =
          node.querySelector(
            ".artifact-content, .ql-editor, labs-tailwind-doc-viewer, .note-body, [class*='markdown']"
          ) || node;
        const content = extractNodeMarkdown(bodyEl);
        if (content && content.length >= 10) {
          out.push({
            role: "note",
            heading: heading || "NotebookLM Note",
            content,
          });
        }
      }

      // Strategy B: Capture visible NotebookLM / Gemini Notebook chat turns (excluding Sources sidebar)
      const chatScope = document.querySelector("chat-panel") || document;
      let chatNodes = dedupeRoots(
        chatScope.querySelectorAll(".from-user-container, .to-user-container")
      ).filter((n) => !isSidebarNoise(n) && !noteNodes.some((note) => note.contains(n)));
      if (!chatNodes.length) {
        chatNodes = dedupeRoots(
          chatScope.querySelectorAll(
            "chat-message, [class*='chat-message-content'], labs-tailwind-doc-viewer"
          )
        ).filter((n) => !isSidebarNoise(n) && !noteNodes.some((note) => note.contains(n)));
      }
      for (let i = 0; i < chatNodes.length; i++) {
        const node = chatNodes[i];
        const cls = String(node.className || "").toLowerCase();
        const role =
          cls.includes("from-user") ||
          cls.includes("user-message") ||
          Boolean(node.closest && node.closest(".from-user-container"))
            ? "user"
            : cls.includes("to-user") || cls.includes("model")
              ? "assistant"
              : inferRoleFromNode(node, i);
        const inner = node.querySelector(
          '[data-testid="chat-message-text"], .message-text-content, labs-tailwind-doc-viewer'
        );
        const content = (inner && extractNodeMarkdown(inner)) || extractNodeMarkdown(node);
        if (content && content.length >= 2) {
          out.push({ role, content });
        }
      }

      // Strategy C: If no chat turns or open notes yet, capture the visible Notebook summary
      if (!out.length) {
        const summaryEl = chatScope.querySelector(".summary-content, .notebook-summary");
        const summaryMd = summaryEl ? extractNodeMarkdown(summaryEl) : "";
        if (summaryMd && summaryMd.length >= 20) {
          out.push({ role: "note", heading: "Notebook Summary", content: summaryMd });
        }
      }
      if (out.length) return out;
    }

    // Strategy 3: Resilient generic conversation block detector (survives AI frontend redesigns)
    const genericBlocks = dedupeRoots(
      scope.querySelectorAll(
        "article, [role='listitem'], [class*='markdown'], [class*='prose'], [class*='message-bubble'], [class*='user-message']"
      )
    );
    for (let i = 0; i < genericBlocks.length; i++) {
      const node = genericBlocks[i];
      const content = extractNodeMarkdown(node);
      if (content && content.length >= 2) {
        out.push({ role: inferRoleFromNode(node, i), content });
      }
    }
    if (out.length) return out;

    // Strategy 4: Final fallback — capture visible conversation text inside <main>
    const mainMd = extractNodeMarkdown(scope);
    if (mainMd && mainMd.length >= 20) {
      out.push({ role: "assistant", content: mainMd });
    }
    return out;
  }

  function buildExportPayload() {
    const messages = extractMessages();
    const title = extractConversationTitle();
    const markdown = md.formatChatTranscript({
      title,
      platform,
      url: location.href,
      messages,
    });
    return {
      title,
      platform,
      url: location.href,
      messageCount: messages.length,
      markdown,
      filename: md.slugifyFilename(title, "md"),
    };
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function openPrintPdf(payload) {
    const messages = extractMessages();
    const blocks = messages
      .map((m) => {
        const label =
          m.role === "user"
            ? "User"
            : m.role === "note"
              ? escapeHtml(m.heading || `${platform} Note`)
              : escapeHtml(platform);
        return `<section class="turn ${escapeHtml(m.role)}">
          <div class="role">${label}</div>
          <pre class="body">${escapeHtml(m.content)}</pre>
        </section>`;
      })
      .join("");
    const win = window.open("", "_blank");
    if (!win) {
      showToast("Popup blocked — allow popups or export Markdown instead");
      return;
    }
    win.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(payload.title)}</title>
<style>
  body { font-family: Georgia, "Times New Roman", serif; max-width: 760px; margin: 36px auto; padding: 0 24px; color: #171614; line-height: 1.65; }
  h1 { font-size: 24px; margin-bottom: 6px; }
  .meta { font-family: system-ui, sans-serif; font-size: 12px; color: #5e5a53; margin-bottom: 24px; border-bottom: 1px solid #e6dfd3; padding-bottom: 12px; }
  .turn { margin-bottom: 20px; padding: 14px 16px; border-radius: 8px; border: 1px solid #e6dfd3; break-inside: auto; }
  .turn.user { background: #faf7f2; }
  .turn.note { background: #f4f7f5; border-color: #d6e2db; }
  .role { font-family: system-ui, sans-serif; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #c85a32; margin-bottom: 6px; break-after: avoid; }
  .body { white-space: pre-wrap; word-wrap: break-word; font-family: system-ui, -apple-system, sans-serif; font-size: 13.5px; margin: 0; }
  @media print { body { margin: 0; } .no-print { display: none; } }
  .no-print { font-family: system-ui, sans-serif; font-size: 12px; color: #5e5a53; margin-top: 28px; padding-top: 12px; border-top: 1px dashed #e6dfd3; display: flex; justify-content: space-between; align-items: center; }
  .no-print a { color: #c85a32; font-weight: 600; text-decoration: none; }
</style></head><body>
  <h1>${escapeHtml(payload.title)}</h1>
  <div class="meta">${escapeHtml(platform)} · ${escapeHtml(payload.url)} · Exported via ClipForAI (100% local)</div>
  ${blocks || "<p>No visible messages detected in this view.</p>"}
  <div class="no-print">
    <span>Clean PDF ready — this bar is hidden when printing.</span>
    <a href="${escapeHtml(store.CWS_REVIEW_URL)}" target="_blank" rel="noopener noreferrer">Enjoying ClipForAI? Leave a quick rating ★</a>
  </div>
</body></html>`);
    win.document.close();
    setTimeout(() => win.print(), 250);
  }

  async function tryConsumePendingClip() {
    const clip = await store.consumePendingClip(platform);
    if (!clip || !clip.text) return;
    let attempts = 0;
    const tryInsert = () => {
      attempts += 1;
      if (insertIntoComposer(clip.text)) {
        showToast("ClipForAI inserted your clipped Markdown");
        return;
      }
      if (attempts < 15) {
        setTimeout(tryInsert, 350);
      } else {
        navigator.clipboard?.writeText(clip.text).catch(() => {});
        showToast("Composer loading — Markdown copied to clipboard (Cmd+V)");
      }
    };
    tryInsert();
  }

  async function mountDock() {
    if (document.getElementById("clipforai-dock")) return;
    const dock = document.createElement("div");
    dock.id = "clipforai-dock";
    dock.innerHTML = `
      <button type="button" class="qc-brand" title="Toggle ClipForAI dock">CA</button>
      <button type="button" class="qc-action" data-qc="save" title="Save this chat to local ClipForAI workspace">Save</button>
      <button type="button" class="qc-action" data-qc="export-md" title="Export chat to clean Markdown locally">MD</button>
      <button type="button" class="qc-action" data-qc="export-pdf" title="Print or save clean PDF locally">PDF</button>
    `;
    document.body.appendChild(dock);

    const refreshSavedState = async () => {
      const ws = await store.loadWorkspace();
      const saveBtn = dock.querySelector('[data-qc="save"]');
      const exists = ws.chats.some((c) => c.url === location.href);
      if (saveBtn) {
        saveBtn.textContent = exists ? "Saved ✓" : "Save";
        saveBtn.classList.toggle("qc-saved", exists);
      }
    };

    dock.querySelector(".qc-brand").addEventListener("click", () => {
      dock.classList.toggle("qc-collapsed");
    });

    dock.querySelector('[data-qc="save"]').addEventListener("click", async () => {
      const ws = await store.loadWorkspace();
      const messages = extractMessages();
      const excerpt = messages
        .slice(0, 2)
        .map((m) => m.content)
        .join(" ")
        .replace(/\s+/g, " ")
        .slice(0, 320);
      const payload = buildExportPayload();
      const next = store.upsertChat(ws, {
        url: location.href,
        title: extractConversationTitle(),
        platform,
        folderId: ws.folders[0].id,
        excerpt,
        transcript: payload.messageCount ? payload.markdown : "",
      });
      await store.saveWorkspace(next);
      await refreshSavedState();
      showToast("Saved to local ClipForAI workspace");
    });

    dock.querySelector('[data-qc="export-md"]').addEventListener("click", async () => {
      const payload = buildExportPayload();
      if (!payload.messageCount) {
        showToast("Open a conversation with messages first");
        return;
      }
      downloadFile(payload.filename, payload.markdown, "text/markdown;charset=utf-8");
      const ratingState = await store.incrementExportCount().catch(() => null);
      showToast(`Exported ${payload.messageCount} messages to Markdown`, {
        showRate: store.shouldShowRatingPrompt(ratingState),
      });
    });

    dock.querySelector('[data-qc="export-pdf"]').addEventListener("click", async () => {
      const payload = buildExportPayload();
      if (!payload.messageCount) {
        showToast("Open a conversation with messages first");
        return;
      }
      await store.incrementExportCount().catch(() => {});
      openPrintPdf(payload);
    });

    await refreshSavedState();
    let lastHref = location.href;
    setInterval(() => {
      if (location.href !== lastHref) {
        lastHref = location.href;
        refreshSavedState();
      }
    }, 1500);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return;
    if (message.type === "GET_AI_CHAT_STATE") {
      const msgs = extractMessages();
      const payload = buildExportPayload();
      sendResponse({
        ok: true,
        platform,
        url: location.href,
        title: extractConversationTitle(),
        messageCount: msgs.length,
        excerpt: msgs
          .slice(0, 2)
          .map((m) => m.content)
          .join(" ")
          .replace(/\s+/g, " ")
          .slice(0, 320),
        transcript: payload.messageCount ? payload.markdown : "",
      });
      return;
    }
    if (message.type === "EXPORT_AI_CHAT") {
      const payload = buildExportPayload();
      if (message.mode === "pdf") {
        if (payload.messageCount) store.incrementExportCount().catch(() => {});
        openPrintPdf(payload);
      } else if (message.mode === "download") {
        if (payload.messageCount) store.incrementExportCount().catch(() => {});
        downloadFile(payload.filename, payload.markdown, "text/markdown;charset=utf-8");
      }
      sendResponse(Object.assign({ ok: true }, payload));
      return;
    }
    if (message.type === "INSERT_TEXT") {
      const inserted = insertIntoComposer(String(message.text || ""));
      if (inserted) showToast("Inserted into composer");
      sendResponse({ ok: inserted });
      return;
    }
  });

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[store.PENDING_CLIP_KEY]?.newValue) {
        tryConsumePendingClip();
      }
    });
  }

  mountDock();
  tryConsumePendingClip();
})();
