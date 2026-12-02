/* Zero-dependency DOM/HTML to clean Markdown converter & AI chat transcript formatter */
(function (root) {
  "use strict";

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "IFRAME", "SVG", "CANVAS",
    "NAV", "FOOTER", "ASIDE", "FORM", "BUTTON", "INPUT", "SELECT", "TEXTAREA",
  ]);

  function normalizeWhitespace(text) {
    return String(text || "").replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ");
  }

  function cleanBlankLines(md) {
    return String(md || "")
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function escapeLinkText(text) {
    return String(text || "").replace(/[\[\]]/g, "\\$&").replace(/\s+/g, " ").trim();
  }

  function resolveUrl(href, baseUrl) {
    const raw = String(href || "").trim();
    if (!raw || raw.startsWith("javascript:") || raw.startsWith("#")) return "";
    try {
      return baseUrl ? new URL(raw, baseUrl).href : raw;
    } catch {
      return raw;
    }
  }

  function domNodeToMarkdown(node, opts) {
    if (!node) return "";
    const baseUrl = (opts && opts.baseUrl) || "";
    const depth = (opts && opts.listDepth) || 0;

    if (node.nodeType === 3) {
      return normalizeWhitespace(node.nodeValue || "");
    }
    if (node.nodeType !== 1) return "";

    const tag = String(node.tagName || "").toUpperCase();
    if (SKIP_TAGS.has(tag)) return "";
    if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return "";

    const childrenMd = (extraOpts) => {
      const nextOpts = Object.assign({}, opts, extraOpts || {});
      let out = "";
      const kids = node.childNodes || [];
      for (let i = 0; i < kids.length; i++) {
        out += domNodeToMarkdown(kids[i], nextOpts);
      }
      return out;
    };

    if (/^H[1-6]$/.test(tag)) {
      const level = Number(tag.charAt(1));
      const text = childrenMd().replace(/\s+/g, " ").trim();
      return text ? `\n\n${"#".repeat(level)} ${text}\n\n` : "";
    }
    if (tag === "P") {
      const text = childrenMd().trim();
      return text ? `\n\n${text}\n\n` : "";
    }
    if (tag === "BR") return "  \n";
    if (tag === "HR") return "\n\n---\n\n";
    if (tag === "STRONG" || tag === "B") {
      const t = childrenMd().trim();
      return t ? `**${t}**` : "";
    }
    if (tag === "EM" || tag === "I") {
      const t = childrenMd().trim();
      return t ? `*${t}*` : "";
    }
    if (tag === "DEL" || tag === "S") {
      const t = childrenMd().trim();
      return t ? `~~${t}~~` : "";
    }
    if (tag === "PRE") {
      const codeEl = node.querySelector ? node.querySelector("code") : null;
      const cls = (codeEl && codeEl.className) || node.className || "";
      const langMatch = String(cls).match(/(?:language-|lang-)([a-z0-9_+-]+)/i);
      const lang = langMatch ? langMatch[1].toLowerCase() : "";
      const raw = (codeEl ? codeEl.textContent : node.textContent) || "";
      const code = raw.replace(/^\n+|\n+$/g, "");
      return code ? `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n` : "";
    }
    if (tag === "CODE") {
      const raw = String(node.textContent || "").trim();
      if (!raw) return "";
      return raw.includes("`") ? `\`\` ${raw} \`\`` : `\`${raw}\``;
    }
    if (tag === "BLOCKQUOTE") {
      const inner = cleanBlankLines(childrenMd());
      if (!inner) return "";
      const quoted = inner
        .split("\n")
        .map((line) => (line.trim() ? `> ${line}` : ">"))
        .join("\n");
      return `\n\n${quoted}\n\n`;
    }
    if (tag === "A") {
      const href = resolveUrl(node.getAttribute ? node.getAttribute("href") : "", baseUrl);
      const label = escapeLinkText(childrenMd());
      if (!label) return "";
      return href ? `[${label}](${href})` : label;
    }
    if (tag === "IMG") {
      const alt = String((node.getAttribute && node.getAttribute("alt")) || "").trim();
      const src = resolveUrl(node.getAttribute ? node.getAttribute("src") : "", baseUrl);
      return alt && src ? `![${escapeLinkText(alt)}](${src})` : "";
    }
    if (tag === "UL" || tag === "OL") {
      const items = [];
      let index = 1;
      const kids = node.childNodes || [];
      for (let i = 0; i < kids.length; i++) {
        const kid = kids[i];
        if (kid.nodeType === 1 && String(kid.tagName || "").toUpperCase() === "LI") {
          const indent = "  ".repeat(depth);
          const bullet = tag === "OL" ? `${index++}. ` : "- ";
          const inner = cleanBlankLines(domNodeToMarkdown(kid, { baseUrl, listDepth: depth + 1 }));
          if (inner) {
            const lines = inner.split("\n");
            items.push(
              `${indent}${bullet}${lines[0]}` +
                (lines.length > 1 ? "\n" + lines.slice(1).map((l) => `${indent}  ${l}`).join("\n") : "")
            );
          }
        }
      }
      return items.length ? `\n\n${items.join("\n")}\n\n` : "";
    }
    if (tag === "LI") {
      return childrenMd({ listDepth: depth });
    }
    if (tag === "TABLE") {
      const rows = [];
      const trs = node.querySelectorAll ? Array.from(node.querySelectorAll("tr")) : [];
      for (const tr of trs) {
        const cells = Array.from(tr.children || [])
          .filter((c) => c.tagName === "TH" || c.tagName === "TD")
          .map((c) => domNodeToMarkdown(c, { baseUrl }).replace(/\s+/g, " ").replace(/\|/g, "\\|").trim());
        if (cells.length) rows.push(cells);
      }
      if (!rows.length) return "";
      const colCount = Math.max(...rows.map((r) => r.length));
      const pad = (r) => Array.from({ length: colCount }, (_, i) => r[i] || "");
      const header = `| ${pad(rows[0]).join(" | ")} |`;
      const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
      const body = rows.slice(1).map((r) => `| ${pad(r).join(" | ")} |`);
      return `\n\n${[header, sep, ...body].join("\n")}\n\n`;
    }

    return childrenMd();
  }

  function formatClippedPage(meta) {
    const title = String(meta.title || "Untitled Page").trim();
    const url = String(meta.url || "").trim();
    const body = cleanBlankLines(meta.markdown || "");
    const clippedAt = meta.clippedAt || new Date().toISOString().slice(0, 10);
    const lines = [`# ${title}`];
    if (url) lines.push(`> Source: ${url} · Clipped: ${clippedAt}`);
    if (body) lines.push("", body);
    return lines.join("\n").trim();
  }

  function formatChatTranscript(chat) {
    const title = String(chat.title || "AI Conversation").trim();
    const platform = String(chat.platform || "AI").trim();
    const url = String(chat.url || "").trim();
    const exportedAt = chat.exportedAt || new Date().toISOString().slice(0, 16).replace("T", " ");
    const messages = Array.isArray(chat.messages) ? chat.messages : [];
    const lines = [
      `# ${title}`,
      "",
      `- **Platform**: ${platform}`,
      url ? `- **URL**: ${url}` : "",
      `- **Exported**: ${exportedAt}`,
      `- **Messages**: ${messages.length}`,
      "",
      "---",
      "",
    ].filter((line, idx, arr) => !(line === "" && idx > 0 && arr[idx - 1] === ""));

    for (const msg of messages) {
      const roleLabel =
        msg.role === "user"
          ? "## User"
          : msg.role === "note"
            ? `## ${String(msg.heading || `${platform} Note`).trim()}`
            : `## ${platform}`;
      const content = cleanBlankLines(msg.content || "");
      if (!content) continue;
      lines.push(roleLabel, "", content, "", "---", "");
    }
    return cleanBlankLines(lines.join("\n"));
  }

  function estimateTokens(text) {
    const str = String(text || "").trim();
    if (!str) return 0;
    // Conservative heuristic: ~4 chars per token for Latin, ~1.5 chars for CJK
    const cjk = (str.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) || []).length;
    const other = str.length - cjk;
    return Math.max(1, Math.round(cjk / 1.5 + other / 4));
  }

  function slugifyFilename(title, ext) {
    const base = String(title || "clipforai-export")
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);
    return `${base || "clipforai-export"}.${ext || "md"}`;
  }

  const api = {
    domNodeToMarkdown,
    cleanBlankLines,
    formatClippedPage,
    formatChatTranscript,
    estimateTokens,
    slugifyFilename,
  };
  root.ClipForAIMarkdown = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
