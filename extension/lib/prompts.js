/* Built-in high-leverage workflow prompts for Claude, ChatGPT & Gemini */
(function (root) {
  "use strict";

  const DEFAULT_PROMPTS = [
    {
      id: "summarize-exec",
      title: "Executive Brief",
      category: "Research",
      body: "Summarize the page below in 5 crisp bullet points: core thesis, key numbers/evidence, hidden caveats, and 1 actionable takeaway.\n\n{{content}}",
    },
    {
      id: "competitor-teardown",
      title: "Product / SEO Teardown",
      category: "Product",
      body: "Analyze the product or page below from a product builder & SEO perspective:\n1. Target user & core job-to-be-done\n2. Positioning & pricing hook\n3. Weaknesses / unmet gaps a simpler tool could beat\n\n{{content}}",
    },
    {
      id: "extract-actions",
      title: "Action Checklist",
      category: "Productivity",
      body: "Extract every concrete step, requirement, tool, or decision from the content below into a prioritized checklist. Skip fluff.\n\n{{content}}",
    },
    {
      id: "critique-claims",
      title: "Steelman & Fact-Check",
      category: "Research",
      body: "Identify the strongest arguments and the weakest assumptions or missing evidence in the text below. Be direct and concise.\n\n{{content}}",
    },
    {
      id: "translate-natural",
      title: "Natural Bilingual Digest",
      category: "Writing",
      body: "Translate the core ideas below into natural, idiomatic Chinese while keeping technical terms, product names, and metrics accurate.\n\n{{content}}",
    },
    {
      id: "code-extract",
      title: "Docs to Implementation",
      category: "Coding",
      body: "Distill the documentation below into the minimal working setup steps, exact config/code snippets, and common pitfalls to avoid.\n\n{{content}}",
    },
  ];

  function applyPromptTemplate(templateBody, markdownContent) {
    const body = String(templateBody || "").trim();
    const content = String(markdownContent || "").trim();
    if (!body) return content;
    if (body.includes("{{content}}")) {
      return body.replace("{{content}}", content);
    }
    return content ? `${body}\n\n${content}` : body;
  }

  const api = { DEFAULT_PROMPTS, applyPromptTemplate };
  root.ClipForAIPrompts = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
