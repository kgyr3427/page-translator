const originalTexts = new Map();
let isTranslated = false;
const EXCLUDED_TAGS = new Set([
  "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA",
  "INPUT", "SELECT", "CODE", "PRE", "KBD", "SVG", "CANVAS", "IFRAME"
]);
function collectTranslatableNodes() {
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (EXCLUDED_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        const text = node.textContent.trim();
        if (text.length < 2) return NodeFilter.FILTER_REJECT;
        if (/^[\d\s\p{P}]+$/u.test(text)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
}
async function translatePage(targetLang) {
  if (isTranslated) return;
  const nodes = collectTranslatableNodes();
  const texts = nodes.map(n => n.textContent);
  const resp = await chrome.runtime.sendMessage({
    action: "translateBatch",
    texts,
    targetLang
  });
  if (!resp?.translations) return;
  nodes.forEach((node, i) => {
    const translated = resp.translations[i];
    if (translated) {
      originalTexts.set(node, node.textContent);
      node.textContent = translated;
    }
  });
  isTranslated = true;
}
function restorePage() {
  for (const [node, original] of originalTexts) {
    node.textContent = original;
  }
  originalTexts.clear();
  isTranslated = false;
}
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "translatePage") {
    translatePage(msg.targetLang).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.action === "restorePage") {
    restorePage();
    sendResponse({ ok: true });
  }
});
