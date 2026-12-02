/* Minimal MV3 service worker: zero background polling, zero network calls, zero tracking. */
"use strict";

const AI_TARGETS = {
  Claude: "https://claude.ai/new",
  ChatGPT: "https://chatgpt.com/",
  Gemini: "https://gemini.google.com/app",
  NotebookLM: "https://notebooklm.google.com/",
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return;
  if (message.type === "OPEN_AI_TARGET") {
    const url = AI_TARGETS[message.platform] || AI_TARGETS.Claude;
    chrome.tabs.create({ url }, () => {
      sendResponse({ ok: true, url });
    });
    return true;
  }
});
