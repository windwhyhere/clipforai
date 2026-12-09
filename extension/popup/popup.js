/* ClipForAI Popup Controller — zero network requests, 100% local storage */
(function () {
  "use strict";

  const store = globalThis.ClipForAIStore;
  const promptsMod = globalThis.ClipForAIPrompts;
  const md = globalThis.ClipForAIMarkdown;
  const proMod = globalThis.ClipForAIPro;

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  let workspace = store.createEmptyWorkspace();
  let ratingState = store.normalizeRatingState(null);
  let proState = proMod ? proMod.normalizeProState(null) : { isPro: false };
  let activeTab = null;
  let activeAiState = null;
  let clippedResult = null;
  let selectedFolder = "all";

  function syncProUI() {
    if (!proMod) return;
    const isPro = Boolean(proState.isPro);
    const badge = $("#btn-pro-badge");
    if (badge) {
      badge.textContent = isPro ? "PRO ✓" : `Pro ${proMod.PRO_CONFIG.earlyBirdPrice}`;
      badge.classList.toggle("active", isPro);
    }
    const zipTag = $("#tag-zip-pro");
    const briefTag = $("#tag-brief-pro");
    if (zipTag) zipTag.hidden = isPro;
    if (briefTag) briefTag.hidden = isPro;

    const locked = $("#pro-locked-view");
    const unlocked = $("#pro-unlocked-view");
    const title = $("#pro-card-title");
    if (locked) locked.style.display = isPro ? "none" : "block";
    if (unlocked) unlocked.style.display = isPro ? "block" : "none";
    if (title) {
      title.textContent = isPro
        ? "ClipForAI Pro · Active"
        : `ClipForAI Pro · One-Time ${proMod.PRO_CONFIG.earlyBirdPrice}`;
    }
    if (isPro && $("#pro-unlocked-info")) {
      const masked = proState.licenseKey
        ? `${proState.licenseKey.slice(0, 8)}••••${proState.licenseKey.slice(-4)}`
        : "Active";
      $("#pro-unlocked-info").textContent = `License active (${masked})${proState.customerEmail ? ` · ${proState.customerEmail}` : ""}`;
    }
    const buyLink = $("#link-buy-pro");
    if (buyLink && proMod.PRO_CONFIG.checkoutUrl) {
      buyLink.href = proMod.PRO_CONFIG.checkoutUrl;
      buyLink.textContent = `Get Pro Lifetime (${proMod.PRO_CONFIG.earlyBirdPrice}) ↗`;
    }
    const upNudge = $("#upgrade-nudge");
    if (upNudge) {
      // Never stack both nudges at once; show upgrade nudge when rating nudge isn't visible
      const showRating = store.shouldShowRatingPrompt(ratingState);
      upNudge.hidden = showRating || !proMod.shouldShowUpgradeNudge(proState, ratingState);
    }
  }

  function openProCard() {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === "workspace"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "panel-workspace"));
    const card = $("#pro-license-card");
    if (card) {
      card.style.display = "block";
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    syncProUI();
  }

  function downloadBlob(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function syncRatingNudge() {
    const bar = $("#rating-nudge");
    if (!bar) return;
    bar.hidden = !store.shouldShowRatingPrompt(ratingState);
    syncProUI();
  }

  async function noteSuccessfulExport() {
    ratingState = await store.incrementExportCount().catch(() => ratingState);
    syncRatingNudge();
  }

  function setStatus(msg) {
    const el = $("#status-msg");
    if (!el) return;
    el.textContent = msg;
    clearTimeout(el._timer);
    if (msg) el._timer = setTimeout(() => (el.textContent = ""), 2500);
  }

  function isAiUrl(url) {
    const p = store.detectPlatform(url);
    return p === "Claude" || p === "ChatGPT" || p === "Gemini" || p === "NotebookLM";
  }

  function composeClipPayload() {
    if (!clippedResult) return "";
    const promptId = $("#clip-prompt-select").value;
    const base = clippedResult.markdown || "";
    if (!promptId) return base;
    const found = workspace.prompts.find((p) => p.id === promptId);
    return found ? promptsMod.applyPromptTemplate(found.body, base) : base;
  }

  function syncClipPreview() {
    const text = composeClipPayload();
    $("#clip-preview").value = text;
    const hasText = Boolean(text.trim());
    $("#btn-copy-clip").disabled = !hasText;
    document.querySelectorAll("[data-send-ai]").forEach((btn) => {
      btn.disabled = !hasText;
    });
    if (clippedResult) {
      const tokens = md.estimateTokens(text);
      $("#clip-mode-pill").textContent = clippedResult.selectionOnly
        ? "Selection"
        : "Page Article";
      $("#clip-meta").textContent = `~${tokens.toLocaleString()} tokens · ${text.length.toLocaleString()} chars`;
    }
  }

  async function clipActiveTab() {
    if (!activeTab || !activeTab.id) {
      setStatus("No active tab");
      return;
    }
    if (!/^https?:\/\//i.test(activeTab.url || "")) {
      setStatus("Cannot clip internal browser page");
      return;
    }
    $("#btn-do-clip").disabled = true;
    $("#btn-do-clip").textContent = "Clipping…";
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ["lib/markdown.js"],
      });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ["content/clip.js"],
      });
      if (!result || result.error) {
        setStatus(result?.error || "Clip failed");
        return;
      }
      clippedResult = result;
      syncClipPreview();
      setStatus("Clipped cleanly");
    } catch (err) {
      setStatus("Page blocked clipping");
    } finally {
      $("#btn-do-clip").disabled = false;
      $("#btn-do-clip").textContent = "Re-clip Tab";
    }
  }

  function renderPromptOptions() {
    const select = $("#clip-prompt-select");
    const prev = select.value;
    select.innerHTML =
      '<option value="">Raw clean Markdown only</option>' +
      workspace.prompts
        .map((p) => `<option value="${esc(p.id)}">${esc(p.title)} (${esc(p.category)})</option>`)
        .join("");
    select.value = prev;
  }

  function renderFolderSelects() {
    const sel = $("#ai-chat-folder");
    if (!sel) return;
    sel.innerHTML = workspace.folders
      .map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
      .join("");
  }

  function renderWorkspace() {
    const strip = $("#folder-strip");
    const counts = { all: workspace.chats.length };
    for (const c of workspace.chats) {
      counts[c.folderId] = (counts[c.folderId] || 0) + 1;
    }
    strip.innerHTML =
      `<button type="button" class="folder-chip ${selectedFolder === "all" ? "active" : ""}" data-folder="all">All (${counts.all})</button>` +
      workspace.folders
        .map(
          (f) =>
            `<button type="button" class="folder-chip ${selectedFolder === f.id ? "active" : ""}" data-folder="${esc(f.id)}">${esc(f.name)} (${counts[f.id] || 0})</button>`
        )
        .join("") +
      `<button type="button" class="folder-chip" id="btn-show-add-folder">+ Folder</button>`;

    const hits = store.filterChats(workspace, {
      search: $("#ws-search").value,
      folderId: selectedFolder,
      platform: $("#ws-platform").value,
    });
    const list = $("#chat-list");
    if (!hits.length) {
      list.innerHTML = `<div class="empty">No saved chats here yet.<br/>Open any Claude, ChatGPT or Gemini chat and click <b>Save</b>.</div>`;
      return;
    }
    const folderNames = Object.fromEntries(workspace.folders.map((f) => [f.id, f.name]));
    list.innerHTML = hits
      .map(
        (c) => `<article class="chat-item">
          <div class="item-top">
            <a class="item-title" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a>
            <span class="pill accent">${esc(c.platform)}</span>
          </div>
          <div class="item-meta">
            <span>${esc(folderNames[c.folderId] || "Inbox")}</span>
            <span>·</span>
            <span>${esc(c.savedAt.slice(0, 10))}</span>
            ${c.note ? `<span>· ${esc(c.note)}</span>` : ""}
          </div>
          ${c.excerpt ? `<div class="item-excerpt">${esc(c.excerpt)}</div>` : ""}
          <div class="item-actions">
            <button type="button" class="btn sm" data-open-url="${esc(c.url)}">Open ↗</button>
            <button type="button" class="btn sm ghost" data-del-chat="${esc(c.url)}">Remove</button>
          </div>
        </article>`
      )
      .join("");
  }

  function renderPromptsList() {
    const q = $("#prompt-search").value.trim().toLowerCase();
    const items = workspace.prompts.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q)
    );
    const list = $("#prompt-list");
    if (!items.length) {
      list.innerHTML = `<div class="empty">No matching prompts.</div>`;
      return;
    }
    const onAi = Boolean(activeAiState);
    list.innerHTML = items
      .map(
        (p) => `<article class="prompt-item">
          <div class="item-top">
            <span class="item-title">${esc(p.title)}</span>
            <span class="pill">${esc(p.category)}</span>
          </div>
          <div class="item-excerpt">${esc(p.body)}</div>
          <div class="item-actions">
            ${onAi ? `<button type="button" class="btn sm primary" data-insert-prompt="${esc(p.id)}">Insert into ${esc(activeAiState.platform)}</button>` : ""}
            <button type="button" class="btn sm" data-copy-prompt="${esc(p.id)}">Copy</button>
            <button type="button" class="btn sm ghost" data-del-prompt="${esc(p.id)}">Delete</button>
          </div>
        </article>`
      )
      .join("");
  }

  async function initActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tabs[0] || null;
    if (!activeTab) return;
    $("#active-context").textContent = activeTab.title || activeTab.url || "Ready";

    if (isAiUrl(activeTab.url)) {
      try {
        const res = await chrome.tabs.sendMessage(activeTab.id, {
          type: "GET_AI_CHAT_STATE",
        });
        if (res && res.ok) {
          activeAiState = res;
          $("#ai-chat-card").style.display = "block";
          $("#web-clip-card").style.display = "none";
          $("#ai-platform-badge").textContent = res.platform;
          $("#ai-msg-count").textContent = `${res.messageCount} messages`;
          const existing = workspace.chats.find((c) => c.url === res.url);
          $("#ai-chat-title").value = existing ? existing.title : res.title;
          $("#ai-chat-note").value = existing ? existing.note : "";
          if (existing) $("#ai-chat-folder").value = existing.folderId;
        }
      } catch {
        // Content script not ready yet; fall back cleanly to web clip card
      }
    }
  }

  function bindEvents() {
    document.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
        document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        $(`#panel-${btn.dataset.tab}`).classList.add("active");
      });
    });

    $("#btn-do-clip").addEventListener("click", clipActiveTab);
    $("#clip-prompt-select").addEventListener("change", syncClipPreview);

    $("#btn-copy-clip").addEventListener("click", async () => {
      const text = $("#clip-preview").value;
      if (!text) return;
      await navigator.clipboard.writeText(text);
      await noteSuccessfulExport();
      setStatus("Copied Markdown");
    });

    document.querySelectorAll("[data-send-ai]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = $("#clip-preview").value;
        if (!text) return;
        const targetPlatform = btn.dataset.sendAi;
        await store.setPendingClip({ text, targetPlatform });
        await noteSuccessfulExport();
        await chrome.runtime.sendMessage({
          type: "OPEN_AI_TARGET",
          platform: targetPlatform,
        });
        window.close();
      });
    });

    $("#btn-save-chat").addEventListener("click", async () => {
      if (!activeAiState) return;
      workspace = store.upsertChat(workspace, {
        url: activeAiState.url,
        title: $("#ai-chat-title").value || activeAiState.title,
        platform: activeAiState.platform,
        folderId: $("#ai-chat-folder").value,
        note: $("#ai-chat-note").value,
        excerpt: activeAiState.excerpt,
        transcript: activeAiState.transcript || "",
      });
      await store.saveWorkspace(workspace);
      renderWorkspace();
      setStatus("Saved to local folder");
    });

    $("#btn-export-md").addEventListener("click", async () => {
      if (!activeTab) return;
      const res = await chrome.tabs.sendMessage(activeTab.id, {
        type: "EXPORT_AI_CHAT",
        mode: "download",
      });
      if (res?.messageCount) {
        ratingState = await store.loadRatingState().catch(() => ratingState);
        syncRatingNudge();
      }
      setStatus(res?.messageCount ? `Exported ${res.messageCount} msgs` : "No messages found");
    });

    $("#btn-export-pdf").addEventListener("click", async () => {
      if (!activeTab) return;
      await chrome.tabs.sendMessage(activeTab.id, {
        type: "EXPORT_AI_CHAT",
        mode: "pdf",
      });
      ratingState = await store.loadRatingState().catch(() => ratingState);
      syncRatingNudge();
      setStatus("Opened print PDF view");
    });

    $("#btn-rate-now").addEventListener("click", async () => {
      ratingState = await store.markRated().catch(() => ratingState);
      syncRatingNudge();
      chrome.tabs.create({ url: store.CWS_REVIEW_URL });
    });

    $("#btn-rate-dismiss").addEventListener("click", async () => {
      ratingState = await store.dismissRatingPrompt().catch(() => ratingState);
      syncRatingNudge();
    });

    $("#link-foot-rate").addEventListener("click", () => {
      store.markRated().then((next) => {
        ratingState = next;
        syncRatingNudge();
      }).catch(() => {});
    });

    $("#ws-search").addEventListener("input", renderWorkspace);
    $("#ws-platform").addEventListener("change", renderWorkspace);

    $("#folder-strip").addEventListener("click", (e) => {
      if (e.target.id === "btn-show-add-folder") {
        const form = $("#add-folder-form");
        form.style.display = form.style.display === "none" ? "flex" : "none";
        if (form.style.display === "flex") $("#new-folder-name").focus();
        return;
      }
      const chip = e.target.closest("[data-folder]");
      if (chip) {
        selectedFolder = chip.dataset.folder;
        renderWorkspace();
      }
    });

    $("#add-folder-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("#new-folder-name").value.trim();
      if (!name) return;
      const res = store.addFolder(workspace, name);
      workspace = await store.saveWorkspace(res.workspace);
      selectedFolder = res.folderId;
      $("#new-folder-name").value = "";
      $("#add-folder-form").style.display = "none";
      renderFolderSelects();
      renderWorkspace();
      setStatus("Folder created");
    });

    $("#chat-list").addEventListener("click", async (e) => {
      const openBtn = e.target.closest("[data-open-url]");
      if (openBtn) {
        chrome.tabs.create({ url: openBtn.dataset.openUrl });
        return;
      }
      const delBtn = e.target.closest("[data-del-chat]");
      if (delBtn) {
        workspace = store.removeChat(workspace, delBtn.dataset.delChat);
        await store.saveWorkspace(workspace);
        renderWorkspace();
        setStatus("Removed");
      }
    });

    $("#btn-pro-badge")?.addEventListener("click", openProCard);
    $("#btn-nudge-upgrade")?.addEventListener("click", openProCard);
    $("#btn-nudge-dismiss")?.addEventListener("click", async () => {
      if (!proMod) return;
      proState = await proMod.dismissUpgradeNudge().catch(() => proState);
      syncProUI();
    });
    $("#btn-close-pro-card")?.addEventListener("click", () => {
      const card = $("#pro-license-card");
      if (card) card.style.display = "none";
    });

    $("#pro-activate-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!proMod) return;
      const input = $("#pro-license-input");
      const msg = $("#pro-activate-msg");
      const btn = $("#btn-activate-pro");
      const key = (input?.value || "").trim();
      if (!key) return;
      if (btn) btn.disabled = true;
      if (msg) msg.textContent = "Verifying license key…";
      try {
        const res = await proMod.activateLicense(key);
        if (res.ok) {
          proState = res.state;
          if (input) input.value = "";
          if (msg) msg.textContent = "";
          syncProUI();
          setStatus("Pro unlocked!");
        } else if (msg) {
          msg.textContent = res.error || "Invalid license key.";
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    $("#btn-deactivate-pro")?.addEventListener("click", async () => {
      if (!proMod) return;
      proState = await proMod.deactivateLicense();
      syncProUI();
      setStatus("Pro key removed");
    });

    $("#btn-export-obsidian-zip")?.addEventListener("click", () => {
      if (!proMod) return;
      if (!proState.isPro) {
        openProCard();
        setStatus("Unlock Pro ($12) for bulk Obsidian .zip");
        return;
      }
      const hits = store.filterChats(workspace, {
        search: $("#ws-search").value,
        folderId: selectedFolder,
        platform: $("#ws-platform").value,
      });
      if (!hits.length) {
        setStatus("Save at least 1 chat first");
        return;
      }
      const bundle = proMod.buildObsidianVaultBundle(workspace, { chats: hits });
      downloadBlob(bundle.filename, bundle.bytes, "application/zip");
      setStatus(`Exported ${bundle.chatCount} chats (.zip)`);
    });

    $("#btn-export-merged-brief")?.addEventListener("click", () => {
      if (!proMod) return;
      if (!proState.isPro) {
        openProCard();
        setStatus("Unlock Pro ($12) for Merged Briefs");
        return;
      }
      const hits = store.filterChats(workspace, {
        search: $("#ws-search").value,
        folderId: selectedFolder,
        platform: $("#ws-platform").value,
      });
      if (!hits.length) {
        setStatus("Save at least 1 chat first");
        return;
      }
      const folderObj = workspace.folders.find((f) => f.id === selectedFolder);
      const brief = proMod.buildMergedBrief(workspace, {
        chats: hits,
        scopeName: folderObj ? folderObj.name : "All Saved Chats",
      });
      downloadBlob(brief.filename, brief.markdown, "text/markdown;charset=utf-8");
      setStatus(`Exported merged brief (${brief.chatCount} chats)`);
    });

    $("#btn-backup-json").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(workspace, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `clipforai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("Backup exported");
    });

    $("#input-import-json").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        workspace = await store.saveWorkspace(store.normalizeWorkspace(parsed));
        renderFolderSelects();
        renderPromptOptions();
        renderWorkspace();
        renderPromptsList();
        setStatus("Backup imported");
      } catch {
        setStatus("Invalid JSON file");
      }
    });

    $("#prompt-search").addEventListener("input", renderPromptsList);
    $("#btn-toggle-new-prompt").addEventListener("click", () => {
      $("#new-prompt-form").style.display = "block";
      $("#np-title").focus();
    });
    $("#btn-cancel-prompt").addEventListener("click", () => {
      $("#new-prompt-form").style.display = "none";
    });
    $("#new-prompt-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      workspace = store.addPrompt(
        workspace,
        $("#np-title").value,
        $("#np-cat").value,
        $("#np-body").value
      );
      await store.saveWorkspace(workspace);
      $("#np-title").value = "";
      $("#np-body").value = "";
      $("#new-prompt-form").style.display = "none";
      renderPromptOptions();
      renderPromptsList();
      setStatus("Prompt saved");
    });

    $("#prompt-list").addEventListener("click", async (e) => {
      const insertBtn = e.target.closest("[data-insert-prompt]");
      if (insertBtn && activeTab) {
        const p = workspace.prompts.find((x) => x.id === insertBtn.dataset.insertPrompt);
        if (!p) return;
        const clean = p.body.replace("{{content}}", "").trim();
        await chrome.tabs.sendMessage(activeTab.id, { type: "INSERT_TEXT", text: clean });
        setStatus("Inserted");
        return;
      }
      const copyBtn = e.target.closest("[data-copy-prompt]");
      if (copyBtn) {
        const p = workspace.prompts.find((x) => x.id === copyBtn.dataset.copyPrompt);
        if (!p) return;
        await navigator.clipboard.writeText(p.body);
        setStatus("Copied prompt");
        return;
      }
      const delBtn = e.target.closest("[data-del-prompt]");
      if (delBtn) {
        workspace = store.deletePrompt(workspace, delBtn.dataset.delPrompt);
        await store.saveWorkspace(workspace);
        renderPromptOptions();
        renderPromptsList();
        setStatus("Deleted");
      }
    });
  }

  async function boot() {
    workspace = await store.loadWorkspace();
    ratingState = await store.loadRatingState();
    proState = proMod ? await proMod.loadProState() : { isPro: false };
    renderPromptOptions();
    renderFolderSelects();
    await initActiveTab();
    renderWorkspace();
    renderPromptsList();
    syncRatingNudge();
    syncProUI();
    bindEvents();
  }

  boot();
})();
