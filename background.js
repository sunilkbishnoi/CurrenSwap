const API_URL = "https://api.exchangerate-api.com/v4/latest/USD";
const symbols = { USD: "$", EUR: "€", INR: "₹", GBP: "£" };
let rates, pending, refreshed = 0;

async function getRates() {
  if (rates && Date.now() - refreshed < 3600000) return rates;
  if (!pending) {
    pending = fetch(API_URL, { signal: AbortSignal.timeout(10000) })
      .then(response => {
        if (!response.ok) throw Error("Rates unavailable");
        return response.json();
      })
      .then(data => {
        if (!Object.keys(symbols).every(key =>
          Number.isFinite(data.rates?.[key]) && data.rates[key] > 0)) {
          throw Error("Incomplete rates");
        }
        refreshed = Date.now();
        rates = data.rates;
        return rates;
      })
      .finally(() => { pending = undefined; });
  }
  return pending;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action !== "convertCurrency") return false;
  const { amount, fromCurrency: from, toCurrency: to } = request;
  getRates().then(table => {
    const value = amount / table[from] * table[to];
    if (!Number.isFinite(value) || !Object.hasOwn(symbols, to)) throw Error("Invalid conversion");
    const formatted = value.toLocaleString(to === "INR" ? "en-IN" : "en-US",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    sendResponse({ success: true, convertedAmount: symbols[to] + " " + formatted });
  }).catch(() => sendResponse({ success: false, message: "Exchange rates unavailable" }));
  return true;
});
