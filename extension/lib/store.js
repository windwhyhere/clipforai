/* Local-first storage layer for folders, cross-platform AI chats, prompts & pending clip handoff */
(function (root) {
  "use strict";

  const STORAGE_KEY = "clipforai_workspace_v1";
  const PENDING_CLIP_KEY = "clipforai_pending_clip_v1";
  const RATING_STATE_KEY = "clipforai_rating_v1";
  const CWS_REVIEW_URL =
    "https://chromewebstore.google.com/detail/egagdpdjhdcgpmkbmchgeaadeildojei/reviews";
  const RATING_PROMPT_THRESHOLD = 2;

  const DEFAULT_FOLDERS = [
    { id: "inbox", name: "Inbox", color: "#C85A32" },
    { id: "research", name: "Research", color: "#2D6A4F" },
    { id: "product", name: "Product & SEO", color: "#3A5A8C" },
    { id: "coding", name: "Coding", color: "#7B4B94" },
  ];

  function createEmptyWorkspace() {
    const promptsMod = root.ClipForAIPrompts;
    const defaults = promptsMod ? promptsMod.DEFAULT_PROMPTS : [];
    return {
      version: 1,
      folders: DEFAULT_FOLDERS.map((f) => Object.assign({}, f)),
      chats: [],
      prompts: defaults.map((p) => Object.assign({}, p)),
    };
  }

  function normalizeWorkspace(raw) {
    const base = createEmptyWorkspace();
    if (!raw || typeof raw !== "object") return base;
    const folders =
      Array.isArray(raw.folders) && raw.folders.length
        ? raw.folders
            .filter((f) => f && f.id && f.name)
            .map((f) => ({
              id: String(f.id),
              name: String(f.name).trim().slice(0, 40),
              color: String(f.color || "#C85A32"),
            }))
        : base.folders;
    const chats = Array.isArray(raw.chats)
      ? raw.chats
          .filter((c) => c && c.url && c.title)
          .map((c) => ({
            id: String(c.id || c.url),
            url: String(c.url),
            title: String(c.title).trim().slice(0, 140),
            platform: String(c.platform || detectPlatform(c.url)),
            folderId: String(c.folderId || folders[0].id),
            note: String(c.note || "").trim().slice(0, 500),
            excerpt: String(c.excerpt || "").trim().slice(0, 1200),
            transcript: String(c.transcript || "").trim().slice(0, 60000),
            savedAt: String(c.savedAt || new Date().toISOString()),
          }))
      : [];
    const prompts =
      Array.isArray(raw.prompts) && raw.prompts.length
        ? raw.prompts
            .filter((p) => p && p.id && p.title && p.body)
            .map((p) => ({
              id: String(p.id),
              title: String(p.title).trim().slice(0, 60),
              category: String(p.category || "Custom").trim().slice(0, 24),
              body: String(p.body).trim().slice(0, 4000),
            }))
        : base.prompts;
    return { version: 1, folders, chats, prompts };
  }

  function detectPlatform(url) {
    const u = String(url || "").toLowerCase();
    if (u.includes("claude.ai")) return "Claude";
    if (u.includes("chatgpt.com") || u.includes("chat.openai.com")) return "ChatGPT";
    if (u.includes("gemini.google.com")) return "Gemini";
    if (u.includes("notebook.google.com") || u.includes("notebooklm.google.com")) return "NotebookLM";
    return "Web";
  }

  function upsertChat(workspace, entry) {
    const ws = normalizeWorkspace(workspace);
    const url = String(entry.url || "").trim();
    if (!url) throw new Error("Missing chat URL");
    const folderId = ws.folders.some((f) => f.id === entry.folderId)
      ? entry.folderId
      : ws.folders[0].id;
    const record = {
      id: url,
      url,
      title: String(entry.title || "Untitled Chat").trim().slice(0, 140),
      platform: String(entry.platform || detectPlatform(url)),
      folderId,
      note: String(entry.note || "").trim().slice(0, 500),
      excerpt: String(entry.excerpt || "").trim().slice(0, 1200),
      transcript: String(entry.transcript || "").trim().slice(0, 60000),
      savedAt: new Date().toISOString(),
    };
    const idx = ws.chats.findIndex((c) => c.url === url);
    if (idx >= 0) {
      ws.chats[idx] = Object.assign({}, ws.chats[idx], record);
    } else {
      ws.chats.unshift(record);
    }
    return ws;
  }

  function removeChat(workspace, url) {
    const ws = normalizeWorkspace(workspace);
    ws.chats = ws.chats.filter((c) => c.url !== url);
    return ws;
  }

  function addFolder(workspace, name, color) {
    const ws = normalizeWorkspace(workspace);
    const clean = String(name || "").trim().slice(0, 40);
    if (!clean) throw new Error("Folder name cannot be empty");
    const id =
      clean
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
        .replace(/^-+|-+$/g, "") || `folder-${Date.now()}`;
    const uniqueId = ws.folders.some((f) => f.id === id) ? `${id}-${Date.now().toString(36)}` : id;
    ws.folders.push({ id: uniqueId, name: clean, color: color || "#5E5A53" });
    return { workspace: ws, folderId: uniqueId };
  }

  function deleteFolder(workspace, folderId) {
    const ws = normalizeWorkspace(workspace);
    if (ws.folders.length <= 1) throw new Error("Keep at least one folder");
    ws.folders = ws.folders.filter((f) => f.id !== folderId);
    const fallbackId = ws.folders[0].id;
    ws.chats = ws.chats.map((c) =>
      c.folderId === folderId ? Object.assign({}, c, { folderId: fallbackId }) : c
    );
    return ws;
  }

  function addPrompt(workspace, title, category, body) {
    const ws = normalizeWorkspace(workspace);
    const cleanTitle = String(title || "").trim().slice(0, 60);
    const cleanBody = String(body || "").trim().slice(0, 4000);
    if (!cleanTitle || !cleanBody) throw new Error("Prompt title and body are required");
    ws.prompts.unshift({
      id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      category: String(category || "Custom").trim().slice(0, 24),
      body: cleanBody,
    });
    return ws;
  }

  function deletePrompt(workspace, promptId) {
    const ws = normalizeWorkspace(workspace);
    ws.prompts = ws.prompts.filter((p) => p.id !== promptId);
    return ws;
  }

  function filterChats(workspace, query) {
    const ws = normalizeWorkspace(workspace);
    const q = String((query && query.search) || "").trim().toLowerCase();
    const folderId = (query && query.folderId) || "all";
    const platform = (query && query.platform) || "all";
    return ws.chats.filter((c) => {
      if (folderId !== "all" && c.folderId !== folderId) return false;
      if (platform !== "all" && c.platform !== platform) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q) ||
        c.excerpt.toLowerCase().includes(q) ||
        c.platform.toLowerCase().includes(q)
      );
    });
  }

  async function loadWorkspace() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      return normalizeWorkspace(data[STORAGE_KEY]);
    }
    return createEmptyWorkspace();
  }

  async function saveWorkspace(workspace) {
    const clean = normalizeWorkspace(workspace);
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: clean });
    }
    return clean;
  }

  async function setPendingClip(payload) {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({
        [PENDING_CLIP_KEY]: Object.assign({}, payload, { createdAt: Date.now() }),
      });
    }
  }

  async function consumePendingClip(targetPlatform) {
    if (!(typeof chrome !== "undefined" && chrome.storage && chrome.storage.local)) return null;
    const data = await chrome.storage.local.get(PENDING_CLIP_KEY);
    const clip = data[PENDING_CLIP_KEY];
    if (!clip) return null;
    // Expire pending handoffs after 2 minutes so stale clips never hijack later sessions
    if (Date.now() - Number(clip.createdAt || 0) > 120_000) {
      await chrome.storage.local.remove(PENDING_CLIP_KEY);
      return null;
    }
    if (targetPlatform && clip.targetPlatform && clip.targetPlatform !== targetPlatform) {
      return null;
    }
    await chrome.storage.local.remove(PENDING_CLIP_KEY);
    return clip;
  }

  function normalizeRatingState(raw) {
    if (!raw || typeof raw !== "object") {
      return { exportCount: 0, dismissed: false, rated: false };
    }
    return {
      exportCount: Math.max(0, Number.parseInt(raw.exportCount, 10) || 0),
      dismissed: Boolean(raw.dismissed),
      rated: Boolean(raw.rated),
    };
  }

  function shouldShowRatingPrompt(state) {
    const s = normalizeRatingState(state);
    return !s.dismissed && !s.rated && s.exportCount >= RATING_PROMPT_THRESHOLD;
  }

  function recordSuccessfulExport(state) {
    const s = normalizeRatingState(state);
    return Object.assign({}, s, { exportCount: s.exportCount + 1 });
  }

  async function loadRatingState() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const data = await chrome.storage.local.get(RATING_STATE_KEY);
      return normalizeRatingState(data[RATING_STATE_KEY]);
    }
    return normalizeRatingState(null);
  }

  async function saveRatingState(state) {
    const clean = normalizeRatingState(state);
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [RATING_STATE_KEY]: clean });
    }
    return clean;
  }

  async function incrementExportCount() {
    const next = recordSuccessfulExport(await loadRatingState());
    return saveRatingState(next);
  }

  async function dismissRatingPrompt() {
    const current = await loadRatingState();
    return saveRatingState(Object.assign({}, current, { dismissed: true }));
  }

  async function markRated() {
    const current = await loadRatingState();
    return saveRatingState(Object.assign({}, current, { rated: true }));
  }

  const api = {
    STORAGE_KEY,
    PENDING_CLIP_KEY,
    RATING_STATE_KEY,
    CWS_REVIEW_URL,
    RATING_PROMPT_THRESHOLD,
    DEFAULT_FOLDERS,
    createEmptyWorkspace,
    normalizeWorkspace,
    detectPlatform,
    upsertChat,
    removeChat,
    addFolder,
    deleteFolder,
    addPrompt,
    deletePrompt,
    filterChats,
    loadWorkspace,
    saveWorkspace,
    setPendingClip,
    consumePendingClip,
    normalizeRatingState,
    shouldShowRatingPrompt,
    recordSuccessfulExport,
    loadRatingState,
    saveRatingState,
    incrementExportCount,
    dismissRatingPrompt,
    markRated,
  };
  root.ClipForAIStore = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
