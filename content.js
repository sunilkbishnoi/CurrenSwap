chrome.storage.sync.get("preferredCurrency", ({ preferredCurrency }) => {
  if (!preferredCurrency || !document.body) return;
  const symbols = { "$": "USD", "€": "EUR", "₹": "INR", "£": "GBP" };
  const pattern = /([$€₹£])\s*(\d+(?:,\d+)*(?:\.\d+)?)(?!\d|[.,]\d)/g;
  const amountSyntax = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d+)?$/;
  const written = new WeakMap();

  async function convert(node) {
    const original = node.data;
    if (written.get(node) === original || !node.parentElement ||
        node.parentElement.isContentEditable ||
        node.parentElement.closest("script,style,noscript,textarea,select,code,pre")) return;
    const matches = [...original.matchAll(pattern)].filter(([, symbol, raw]) =>
      symbols[symbol] !== preferredCurrency && amountSyntax.test(raw));
    if (!matches.length) return;
    let result = original;
    for (const match of matches.reverse()) {
      const [full, symbol, raw] = match;
      try {
        const response = await chrome.runtime.sendMessage({
          action: "convertCurrency", amount: Number(raw.replaceAll(",", "")),
          fromCurrency: symbols[symbol], toCurrency: preferredCurrency
        });
        if (!response?.success) continue;
        result = result.slice(0, match.index) + response.convertedAmount +
          result.slice(match.index + full.length);
      } catch { return; }
    }
    if (node.isConnected && node.data === original && result !== original) {
      written.set(node, result);
      node.data = result;
    }
  }

  function scan(root) {
    if (root.nodeType === Node.TEXT_NODE) return void convert(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) void convert(walker.currentNode);
  }

  new MutationObserver(records => {
    const changed = new Set();
    for (const record of records) {
      if (record.type === "characterData") changed.add(record.target);
      else record.addedNodes.forEach(node => changed.add(node));
    }
    changed.forEach(scan);
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
  scan(document.body);
});
