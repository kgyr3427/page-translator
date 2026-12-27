const cache = new Map();
const CACHE_LIMIT = 500;
async function callGoogleTranslate(text, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data[0][0][0];
}
async function translateBatch(texts, targetLang) {
  const results = new Array(texts.length);
  const toRequest = [];
  texts.forEach((text, i) => {
    const key = `${targetLang}:${text}`;
    if (cache.has(key)) {
      results[i] = cache.get(key);
    } else {
      toRequest.push({ index: i, text, key });
    }
  });
  const unique = new Map();
  toRequest.forEach(item => {
    if (!unique.has(item.text)) unique.set(item.text, []);
    unique.get(item.text).push(item);
  });
  const entries = [...unique.entries()];
  const CONCURRENCY = 3;
  for (let i = 0; i < entries.length; i += CONCURRENCY) {
    const batch = entries.slice(i, i + CONCURRENCY);
    const translated = await Promise.all(
      batch.map(async ([text, items]) => {
        try {
          const result = await callGoogleTranslate(text, targetLang);
          items.forEach(item => {
            results[item.index] = result;
            cache.set(item.key, result);
          });
        } catch (e) {
          items.forEach(item => { results[item.index] = null; });
        }
      })
    );
  }
  while (cache.size > CACHE_LIMIT) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  return results;
}
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "translateBatch") {
    translateBatch(msg.texts, msg.targetLang)
      .then(translations => sendResponse({ translations }))
      .catch(e => sendResponse({ translations: null, error: e.message }));
    return true;
  }
});
