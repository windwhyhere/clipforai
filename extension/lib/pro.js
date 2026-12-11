/* ClipForAI Pro Engine — 100% local ZIP / Obsidian Vault exporter + optional License Key activation.
 * Zero background network requests; network verification runs ONLY when the user clicks "Activate".
 */
(function (root) {
  "use strict";

  const PRO_STATE_KEY = "clipforai_pro_v1";
  const UPGRADE_NUDGE_THRESHOLD = 3;

  // Live Creem checkout & Worker license activation endpoint
  const PRO_CONFIG = {
    provider: "creem", // "creem" | "lemonsqueezy" | "gumroad"
    checkoutUrl: "https://www.creem.io/product/prod_5t86Nlu4MOl4UnlegsCPlG",
    earlyBirdPrice: "$12",
    regularPrice: "$19",
    // Creem activation proxy hosted on clipforai.app Worker (keeps CREEM_API_KEY server-side)
    creemVerifyEndpoint: "https://clipforai.app/api/license/activate",
    // Optional LemonSqueezy / Gumroad fallback settings
    lemonSqueezyStoreId: "",
    lemonSqueezyProductId: "",
    gumroadProductId: "",
    supportEmail: "goodabear6@gmail.com",
  };

  /* ---- Pure-JS Zero-Dependency PKZIP (STORE + CRC32) Builder ---- */
  const CRC_TABLE = (function buildCrcTable() {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(String(str || ""));
  }

  function dosDateTime(dateObj) {
    const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
    const year = Math.max(1980, d.getFullYear()) - 1980;
    const dosDate = ((year & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
    const dosTime =
      ((d.getHours() & 0x1f) << 11) |
      ((d.getMinutes() & 0x3f) << 5) |
      ((Math.floor(d.getSeconds() / 2)) & 0x1f);
    return { dosDate, dosTime };
  }

  function createZipBytes(files) {
    const entries = [];
    const localParts = [];
    let offset = 0;
    const { dosDate, dosTime } = dosDateTime(new Date());

    for (const file of files) {
      const nameBytes = encodeUtf8(String(file.path || "file.md").replace(/^\/+/, ""));
      const dataBytes =
        file.content instanceof Uint8Array ? file.content : encodeUtf8(file.content || "");
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // compression: STORE
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);
      entries.push({ nameBytes, crc, size, offset });
      offset += localHeader.length + dataBytes.length;
    }

    const centralParts = [];
    let centralSize = 0;
    for (const e of entries) {
      const ch = new Uint8Array(46 + e.nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); // version made by
      cv.setUint16(6, 20, true); // version needed
      cv.setUint16(8, 0x0800, true); // UTF-8
      cv.setUint16(10, 0, true); // STORE
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, e.crc, true);
      cv.setUint32(20, e.size, true);
      cv.setUint32(24, e.size, true);
      cv.setUint16(28, e.nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, e.offset, true);
      ch.set(e.nameBytes, 46);
      centralParts.push(ch);
      centralSize += ch.length;
    }

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const part of localParts) {
      out.set(part, pos);
      pos += part.length;
    }
    for (const part of centralParts) {
      out.set(part, pos);
      pos += part.length;
    }
    out.set(eocd, pos);
    return out;
  }

  /* ---- Obsidian Vault & Merged Research Brief Builders ---- */
  function slugSegment(raw, fallback) {
    const clean = String(raw || "")
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 56);
    return clean || fallback || "note";
  }

  function yamlEscape(val) {
    return JSON.stringify(String(val || "").replace(/\r?\n/g, " ").trim());
  }

  function formatObsidianChatNote(chat, folderName) {
    const platTag = slugSegment(chat.platform, "ai");
    const folderTag = slugSegment(folderName, "inbox");
    const savedDate = String(chat.savedAt || new Date().toISOString()).slice(0, 10);
    const frontmatter = [
      "---",
      `title: ${yamlEscape(chat.title)}`,
      `platform: ${yamlEscape(chat.platform)}`,
      `folder: ${yamlEscape(folderName)}`,
      `source: ${yamlEscape(chat.url)}`,
      `saved_at: ${yamlEscape(savedDate)}`,
      `tags: [clipforai, ai-chat, ${platTag}, ${folderTag}]`,
      "---",
      "",
    ].join("\n");

    const bodyParts = [`# ${chat.title || "Untitled Chat"}`];
    if (chat.note) {
      bodyParts.push(`> **Note:** ${chat.note}`);
    }
    if (chat.transcript && chat.transcript.trim()) {
      bodyParts.push(chat.transcript.trim());
    } else if (chat.excerpt && chat.excerpt.trim()) {
      bodyParts.push(`## Saved Excerpt\n\n${chat.excerpt.trim()}`);
      bodyParts.push(`> Original thread: ${chat.url}`);
    } else {
      bodyParts.push(`> Original thread: ${chat.url}`);
    }
    return `${frontmatter}${bodyParts.join("\n\n")}\n`;
  }

  function buildObsidianVaultBundle(workspace, options) {
    const opts = options || {};
    const folders = Array.isArray(workspace && workspace.folders) ? workspace.folders : [];
    const folderMap = Object.fromEntries(folders.map((f) => [f.id, f.name]));
    const chats = Array.isArray(opts.chats)
      ? opts.chats
      : Array.isArray(workspace && workspace.chats)
        ? workspace.chats
        : [];
    const exportedDate = String(opts.exportedDate || new Date().toISOString().slice(0, 10));

    const usedPaths = new Set();
    const files = [];
    const byFolder = new Map();

    for (const chat of chats) {
      const folderName = folderMap[chat.folderId] || "Inbox";
      const folderDir = slugSegment(folderName, "inbox");
      const baseSlug = slugSegment(chat.title, "chat");
      let relPath = `${folderDir}/${baseSlug}.md`;
      let n = 2;
      while (usedPaths.has(relPath)) {
        relPath = `${folderDir}/${baseSlug}-${n}.md`;
        n += 1;
      }
      usedPaths.add(relPath);

      files.push({
        path: relPath,
        content: formatObsidianChatNote(chat, folderName),
      });

      if (!byFolder.has(folderName)) byFolder.set(folderName, []);
      byFolder.get(folderName).push({
        title: chat.title || "Untitled Chat",
        platform: chat.platform || "AI",
        savedDate: String(chat.savedAt || exportedDate).slice(0, 10),
        wikiTarget: relPath.replace(/\.md$/, ""),
        note: chat.note || "",
      });
    }

    const indexLines = [
      "---",
      `title: "ClipForAI Vault Index"`,
      `exported_at: ${yamlEscape(exportedDate)}`,
      `total_chats: ${chats.length}`,
      "tags: [clipforai, moc, index]",
      "---",
      "",
      "# ClipForAI Vault Index",
      "",
      `> Exported locally on ${exportedDate} · ${chats.length} conversations across ${byFolder.size} folders.`,
      "",
    ];

    for (const [folderName, entries] of byFolder.entries()) {
      indexLines.push(`## ${folderName} (${entries.length})`, "");
      for (const e of entries) {
        const notePart = e.note ? ` — ${e.note}` : "";
        indexLines.push(`- [[${e.wikiTarget}|${e.title}]] (${e.platform} · ${e.savedDate})${notePart}`);
      }
      indexLines.push("");
    }

    files.unshift({
      path: "INDEX.md",
      content: indexLines.join("\n").trim() + "\n",
    });

    const bytes = createZipBytes(files);
    return {
      filename: `clipforai-obsidian-vault-${exportedDate}.zip`,
      fileCount: files.length,
      chatCount: chats.length,
      files,
      bytes,
    };
  }

  function buildMergedBrief(workspace, options) {
    const opts = options || {};
    const folders = Array.isArray(workspace && workspace.folders) ? workspace.folders : [];
    const folderMap = Object.fromEntries(folders.map((f) => [f.id, f.name]));
    const chats = Array.isArray(opts.chats)
      ? opts.chats
      : Array.isArray(workspace && workspace.chats)
        ? workspace.chats
        : [];
    const scopeName = String(opts.scopeName || "All Saved Chats");
    const exportedDate = String(opts.exportedDate || new Date().toISOString().slice(0, 10));

    const lines = [
      "---",
      `title: ${yamlEscape(`ClipForAI Research Brief — ${scopeName}`)}`,
      `exported_at: ${yamlEscape(exportedDate)}`,
      `chat_count: ${chats.length}`,
      "tags: [clipforai, research-brief]",
      "---",
      "",
      `# Research Brief: ${scopeName}`,
      "",
      `> Generated locally by ClipForAI Pro on ${exportedDate} · ${chats.length} conversations.`,
      "",
      "## Contents",
      "",
    ];

    chats.forEach((c, idx) => {
      lines.push(`${idx + 1}. **${c.title || "Untitled Chat"}** (${c.platform || "AI"} · ${folderMap[c.folderId] || "Inbox"})`);
    });
    lines.push("", "---", "");

    chats.forEach((c, idx) => {
      const folderName = folderMap[c.folderId] || "Inbox";
      lines.push(`## ${idx + 1}. ${c.title || "Untitled Chat"}`);
      lines.push(
        `> **Platform:** ${c.platform || "AI"} · **Folder:** ${folderName} · **Saved:** ${String(c.savedAt || exportedDate).slice(0, 10)} · **URL:** ${c.url}`
      );
      if (c.note) {
        lines.push(`> **Note:** ${c.note}`);
      }
      lines.push("");
      if (c.transcript && c.transcript.trim()) {
        lines.push(c.transcript.trim());
      } else if (c.excerpt && c.excerpt.trim()) {
        lines.push(c.excerpt.trim());
      } else {
        lines.push("_No local transcript captured yet. Re-save this chat to include full turns._");
      }
      lines.push("", "---", "");
    });

    return {
      filename: `clipforai-brief-${slugSegment(scopeName, "all")}-${exportedDate}.md`,
      chatCount: chats.length,
      markdown: lines.join("\n").trim() + "\n",
    };
  }

  /* ---- License State & Verification ---- */
  function normalizeProState(raw) {
    if (!raw || typeof raw !== "object") {
      return {
        isPro: false,
        licenseKey: "",
        provider: "",
        activatedAt: "",
        customerEmail: "",
        nudgeDismissed: false,
      };
    }
    return {
      isPro: Boolean(raw.isPro),
      licenseKey: String(raw.licenseKey || "").trim(),
      provider: String(raw.provider || "").trim(),
      activatedAt: String(raw.activatedAt || "").trim(),
      customerEmail: String(raw.customerEmail || "").trim(),
      nudgeDismissed: Boolean(raw.nudgeDismissed),
    };
  }

  function computeOfflineChecksum(body) {
    let hash = 2166136261;
    const text = String(body || "").toUpperCase();
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return (hash & 0xffff).toString(16).toUpperCase().padStart(4, "0");
  }

  function generateOfflineLicenseKey(seedCode) {
    const clean = String(seedCode || "EARLY001")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .padEnd(8, "X")
      .slice(0, 8);
    const p1 = clean.slice(0, 4);
    const p2 = clean.slice(4, 8);
    const chk = computeOfflineChecksum(`CFAI-PRO-${p1}-${p2}`);
    return `CFAI-PRO-${p1}-${p2}-${chk}`;
  }

  function isValidOfflineLicenseKey(rawKey) {
    const key = String(rawKey || "").trim().toUpperCase();
    const m = key.match(/^CFAI-PRO-([A-Z0-9]{4})-([A-Z0-9]{4})-([0-9A-F]{4})$/);
    if (!m) return false;
    return computeOfflineChecksum(`CFAI-PRO-${m[1]}-${m[2]}`) === m[3];
  }

  function shouldShowUpgradeNudge(proState, ratingState) {
    const pro = normalizeProState(proState);
    if (pro.isPro || pro.nudgeDismissed) return false;
    const count = Number((ratingState && ratingState.exportCount) || 0);
    return count >= UPGRADE_NUDGE_THRESHOLD;
  }

  async function verifyLicenseOnline(rawKey, config, fetchImpl) {
    const key = String(rawKey || "").trim();
    const cfg = Object.assign({}, PRO_CONFIG, config || {});
    const doFetch = fetchImpl || (typeof fetch === "function" ? fetch : null);
    if (!doFetch) {
      return { ok: false, error: "Network verification is unavailable in this environment." };
    }

    if (cfg.provider === "creem") {
      const endpoint = String(cfg.creemVerifyEndpoint || "https://clipforai.app/api/license/activate");
      const resp = await doFetch(endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          key,
          instance_name: "ClipForAI Chrome",
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && (data.ok || data.activated || data.status === "active")) {
        return {
          ok: true,
          provider: "creem",
          customerEmail: String(data.customer_email || ""),
        };
      }
      return {
        ok: false,
        error: String(data?.error || data?.message || "Invalid or inactive Creem license key."),
      };
    }

    if (cfg.provider === "gumroad") {
      if (!cfg.gumroadProductId) {
        return { ok: false, error: "Gumroad product ID is not configured yet." };
      }
      const body = new URLSearchParams({
        product_id: cfg.gumroadProductId,
        license_key: key,
        increment_uses_count: "true",
      });
      const resp = await doFetch("https://api.gumroad.com/v2/licenses/verify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && data.success && !data.purchase?.refunded && !data.purchase?.chargebacked) {
        return {
          ok: true,
          provider: "gumroad",
          customerEmail: String(data.purchase?.email || ""),
        };
      }
      return {
        ok: false,
        error: String(data?.message || "Invalid or refunded Gumroad license key."),
      };
    }

    // Default: LemonSqueezy License API
    const resp = await doFetch("https://api.lemonsqueezy.com/v1/licenses/activate", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        license_key: key,
        instance_name: "ClipForAI Chrome",
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data || !data.activated) {
      return {
        ok: false,
        error: String(data?.error || "License key could not be activated. Check key and try again."),
      };
    }
    if (
      cfg.lemonSqueezyStoreId &&
      String(data.meta?.store_id || "") !== String(cfg.lemonSqueezyStoreId)
    ) {
      return { ok: false, error: "This license key belongs to a different store." };
    }
    if (
      cfg.lemonSqueezyProductId &&
      String(data.meta?.product_id || "") !== String(cfg.lemonSqueezyProductId)
    ) {
      return { ok: false, error: "This license key is not valid for ClipForAI Pro." };
    }
    return {
      ok: true,
      provider: "lemonsqueezy",
      customerEmail: String(data.meta?.customer_email || ""),
    };
  }

  async function activateLicense(rawKey, options) {
    const key = String(rawKey || "").trim();
    if (!key || key.length < 8) {
      return { ok: false, error: "Please paste a valid license key." };
    }

    // 1. Offline verifiable direct-issue key (CFAI-PRO-XXXX-XXXX-CHK)
    if (key.toUpperCase().startsWith("CFAI-PRO-")) {
      if (!isValidOfflineLicenseKey(key)) {
        return { ok: false, error: "Invalid ClipForAI license key checksum." };
      }
      const next = normalizeProState({
        isPro: true,
        licenseKey: key.toUpperCase(),
        provider: "offline",
        activatedAt: new Date().toISOString(),
        nudgeDismissed: true,
      });
      await saveProState(next);
      return { ok: true, state: next };
    }

    // 2. Online LemonSqueezy / Gumroad License API (only triggered by explicit user click)
    try {
      const res = await verifyLicenseOnline(
        key,
        options && options.config,
        options && options.fetchImpl
      );
      if (!res.ok) return { ok: false, error: res.error };
      const next = normalizeProState({
        isPro: true,
        licenseKey: key,
        provider: res.provider || PRO_CONFIG.provider,
        activatedAt: new Date().toISOString(),
        customerEmail: res.customerEmail || "",
        nudgeDismissed: true,
      });
      await saveProState(next);
      return { ok: true, state: next };
    } catch {
      return { ok: false, error: "Could not reach license server. Check connection and retry." };
    }
  }

  async function loadProState() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const data = await chrome.storage.local.get(PRO_STATE_KEY);
      return normalizeProState(data[PRO_STATE_KEY]);
    }
    return normalizeProState(null);
  }

  async function saveProState(state) {
    const clean = normalizeProState(state);
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [PRO_STATE_KEY]: clean });
    }
    return clean;
  }

  async function deactivateLicense() {
    return saveProState(normalizeProState({ nudgeDismissed: false }));
  }

  async function dismissUpgradeNudge() {
    const cur = await loadProState();
    return saveProState(Object.assign({}, cur, { nudgeDismissed: true }));
  }

  const api = {
    PRO_STATE_KEY,
    UPGRADE_NUDGE_THRESHOLD,
    PRO_CONFIG,
    crc32,
    createZipBytes,
    formatObsidianChatNote,
    buildObsidianVaultBundle,
    buildMergedBrief,
    normalizeProState,
    generateOfflineLicenseKey,
    isValidOfflineLicenseKey,
    shouldShowUpgradeNudge,
    verifyLicenseOnline,
    activateLicense,
    loadProState,
    saveProState,
    deactivateLicense,
    dismissUpgradeNudge,
  };

  root.ClipForAIPro = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
