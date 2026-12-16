const COINS = [
  { id: "bitcoin", name: "Bitcoin", symbol: "BTC", mark: "₿", color: "#f3a83b" },
  { id: "ethereum", name: "Ethereum", symbol: "ETH", mark: "◆", color: "#9b9eff" },
  { id: "solana", name: "Solana", symbol: "SOL", mark: "◎", color: "#90f2cb" },
  { id: "binancecoin", name: "BNB", symbol: "BNB", mark: "⬡", color: "#f3c84b" }
];

const FIAT_CURRENCIES = [
  "usd", "aed", "ars", "aud", "bdt", "bhd", "bmd", "brl", "cad", "chf",
  "clp", "cny", "czk", "dkk", "eur", "gbp", "gel", "hkd", "huf", "idr",
  "ils", "inr", "jpy", "krw", "kwd", "lkr", "mmk", "mxn", "myr", "ngn",
  "nok", "nzd", "php", "pkr", "pln", "rub", "sar", "sek", "sgd", "thb",
  "try", "twd", "uah", "vef", "vnd", "zar", "xdr"
];
const COUNTRY_CURRENCIES = [
  { code: "AE", name: "United Arab Emirates", currency: "aed" },
  { code: "AR", name: "Argentina", currency: "ars" },
  { code: "AU", name: "Australia", currency: "aud" },
  { code: "BD", name: "Bangladesh", currency: "bdt" },
  { code: "BH", name: "Bahrain", currency: "bhd" },
  { code: "BM", name: "Bermuda", currency: "bmd" },
  { code: "BR", name: "Brazil", currency: "brl" },
  { code: "CA", name: "Canada", currency: "cad" },
  { code: "CH", name: "Switzerland", currency: "chf" },
  { code: "CL", name: "Chile", currency: "clp" },
  { code: "CN", name: "China", currency: "cny" },
  { code: "CZ", name: "Czechia", currency: "czk" },
  { code: "DK", name: "Denmark", currency: "dkk" },
  { code: "EU", name: "Euro area", currency: "eur" },
  { code: "GB", name: "United Kingdom", currency: "gbp" },
  { code: "GE", name: "Georgia", currency: "gel" },
  { code: "HK", name: "Hong Kong", currency: "hkd" },
  { code: "HU", name: "Hungary", currency: "huf" },
  { code: "ID", name: "Indonesia", currency: "idr" },
  { code: "IL", name: "Israel", currency: "ils" },
  { code: "IN", name: "India", currency: "inr" },
  { code: "JP", name: "Japan", currency: "jpy" },
  { code: "KR", name: "South Korea", currency: "krw" },
  { code: "KW", name: "Kuwait", currency: "kwd" },
  { code: "LK", name: "Sri Lanka", currency: "lkr" },
  { code: "MM", name: "Myanmar", currency: "mmk" },
  { code: "MX", name: "Mexico", currency: "mxn" },
  { code: "MY", name: "Malaysia", currency: "myr" },
  { code: "NG", name: "Nigeria", currency: "ngn" },
  { code: "NO", name: "Norway", currency: "nok" },
  { code: "NZ", name: "New Zealand", currency: "nzd" },
  { code: "PH", name: "Philippines", currency: "php" },
  { code: "PK", name: "Pakistan", currency: "pkr" },
  { code: "PL", name: "Poland", currency: "pln" },
  { code: "RU", name: "Russia", currency: "rub" },
  { code: "SA", name: "Saudi Arabia", currency: "sar" },
  { code: "SE", name: "Sweden", currency: "sek" },
  { code: "SG", name: "Singapore", currency: "sgd" },
  { code: "TH", name: "Thailand", currency: "thb" },
  { code: "TR", name: "Türkiye", currency: "try" },
  { code: "TW", name: "Taiwan", currency: "twd" },
  { code: "UA", name: "Ukraine", currency: "uah" },
  { code: "US", name: "United States", currency: "usd" },
  { code: "VE", name: "Venezuela", currency: "vef" },
  { code: "VN", name: "Vietnam", currency: "vnd" },
  { code: "ZA", name: "South Africa", currency: "zar" }
];
const CURRENCY_NAMES = new Intl.DisplayNames(["en"], { type: "currency" });
const API = "/api";
const STORAGE_KEY = "crypto-live-dashboard-history-v1";
const CURRENCY_STORAGE_KEY = "crypto-live-dashboard-currency-prices-v1";
const MAX_SAMPLES = 6000;
const MAX_HOURLY_SAMPLES = 600;
const MAX_LIVE_SAMPLES = 3600;
const HOUR_MS = 60 * 60 * 1000;
const state = {
  coin: COINS[0],
  days: 7,
  chartMetric: "price",
  history: [],
  hourlyHistory: [],
  liveHistory: [],
  livePrice: null,
  liveSocket: null,
  reconnectTimer: null,
  sampleTimer: null,
  market: null,
  currencyPrices: {},
  currencyUpdatedAt: null,
  currencyTimer: null,
  currencyBusy: false,
  tradingConfigured: false,
  tradeSide: "BUY",
  pendingOrder: null,
  orderUncertain: false,
  busy: false,
  timer: null,
  toastTimer: null
};

const $ = (selector) => document.querySelector(selector);
const canvas = $("#price-chart");
const context = canvas.getContext("2d");
const chartWrap = $("#chart-wrap");
const tooltip = $("#chart-tooltip");
const loading = $("#chart-loading");

function formatCurrency(value, compact = false) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: value < 1 ? 6 : value < 100 ? 2 : 0
  }).format(value);
}

function formatChange(value) {
  if (!Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function formatSupply(value) {
  if (!Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value)} ${state.coin.symbol}`;
}

function updateChartDescription() {
  const metric = state.chartMetric === "market_cap" ? "market cap" : "price";
  const range = state.days === "max"
    ? "all available history"
    : state.days === 1
      ? "past 24 hours"
      : state.days === 7
        ? "past 1 week"
        : state.days === 30
          ? "past 1 month"
          : state.days === 365
            ? "past 1 year"
            : `past ${state.days} days`;
  $("#chart-subtitle").textContent = `${state.coin.name} ${metric} · ${range}`;
  $("#legend-name").textContent = state.chartMetric === "market_cap"
    ? `${state.coin.symbol} market cap · USD`
    : `${state.coin.symbol} / ${state.livePrice ? "USDT · Binance" : "USD"}`;
}

function formatFiatCurrency(value, currency) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: value < 1 ? 8 : 2
  }).format(value);
}

function currencyName(currency) {
  return CURRENCY_NAMES.of(currency.toUpperCase()) || currency.toUpperCase();
}

function renderCurrencyMatrix() {
  const selectedCountry = COUNTRY_CURRENCIES.find((country) => country.code === $("#country-currency").value);
  const search = $("#currency-search").value.trim().toLowerCase();
  const availableCurrencies = selectedCountry ? [selectedCountry.currency] : FIAT_CURRENCIES;
  const currencies = availableCurrencies.filter((currency) => {
    const countries = COUNTRY_CURRENCIES
      .filter((country) => country.currency === currency)
      .map((country) => country.name.toLowerCase());
    return currency.includes(search) || currencyName(currency).toLowerCase().includes(search)
      || countries.some((country) => country.includes(search));
  });
  $("#currency-count").textContent = selectedCountry
    ? `${selectedCountry.name} · ${selectedCountry.currency.toUpperCase()}`
    : `${currencies.length} of ${FIAT_CURRENCIES.length} supported currencies`;
  $("#currency-rows").innerHTML = currencies.map((currency) => {
    const countryName = selectedCountry?.name;
    const name = countryName ? `${countryName} · ${currencyName(currency)}` : currencyName(currency);
    const values = COINS.map((coin) => {
      return `<td>${formatFiatCurrency(state.currencyPrices[coin.id]?.[currency], currency)}</td>`;
    }).join("");
    return `<tr><th scope="row"><strong>${currency.toUpperCase()}</strong><span>${name}</span></th>${values}</tr>`;
  }).join("");
}

function loadCurrencyCache() {
  try {
    const saved = JSON.parse(localStorage.getItem(CURRENCY_STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object" || !saved.prices || typeof saved.prices !== "object") return;
    state.currencyPrices = saved.prices;
    state.currencyUpdatedAt = Number.isFinite(saved.updatedAt) ? saved.updatedAt : null;
  } catch {
    state.currencyPrices = {};
    state.currencyUpdatedAt = null;
  }
}

function saveCurrencyCache() {
  try {
    localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify({
      prices: state.currencyPrices,
      updatedAt: state.currencyUpdatedAt
    }));
  } catch {
    $("#currency-update").textContent += " · local cache unavailable";
  }
}

async function refreshCurrencyMatrix(showError = false) {
  if (state.currencyBusy) return;
  state.currencyBusy = true;
  $("#currency-update").textContent = state.currencyUpdatedAt ? "Updating currency prices…" : "Loading currency prices…";
  const ids = COINS.map((coin) => coin.id).join(",");
  const currencies = FIAT_CURRENCIES.join(",");
  try {
    const response = await fetch(`${API}/simple/price?ids=${ids}&vs_currencies=${currencies}`);
    if (!response.ok) throw new Error(`Currency-price request failed (${response.status}).`);
    const prices = await response.json();
    if (!FIAT_CURRENCIES.some((currency) => Number.isFinite(prices.bitcoin?.[currency]))) {
      throw new Error("CoinGecko returned no fiat currency prices.");
    }
    state.currencyPrices = prices;
    state.currencyUpdatedAt = Date.now();
    $("#currency-update").textContent = `Updated ${new Date(state.currencyUpdatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · CoinGecko`;
    saveCurrencyCache();
    renderCurrencyMatrix();
  } catch (error) {
    const hasCachedPrices = Object.keys(state.currencyPrices).length > 0;
    $("#currency-update").textContent = state.currencyUpdatedAt
      ? `Update failed; showing cached prices from ${new Date(state.currencyUpdatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · ${error.message}`
      : hasCachedPrices
        ? `Bulk update failed; showing available cached prices · ${error.message}`
        : `Currency prices unavailable · ${error.message}`;
    if (showError) setToast(error.message);
  } finally {
    state.currencyBusy = false;
  }
}

function localHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function storedCoin(id, saved = localHistory()) {
  const entry = saved[id];
  if (Array.isArray(entry)) return { history: entry, hourlyHistory: entry, market: null };
  const history = Array.isArray(entry?.history) ? entry.history : [];
  return {
    history,
    hourlyHistory: Array.isArray(entry?.hourlyHistory) ? entry.hourlyHistory : history,
    market: entry?.market && typeof entry.market === "object" ? entry.market : null
  };
}

function saveHistory() {
  const saved = localHistory();
  const previous = storedCoin(state.coin.id, saved);
  saved[state.coin.id] = {
    history: state.history.slice(-MAX_SAMPLES),
    hourlyHistory: state.hourlyHistory.slice(-MAX_HOURLY_SAMPLES),
    market: state.market || previous.market
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    $("#history-note").textContent = "CoinGecko history and market details are cached locally.";
  } catch {
    $("#history-note").textContent = "Browser storage is full; saved history may be unavailable.";
  }
}

function setToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove("visible"), 6000);
}

function renderWatchlist() {
  const saved = localHistory();
  $("#asset-list").innerHTML = COINS.map((coin) => {
    const latest = coin.id === state.coin.id && state.livePrice
      ? state.livePrice.price
      : storedCoin(coin.id, saved).history.at(-1)?.price;
    return `<button class="asset-option${coin.id === state.coin.id ? " selected" : ""}" type="button" data-coin="${coin.id}" aria-pressed="${coin.id === state.coin.id}">
      <span class="small-coin" style="background:${coin.color}">${coin.mark}</span>
      <span class="asset-option-text"><strong>${coin.name}</strong><span>${coin.symbol}</span></span>
      <span class="asset-option-price">${latest ? formatCurrency(latest) : "—"}</span>
    </button>`;
  }).join("");
}

function renderSummary() {
  const market = state.market;
  $("#coin-name").textContent = state.coin.name;
  $("#coin-symbol").textContent = `${state.coin.symbol} · ${state.livePrice ? "USDT spot" : "USD"}`;
  $("#coin-avatar").textContent = state.coin.mark;
  $("#coin-avatar").style.background = state.coin.color;
  if (!market) {
    $("#current-price").textContent = "—";
    $("#price-change").textContent = "—";
    $("#price-change").classList.remove("negative");
    $("#coin-rank").textContent = "—";
    $("#market-cap").textContent = "—";
    $("#market-cap-change").textContent = "";
    $("#volume").textContent = "—";
    $("#volume-to-market-cap").textContent = "—";
    $("#fully-diluted-valuation").textContent = "—";
    $("#circulating-supply").textContent = "—";
    $("#total-supply").textContent = "—";
    $("#max-supply").textContent = "—";
    $("#day-high").textContent = "—";
    $("#day-low").textContent = "—";
    $("#range-marker").style.left = "50%";
    updateChartDescription();
    return;
  }
  $("#current-price").textContent = formatCurrency(market.current_price);
  const change = $("#price-change");
  change.textContent = formatChange(market.price_change_percentage_24h);
  change.classList.toggle("negative", market.price_change_percentage_24h < 0);
  $("#coin-rank").textContent = Number.isFinite(market.market_cap_rank) ? `#${market.market_cap_rank}` : "—";
  $("#market-cap").textContent = formatCurrency(market.market_cap, true);
  const marketCapChange = $("#market-cap-change");
  marketCapChange.textContent = formatChange(market.market_cap_change_percentage_24h);
  marketCapChange.classList.toggle("negative", market.market_cap_change_percentage_24h < 0);
  $("#volume").textContent = formatCurrency(market.total_volume, true);
  const volumeToMarketCap = market.market_cap > 0 ? (market.total_volume / market.market_cap) * 100 : Number.NaN;
  $("#volume-to-market-cap").textContent = Number.isFinite(volumeToMarketCap) ? `${volumeToMarketCap.toFixed(2)}%` : "—";
  $("#fully-diluted-valuation").textContent = formatCurrency(market.fully_diluted_valuation, true);
  $("#circulating-supply").textContent = formatSupply(market.circulating_supply);
  $("#total-supply").textContent = formatSupply(market.total_supply);
  $("#max-supply").textContent = formatSupply(market.max_supply);
  const dayHigh = Math.max(market.high_24h, market.current_price);
  const dayLow = Math.min(market.low_24h, market.current_price);
  $("#day-high").textContent = formatCurrency(dayHigh);
  $("#day-low").textContent = formatCurrency(dayLow);
  const range = dayHigh - dayLow;
  const position = range > 0 ? ((market.current_price - dayLow) / range) * 100 : 50;
  $("#range-marker").style.left = `${Math.max(0, Math.min(100, position))}%`;
  updateChartDescription();
}

function validDecimal(value) {
  return /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0;
}

function updateTradeForm() {
  const type = $("#order-type").value;
  const limitMode = type === "LIMIT";
  const quantity = $("#trade-quantity").value.trim();
  const limitPrice = $("#limit-price").value.trim();
  const liveQuote = state.livePrice && Date.now() - state.livePrice.receivedAt <= 10000
    ? state.livePrice.price
    : null;
  const estimatePrice = limitMode ? Number(limitPrice) : liveQuote;
  const estimate = validDecimal(quantity) && Number.isFinite(estimatePrice)
    ? formatCurrency(Number(quantity) * estimatePrice)
    : "—";

  $("#trade-asset").textContent = `${state.coin.symbol}/USDT`;
  $("#trade-base").textContent = state.coin.symbol;
  $("#limit-price-field").hidden = !limitMode;
  $("#limit-price").required = limitMode;
  $("#trade-estimate").textContent = estimate;
  $("#review-order").textContent = `Review ${state.tradeSide.toLowerCase()}`;
  $("#review-order").classList.toggle("buy", state.tradeSide === "BUY");
  $("#review-order").classList.toggle("sell", state.tradeSide === "SELL");
  $("#review-order").disabled = !state.tradingConfigured
    || state.orderUncertain
    || !validDecimal(quantity)
    || (limitMode && !validDecimal(limitPrice))
    || (!limitMode && liveQuote === null);

  document.querySelectorAll(".side-button").forEach((button) => {
    const selected = button.dataset.side === state.tradeSide;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });

  if (state.orderUncertain) {
    $("#trade-setup").textContent = "Order status is unknown. Check Binance order history before placing another order; trading is paused in this page.";
  } else if (!state.tradingConfigured) {
    $("#trade-setup").textContent = "Real orders are disabled. Configure BINANCE_API_KEY and BINANCE_API_SECRET in the local server environment to enable trading.";
  } else if (!liveQuote && !limitMode) {
    $("#trade-setup").textContent = "Waiting for a fresh Binance price before enabling market orders.";
  } else {
    $("#trade-setup").textContent = "Trading is enabled for Binance Spot. API keys stay on the local server; withdrawals are not used.";
  }
}

async function loadTradingStatus() {
  try {
    const response = await fetch(`${API}/trading/status`);
    if (!response.ok) throw new Error(`Trading status request failed (${response.status}).`);
    const status = await response.json();
    state.tradingConfigured = status.configured === true;
    $("#trading-status").textContent = state.tradingConfigured
      ? "Binance Spot configured"
      : "Real trading disabled";
    $("#trading-status").classList.toggle("ready", state.tradingConfigured);
  } catch (error) {
    $("#trading-status").textContent = "Trading status unavailable";
    $("#trade-setup").textContent = `${error.message} Orders remain disabled.`;
  }
  updateTradeForm();
}

function reviewTrade(event) {
  event.preventDefault();
  if (!state.tradingConfigured || state.orderUncertain) return;

  const type = $("#order-type").value;
  const quantity = $("#trade-quantity").value.trim();
  const price = $("#limit-price").value.trim();
  const liveQuote = state.livePrice && Date.now() - state.livePrice.receivedAt <= 10000
    ? state.livePrice.price
    : null;
  if (!validDecimal(quantity) || (type === "LIMIT" && !validDecimal(price)) || (type === "MARKET" && liveQuote === null)) {
    updateTradeForm();
    return;
  }

  state.pendingOrder = {
    asset: state.coin.id,
    symbol: state.coin.symbol,
    side: state.tradeSide,
    type,
    quantity,
    price: type === "LIMIT" ? price : undefined,
    clientOrderId: crypto.randomUUID().replace(/-/g, "")
  };
  const executionPrice = type === "LIMIT" ? Number(price) : liveQuote;
  const estimate = formatCurrency(Number(quantity) * executionPrice);
  $("#order-review").textContent = `${state.tradeSide} ${quantity} ${state.coin.symbol} with a ${type.toLowerCase()} order. Estimated total: ${estimate} USDT${type === "LIMIT" ? ` at ${formatCurrency(Number(price))} USDT per ${state.coin.symbol}` : ` using the current Binance price of ${formatCurrency(liveQuote)} USDT`}.`;
  $("#confirm-order").textContent = `Confirm live ${state.tradeSide.toLowerCase()}`;
  $("#order-dialog").showModal();
}

function showTradeResult(message, kind) {
  const result = $("#trade-result");
  result.textContent = message;
  result.className = `trade-result ${kind}`;
  result.hidden = false;
}

async function submitConfirmedOrder() {
  const order = state.pendingOrder;
  if (!order || !state.tradingConfigured || state.orderUncertain) return;

  const confirmButton = $("#confirm-order");
  confirmButton.disabled = true;
  confirmButton.textContent = "Submitting to Binance…";
  try {
    const response = await fetch(`${API}/trading/order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(order)
    });
    const result = await response.json();
    if (!response.ok) {
      if (result.code === "ORDER_STATUS_UNKNOWN") {
        state.orderUncertain = true;
        $("#order-dialog").close();
        updateTradeForm();
      }
      showTradeResult(result.error || result.msg || `Binance rejected the order (${response.status}).`, "error");
      return;
    }

    $("#order-dialog").close();
    state.pendingOrder = null;
    const fill = result.executedQty && result.cummulativeQuoteQty
      ? ` Filled ${result.executedQty} ${order.symbol} for ${formatCurrency(Number(result.cummulativeQuoteQty))} USDT.`
      : "";
    showTradeResult(`${order.side} ${order.symbol} order ${result.status || "accepted"} (ID ${result.orderId}).${fill}`, "success");
    $("#trade-quantity").value = "";
    updateTradeForm();
  } catch (error) {
    state.orderUncertain = true;
    $("#order-dialog").close();
    updateTradeForm();
    showTradeResult(`${error.message} The order status is unknown. Check Binance order history before retrying.`, "error");
  } finally {
    confirmButton.disabled = false;
    confirmButton.textContent = `Confirm live ${(state.pendingOrder?.side || order.side).toLowerCase()}`;
  }
}

function visiblePoints() {
  const cutoff = state.days === "max" ? 0 : Date.now() - state.days * 24 * 60 * 60 * 1000;
  const points = new Map();
  [...state.history, ...state.liveHistory].forEach((point) => {
    if (point.time >= cutoff && Number.isFinite(chartValue(point))) points.set(point.time, point);
  });
  return [...points.values()].sort((a, b) => a.time - b.time);
}

function chartValue(point) {
  return state.chartMetric === "market_cap" ? point.marketCap : point.price;
}

function priceAtOrBefore(points, timestamp) {
  let low = 0;
  let high = points.length - 1;
  let match = -1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (points[middle].time <= timestamp) {
      match = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return match >= 0 ? points[match] : null;
}

function renderHourlyTable() {
  const now = Date.now();
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const cutoff = currentHour - 25 * HOUR_MS;
  const merged = new Map();
  [...state.hourlyHistory, ...state.history, ...state.liveHistory].forEach((point) => {
    if (point.time >= cutoff && Number.isFinite(point.price)) merged.set(point.time, point);
  });
  const points = [...merged.values()].sort((a, b) => a.time - b.time);
  const rows = [];
  let currentChange = null;
  let currentRange = "Waiting for hourly price history";

  for (let offset = 0; offset < 24; offset += 1) {
    const startTime = currentHour - offset * HOUR_MS;
    const endTime = Math.min(startTime + HOUR_MS, now);
    const startPoint = priceAtOrBefore(points, startTime);
    const endPoint = priceAtOrBefore(points, endTime);
    const startFresh = startPoint && startTime - startPoint.time <= 2 * HOUR_MS;
    const endFresh = endPoint && endTime - endPoint.time <= 2 * HOUR_MS;
    const percentage = startFresh && endFresh && startPoint.price > 0
      ? ((endPoint.price - startPoint.price) / startPoint.price) * 100
      : null;
    const changeClass = percentage === null ? "" : percentage > 0 ? "positive" : percentage < 0 ? "negative" : "neutral";
    const startLabel = new Date(startTime).toLocaleString([], { month: "short", day: "numeric", hour: "numeric" });
    const endLabel = new Date(startTime + HOUR_MS).toLocaleTimeString([], { hour: "numeric" });

    if (offset === 0) {
      currentChange = percentage;
      currentRange = `${startLabel} – ${endLabel}`;
    }
    rows.push(`<tr>
      <td>${startLabel} – ${endLabel}${offset === 0 ? '<span class="hour-current-tag">NOW</span>' : ""}</td>
      <td>${startFresh ? formatCurrency(startPoint.price) : "—"}</td>
      <td>${endFresh ? formatCurrency(endPoint.price) : "—"}</td>
      <td class="hour-change ${changeClass}">${percentage === null ? "—" : `${percentage > 0 ? "+" : ""}${percentage.toFixed(2)}%`}</td>
    </tr>`);
  }

  $("#hourly-rows").innerHTML = rows.join("");
  const currentChangeElement = $("#hourly-current-change");
  currentChangeElement.textContent = currentChange === null
    ? "—"
    : `${currentChange > 0 ? "+" : ""}${currentChange.toFixed(2)}%`;
  currentChangeElement.className = currentChange === null
    ? "hourly-current-value"
    : `hourly-current-value ${currentChange > 0 ? "positive" : currentChange < 0 ? "negative" : "neutral"}`;
  $("#hourly-current-range").textContent = currentRange;
}

function drawChart() {
  const rect = chartWrap.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);

  const points = visiblePoints();
  const pad = { top: 16, right: 68, bottom: 18, left: 3 };
  const width = rect.width - pad.left - pad.right;
  const height = rect.height - pad.top - pad.bottom;
  const values = points.map(chartValue);
  const fallbackValue = state.chartMetric === "market_cap" ? state.market?.market_cap : state.market?.current_price;
  if (Number.isFinite(fallbackValue) && !values.length) values.push(fallbackValue);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const spread = high - low;
  const margin = spread > 0 ? spread * 0.14 : Math.max(high * 0.003, 1);
  const min = low - margin;
  const max = high + margin;
  const x = (index) => pad.left + (points.length <= 1 ? width / 2 : (index / (points.length - 1)) * width);
  const y = (value) => pad.top + (1 - (value - min) / (max - min)) * height;

  context.font = "10px DM Sans, sans-serif";
  context.textBaseline = "middle";
  for (let index = 0; index < 4; index += 1) {
    const lineY = pad.top + (height / 3) * index;
    const value = max - ((max - min) / 3) * index;
    context.beginPath();
    context.strokeStyle = "rgba(43, 61, 48, .11)";
    context.setLineDash([3, 5]);
    context.moveTo(pad.left, lineY);
    context.lineTo(rect.width - 4, lineY);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = "#718076";
    context.textAlign = "right";
    context.fillText(formatCurrency(value, true), rect.width - 3, lineY);
  }

  if (!points.length) {
    context.fillStyle = "#68766d";
    context.textAlign = "center";
    const metric = state.chartMetric === "market_cap" ? "market-cap" : "price";
    context.fillText(`No ${metric} history available for this range.`, rect.width / 2, rect.height / 2);
    $("#chart-x-labels").innerHTML = "";
    return;
  }

  const firstValue = chartValue(points[0]);
  const lastValue = chartValue(points[points.length - 1]);
  const lineColor = lastValue >= firstValue ? "#07875b" : "#dc4552";
  const areaColor = lastValue >= firstValue ? "rgba(7, 135, 91, .16)" : "rgba(220, 69, 82, .13)";
  const gradient = context.createLinearGradient(0, pad.top, 0, pad.top + height);
  gradient.addColorStop(0, areaColor);
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.beginPath();
  points.forEach((point, index) => {
    if (index === 0) context.moveTo(x(index), y(chartValue(point)));
    else context.lineTo(x(index), y(chartValue(point)));
  });
  if (points.length === 1) context.lineTo(x(0) + 1, y(chartValue(points[0])));
  context.lineTo(x(points.length - 1), pad.top + height);
  context.lineTo(x(0), pad.top + height);
  context.closePath();
  context.fillStyle = gradient;
  context.fill();

  context.lineWidth = 2;
  context.lineJoin = "round";
  context.lineCap = "round";
  context.shadowBlur = 3;
  if (points.length === 1) {
    context.beginPath();
    context.moveTo(x(0), y(firstValue));
    context.lineTo(x(0) + 1, y(firstValue));
    context.strokeStyle = lineColor;
    context.shadowColor = lineColor;
    context.stroke();
  } else {
    for (let index = 1; index < points.length; index += 1) {
      const previousValue = chartValue(points[index - 1]);
      const currentValue = chartValue(points[index]);
      const segmentColor = (previousValue + currentValue) / 2 >= firstValue ? "#07875b" : "#dc4552";
      context.beginPath();
      context.moveTo(x(index - 1), y(previousValue));
      context.lineTo(x(index), y(currentValue));
      context.strokeStyle = segmentColor;
      context.shadowColor = segmentColor;
      context.stroke();
    }
  }
  context.shadowBlur = 0;

  const last = points[points.length - 1];
  context.beginPath();
  context.arc(x(points.length - 1), y(lastValue), 3.5, 0, Math.PI * 2);
  context.fillStyle = lineColor;
  context.fill();
  context.beginPath();
  context.arc(x(points.length - 1), y(lastValue), 7, 0, Math.PI * 2);
  context.strokeStyle = lineColor;
  context.lineWidth = 1;
  context.stroke();

  const start = new Date(points[0].time);
  const end = new Date(points[points.length - 1].time);
  const dateOptions = state.days === 1
    ? { hour: "numeric", minute: "2-digit" }
    : state.days === "max"
      ? { year: "2-digit", month: "short" }
      : { month: "short", day: "numeric" };
  $("#chart-x-labels").innerHTML = [0, 1, 2, 3, 4].map((index) => {
    const date = new Date(start.getTime() + ((end.getTime() - start.getTime()) * index) / 4);
    return `<span>${date.toLocaleString("en-US", dateOptions)}</span>`;
  }).join("");
}

function addPriceSample(price) {
  if (!Number.isFinite(price)) return;
  const now = Date.now();
  const previous = state.history.at(-1);
  const marketCap = Number.isFinite(state.market?.circulating_supply)
    ? price * state.market.circulating_supply
    : undefined;
  const point = { time: now, price, marketCap };
  if (previous && now - previous.time < 1000) state.history[state.history.length - 1] = point;
  else state.history.push(point);
  state.history = state.history.slice(-MAX_SAMPLES);
  saveHistory();
}

function stopLiveStream() {
  clearTimeout(state.reconnectTimer);
  if (state.liveSocket) {
    state.liveSocket.onclose = null;
    state.liveSocket.close();
    state.liveSocket = null;
  }
}

function connectLiveStream() {
  const coin = state.coin;
  const pair = {
    bitcoin: "btcusdt",
    ethereum: "ethusdt",
    solana: "solusdt",
    binancecoin: "bnbusdt"
  }[coin.id];
  const socket = new WebSocket(`wss://stream.binance.com:9443/ws/${pair}@trade`);
  state.liveSocket = socket;
  $("#stream-status").textContent = "Connecting to Binance trades…";

  socket.onopen = () => {
    if (state.liveSocket === socket) $("#stream-status").textContent = "Binance live · 1-second chart";
  };
  socket.onmessage = (event) => {
    if (state.liveSocket !== socket) return;
    try {
      const trade = JSON.parse(event.data);
      const price = Number(trade.p);
      if (Number.isFinite(price)) state.livePrice = { price, receivedAt: Date.now() };
    } catch (error) {
      console.error("Could not parse Binance trade data:", error);
    }
  };
  socket.onerror = () => {
    if (state.liveSocket === socket) $("#stream-status").textContent = "Binance stream interrupted · reconnecting…";
    socket.close();
  };
  socket.onclose = () => {
    if (state.liveSocket !== socket) return;
    state.liveSocket = null;
    $("#stream-status").textContent = "Reconnecting to Binance…";
    state.reconnectTimer = setTimeout(connectLiveStream, 3000);
  };
}

function startLiveStream() {
  stopLiveStream();
  state.liveHistory = [];
  state.livePrice = null;
  connectLiveStream();
}

function sampleLivePrice() {
  const quote = state.livePrice;
  if (!quote || Date.now() - quote.receivedAt > 10000) return;

  const marketCap = Number.isFinite(state.market?.circulating_supply)
    ? quote.price * state.market.circulating_supply
    : undefined;
  const point = { time: Date.now(), price: quote.price, marketCap };
  state.liveHistory.push(point);
  state.liveHistory = state.liveHistory.slice(-MAX_LIVE_SAMPLES);
  if (!state.market) {
    state.market = {
      market_cap: Number.NaN,
      total_volume: Number.NaN,
      high_24h: Number.NaN,
      low_24h: Number.NaN,
      price_change_percentage_24h: Number.NaN
    };
  }
  state.market = {
    ...state.market,
    current_price: quote.price,
    market_cap: Number.isFinite(marketCap) ? marketCap : state.market.market_cap
  };
  renderSummary();
  const watchlistPrice = $(`#asset-list [data-coin="${state.coin.id}"] .asset-option-price`);
  if (watchlistPrice) watchlistPrice.textContent = formatCurrency(quote.price);
  $("#updated-at").textContent = `Live · Binance · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}`;
  updateTradeForm();
  drawChart();
  renderHourlyTable();
}

async function fetchMarket() {
  const coinId = state.coin.id;
  const response = await fetch(`${API}/coins/${coinId}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`);
  if (!response.ok) throw new Error(`Market data request failed (${response.status}).`);
  const data = await response.json();
  const market = data.market_data;
  if (!market?.current_price?.usd) throw new Error("CoinGecko returned incomplete market data.");
  if (state.coin.id !== coinId) return;
  state.market = {
    current_price: market.current_price.usd,
    market_cap: market.market_cap?.usd,
    total_volume: market.total_volume?.usd,
    high_24h: market.high_24h?.usd,
    low_24h: market.low_24h?.usd,
    price_change_percentage_24h: market.price_change_percentage_24h,
    market_cap_rank: data.market_cap_rank,
    market_cap_change_percentage_24h: market.market_cap_change_percentage_24h,
    fully_diluted_valuation: market.fully_diluted_valuation?.usd,
    circulating_supply: market.circulating_supply,
    total_supply: market.total_supply,
    max_supply: market.max_supply
  };
  const currencyPrices = Object.fromEntries(FIAT_CURRENCIES
    .filter((currency) => Number.isFinite(market.current_price[currency]))
    .map((currency) => [currency, market.current_price[currency]]));
  if (Object.keys(currencyPrices).length) {
    state.currencyPrices[coinId] = { ...state.currencyPrices[coinId], ...currencyPrices };
    saveCurrencyCache();
    if (!state.currencyUpdatedAt) {
      $("#currency-update").textContent = `Partial prices for ${state.coin.symbol} · ${state.currencyBusy ? "updating all currencies" : "bulk refresh unavailable"}`;
    }
    renderCurrencyMatrix();
  }
  addPriceSample(state.market.current_price);
  renderSummary();
  renderWatchlist();
  $("#updated-at").textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}`;
  drawChart();
  renderHourlyTable();
}

async function fetchHistory() {
  const coinId = state.coin.id;
  const days = state.days;
  const cached = storedCoin(coinId);
  state.history = cached.history.filter((point) => Number.isFinite(point.time) && Number.isFinite(point.price));
  drawChart();
  const response = await fetch(`${API}/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`);
  if (!response.ok) throw new Error(`Price history request failed (${response.status}).`);
  const data = await response.json();
  if (!Array.isArray(data.prices)) throw new Error("CoinGecko returned incomplete price history.");
  if (state.coin.id !== coinId || state.days !== days) return;
  const marketCaps = Array.isArray(data.market_caps) ? data.market_caps : [];
  const fetchedPoints = data.prices
    .map(([time, price], index) => ({
      time,
      price,
      marketCap: Number.isFinite(marketCaps[index]?.[1]) ? marketCaps[index][1] : undefined
    }))
    .filter((point) => Number.isFinite(point.time) && Number.isFinite(point.price));
  if (days !== "max" && days <= 7) {
    const hourlyCutoff = Date.now() - 25 * HOUR_MS;
    state.hourlyHistory = fetchedPoints.filter((point) => point.time >= hourlyCutoff);
  }
  const historyByTime = new Map(state.history.map((point) => [point.time, point]));
  fetchedPoints.forEach((point) => historyByTime.set(point.time, point));
  state.history = [...historyByTime.values()].sort((a, b) => a.time - b.time).slice(-MAX_SAMPLES);
  saveHistory();
  drawChart();
  renderHourlyTable();
}

async function refresh(showError = true) {
  if (state.busy) return;
  state.busy = true;
  $("#refresh-button").classList.add("spinning");
  try {
    await fetchMarket();
  } catch (error) {
    $("#updated-at").textContent = state.livePrice
      ? "Live price active · market details unavailable"
      : state.market
        ? "Showing saved data · API unavailable"
        : "Market data unavailable";
    if (showError) setToast(`${error.message} ${state.market ? "Showing saved market data." : "Check your connection or try again shortly."}`);
  } finally {
    state.busy = false;
    $("#refresh-button").classList.remove("spinning");
  }
}

async function changeCoin(coin) {
  if (state.coin.id === coin.id) return;
  state.coin = coin;
  startLiveStream();
  state.tradeSide = "BUY";
  state.pendingOrder = null;
  $("#trade-quantity").value = "";
  $("#limit-price").value = "";
  if ($("#order-dialog").open) $("#order-dialog").close();
  const cached = storedCoin(coin.id);
  state.market = cached.market;
  $("#updated-at").textContent = state.market ? "Showing saved data · refreshing…" : "Loading market data…";
  loading.classList.remove("hidden");
  renderWatchlist();
  renderSummary();
  updateTradeForm();
  state.history = cached.history;
  state.hourlyHistory = cached.hourlyHistory;
  drawChart();
  renderHourlyTable();
  await loadSelectedCoin();
}

async function loadSelectedCoin() {
  const results = await Promise.allSettled([fetchHistory(), fetchMarket()]);
  loading.classList.add("hidden");
  const [, marketResult] = results;
  if (marketResult.status === "rejected") {
    $("#updated-at").textContent = state.livePrice
      ? "Live price active · market details unavailable"
      : state.market
        ? "Showing saved data · API unavailable"
        : "Market data unavailable";
  }
  const failures = results
    .filter((result) => result.status === "rejected")
    .map((result) => result.reason.message);
  if (failures.length) {
    setToast(`${failures.join(" ")} ${state.market ? "Showing saved market data when available." : "Check your connection or try again shortly."}`);
  }
}

function updateTimer() {
  clearInterval(state.timer);
  state.timer = setInterval(() => refresh(false), Number($("#refresh-interval").value) * 1000);
}

function handleChartPointer(event) {
  const points = visiblePoints();
  if (!points.length) return;
  const rect = canvas.getBoundingClientRect();
  const plotWidth = rect.width - 71;
  const relativeX = Math.max(0, Math.min(plotWidth, event.clientX - rect.left - 3));
  const index = points.length === 1 ? 0 : Math.round((relativeX / plotWidth) * (points.length - 1));
  const point = points[index];
  const metric = state.chartMetric === "market_cap" ? "market cap" : "price";
  tooltip.textContent = `${formatCurrency(chartValue(point))} ${metric} · ${new Date(point.time).toLocaleString()}`;
  tooltip.style.display = "block";
  tooltip.style.left = `${Math.max(5, Math.min(rect.width - tooltip.offsetWidth - 5, relativeX + 9))}px`;
  tooltip.style.top = `${Math.max(5, Math.min(rect.height - 34, event.clientY - rect.top - 37))}px`;
}

$("#asset-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-coin]");
  if (button) changeCoin(COINS.find((coin) => coin.id === button.dataset.coin));
});

document.querySelectorAll(".range-button").forEach((button) => {
  button.addEventListener("click", async () => {
    const range = button.dataset.range === "max" ? "max" : Number(button.dataset.range);
    if (state.days === range) return;
    state.days = range;
    document.querySelectorAll(".range-button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    updateChartDescription();
    loading.classList.remove("hidden");
    try {
      await fetchHistory();
    } catch (error) {
      setToast(`${error.message} Showing saved price samples when available.`);
    } finally {
      loading.classList.add("hidden");
      drawChart();
    }
  });
});

document.querySelectorAll(".chart-metric-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.chartMetric = button.dataset.metric;
    document.querySelectorAll(".chart-metric-button").forEach((item) => {
      const selected = item === button;
      item.classList.toggle("selected", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    updateChartDescription();
    drawChart();
  });
});

$("#refresh-button").addEventListener("click", () => {
  refresh(true);
  refreshCurrencyMatrix(true);
});
$("#refresh-interval").addEventListener("change", updateTimer);
$("#currency-refresh").addEventListener("click", () => refreshCurrencyMatrix(true));
$("#currency-search").addEventListener("input", renderCurrencyMatrix);
$("#country-currency").addEventListener("change", renderCurrencyMatrix);
$("#trade-form").addEventListener("submit", reviewTrade);
$("#trade-quantity").addEventListener("input", updateTradeForm);
$("#limit-price").addEventListener("input", updateTradeForm);
$("#order-type").addEventListener("change", updateTradeForm);
document.querySelectorAll(".side-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.tradeSide = button.dataset.side;
    updateTradeForm();
  });
});
$("#cancel-order").addEventListener("click", () => {
  state.pendingOrder = null;
  $("#order-dialog").close();
});
$("#confirm-order").addEventListener("click", submitConfirmedOrder);
$("#order-dialog").addEventListener("click", (event) => {
  if (event.target === $("#order-dialog")) {
    state.pendingOrder = null;
    $("#order-dialog").close();
  }
});
canvas.addEventListener("pointermove", handleChartPointer);
canvas.addEventListener("pointerleave", () => { tooltip.style.display = "none"; });
new ResizeObserver(drawChart).observe(chartWrap);

loadCurrencyCache();
$("#country-currency").innerHTML = [
  '<option value="all">All supported currencies</option>',
  ...COUNTRY_CURRENCIES.map((country) => `<option value="${country.code}">${country.name} (${country.currency.toUpperCase()})</option>`)
].join("");
$("#country-currency").value = "IN";
renderWatchlist();
renderCurrencyMatrix();
startLiveStream();
state.sampleTimer = setInterval(sampleLivePrice, 1000);
const initialCache = storedCoin(state.coin.id);
state.history = initialCache.history;
state.hourlyHistory = initialCache.hourlyHistory;
state.market = initialCache.market;
if (state.market) {
  renderSummary();
  $("#updated-at").textContent = "Showing saved data · refreshing…";
}
drawChart();
renderHourlyTable();
loadSelectedCoin();
loadTradingStatus();
refreshCurrencyMatrix();
state.currencyTimer = setInterval(() => refreshCurrencyMatrix(), 60000);
updateTimer();
