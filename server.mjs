import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac } from "node:crypto";

const publicRoot = resolve(fileURLToPath(new URL("./public/", import.meta.url)));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";
const coinIds = new Set(["bitcoin", "ethereum", "solana", "binancecoin"]);
const fiatCurrencyCodes = new Set([
  "usd", "aed", "ars", "aud", "bdt", "bhd", "bmd", "brl", "cad", "chf",
  "clp", "cny", "czk", "dkk", "eur", "gbp", "gel", "hkd", "huf", "idr",
  "ils", "inr", "jpy", "krw", "kwd", "lkr", "mmk", "mxn", "myr", "ngn",
  "nok", "nzd", "php", "pkr", "pln", "rub", "sar", "sek", "sgd", "thb",
  "try", "twd", "uah", "vef", "vnd", "zar", "xdr"
]);
const tradeSymbols = {
  bitcoin: "BTCUSDT",
  ethereum: "ETHUSDT",
  solana: "SOLUSDT",
  binancecoin: "BNBUSDT"
};
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4096) {
      const error = new Error("Request body is too large.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.status = 400;
    throw error;
  }
}

createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${request.headers.host}`).pathname;

  if (pathname === "/api/trading/status" && request.method === "GET") {
    const configured = Boolean(process.env.BINANCE_API_KEY && process.env.BINANCE_API_SECRET);
    sendJson(response, 200, {
      configured,
      message: configured
        ? "Binance Spot credentials are configured on the local server."
        : "Trading is disabled. Configure BINANCE_API_KEY and BINANCE_API_SECRET on the server."
    });
    return;
  }

  if (pathname === "/api/trading/order") {
    if (request.method !== "POST") {
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }
    const allowedOrigins = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`]);
    if (!allowedOrigins.has(request.headers.origin)) {
      sendJson(response, 403, { error: "Orders must be submitted from this local dashboard." });
      return;
    }
    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 415, { error: "Expected application/json." });
      return;
    }

    const apiKey = process.env.BINANCE_API_KEY;
    const apiSecret = process.env.BINANCE_API_SECRET;
    if (!apiKey || !apiSecret) {
      sendJson(response, 503, {
        error: "Trading is disabled. Configure Binance credentials on the local server first."
      });
      return;
    }

    let order;
    try {
      order = await readJsonBody(request);
    } catch (error) {
      sendJson(response, error.status || 400, { error: error.message });
      return;
    }

    if (!order || typeof order !== "object" || Array.isArray(order)) {
      sendJson(response, 400, { error: "Order must be a JSON object." });
      return;
    }
    const symbol = tradeSymbols[order.asset];
    const validDecimal = (value) => typeof value === "string"
      && value.length <= 32
      && /^\d+(?:\.\d+)?$/.test(value)
      && Number.isFinite(Number(value))
      && Number(value) > 0;
    if (!coinIds.has(order.asset) || !symbol || !["BUY", "SELL"].includes(order.side)
      || !["MARKET", "LIMIT"].includes(order.type)
      || !validDecimal(order.quantity)
      || (order.type === "LIMIT" && !validDecimal(order.price))
      || typeof order.clientOrderId !== "string"
      || !/^[A-Za-z0-9_-]{1,36}$/.test(order.clientOrderId)) {
      sendJson(response, 400, { error: "Invalid asset, side, order type, quantity, price, or client order ID." });
      return;
    }

    const params = new URLSearchParams({
      symbol,
      side: order.side,
      type: order.type,
      quantity: order.quantity,
      newClientOrderId: order.clientOrderId,
      recvWindow: "5000",
      timestamp: String(Date.now())
    });
    if (order.type === "LIMIT") {
      params.set("price", order.price);
      params.set("timeInForce", "GTC");
    }
    const signature = createHmac("sha256", apiSecret).update(params.toString()).digest("hex");
    const url = `https://api.binance.com/api/v3/order?${params}&signature=${signature}`;

    try {
      const upstream = await fetch(url, {
        method: "POST",
        headers: {
          "X-MBX-APIKEY": apiKey,
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(10000)
      });
      const text = await upstream.text();
      let result;
      try {
        result = JSON.parse(text);
      } catch {
        console.error("Binance returned a non-JSON order response.");
        sendJson(response, 502, {
          code: "ORDER_STATUS_UNKNOWN",
          error: "Binance returned an unreadable order response. Check order history before retrying."
        });
        return;
      }
      if (upstream.status >= 500) {
        sendJson(response, 502, {
          code: "ORDER_STATUS_UNKNOWN",
          error: "Binance returned a server error. Check order history before retrying."
        });
        return;
      }
      sendJson(response, upstream.status, result);
    } catch {
      console.error("Binance order request failed; check order status before retrying.");
      sendJson(response, 502, {
        code: "ORDER_STATUS_UNKNOWN",
        error: "Order status is unknown. Check Binance order history before retrying."
      });
    }
    return;
  }

  if (pathname.startsWith("/api/trading/")) {
    sendJson(response, 404, { error: "Unsupported trading endpoint." });
    return;
  }

  if (pathname === "/api/simple/price") {
    if (request.method !== "GET") {
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }
    const params = new URL(request.url, `http://${request.headers.host}`).searchParams;
    const ids = [...new Set((params.get("ids") || "").split(",").filter(Boolean))];
    const currencies = [...new Set((params.get("vs_currencies") || "").split(",").filter(Boolean))];
    if (!ids.length || ids.some((id) => !coinIds.has(id))
      || !currencies.length || currencies.some((currency) => !fiatCurrencyCodes.has(currency))) {
      sendJson(response, 400, { error: "Unsupported coin or fiat currency." });
      return;
    }

    const upstreamUrl = new URL("https://api.coingecko.com/api/v3/simple/price");
    upstreamUrl.searchParams.set("ids", ids.join(","));
    upstreamUrl.searchParams.set("vs_currencies", currencies.join(","));
    try {
      const upstream = await fetch(upstreamUrl, { headers: { Accept: "application/json" } });
      const body = await upstream.text();
      response.writeHead(upstream.status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      });
      response.end(body);
    } catch (error) {
      console.error("CoinGecko currency-price request failed:", error);
      sendJson(response, 502, { error: "CoinGecko currency prices are unavailable." });
    }
    return;
  }

  if (pathname.startsWith("/api/")) {
    const match = pathname.match(/^\/api\/coins\/(bitcoin|ethereum|solana|binancecoin)(\/market_chart)?$/);
    if (request.method !== "GET" || !match || !coinIds.has(match[1])) {
      response.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: "Unsupported market data endpoint" }));
      return;
    }

    const params = new URL(request.url, `http://${request.headers.host}`).searchParams;
    const endpoint = match[2] ? "market_chart" : "coin";
    const allowedParams = endpoint === "market_chart"
      ? ["vs_currency", "days"]
      : ["localization", "tickers", "market_data", "community_data", "developer_data", "sparkline"];
    const upstreamUrl = new URL(`https://api.coingecko.com/api/v3/coins/${match[1]}${match[2] || ""}`);
    allowedParams.forEach((key) => {
      if (params.has(key)) upstreamUrl.searchParams.set(key, params.get(key));
    });

    try {
      const upstream = await fetch(upstreamUrl, { headers: { Accept: "application/json" } });
      const body = await upstream.text();
      response.writeHead(upstream.status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      });
      response.end(body);
    } catch (error) {
      console.error("CoinGecko request failed:", error);
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: "CoinGecko is unavailable" }));
    }
    return;
  }

  const requestedFile = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  const filePath = resolve(publicRoot, requestedFile);

  if (filePath !== publicRoot && !filePath.startsWith(`${publicRoot}${sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    const body = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    response.end(body);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }
    console.error("Failed to serve dashboard file:", error);
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Internal server error");
  }
}).listen(port, host, () => {
  console.log(`Crypto Live Dashboard running at http://localhost:${port}`);
});
