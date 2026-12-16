# Crypto Live Dashboard

A lightweight cryptocurrency dashboard with a live-updating price chart, asset watchlist, market summaries, adjustable refresh timing, and locally saved price samples.

## Run locally

Requires Node.js 18 or newer. No packages need to be installed.

```sh
node server.mjs
```

Open [http://localhost:4173](http://localhost:4173). To use a different port, set the `PORT` environment variable before starting the server. The dashboard opens directly without an account or login. The server binds to `127.0.0.1` by default; keep it local, especially if you configure Binance trading credentials.

## Project files

- `server.mjs` — local web server and market-data/trading API routes.
- `public/index.html` — dashboard page structure.
- `public/styles.css` — dashboard styling and responsive layout.
- `public/app.js` — browser-side market data, charts, and interactions.
- `package.json` — project metadata and the `npm start` command.
- `README.md` — setup, feature, and safety instructions.

## Data and features

- The local server proxies allow-listed CoinGecko public API requests for market summaries and historical data.
- Binance's public trade WebSocket streams Bitcoin, Ethereum, Solana, and BNB prices in USDT; the chart samples the latest real trade once per second without generating artificial price movement.
- Historical charts support 24-hour, 1-week, 1-month, 1-year, and all-available-history views, with price and market-cap modes. Live one-second price samples are kept while the dashboard is open; live market cap is estimated from circulating supply.
- Asset details include market-cap rank, market cap, 24-hour volume and volume/market-cap ratio, fully diluted valuation, and circulating/total/max supply. Treasury holdings are labeled unavailable because the public market-data feed does not provide them.
- Hourly price changes list each of the last 24 hours with its start price, end price, and percentage move; the current hour updates from the live Binance stream.
- The currency matrix lists BTC, ETH, SOL, and BNB prices in CoinGecko-supported fiat currencies, with search and 60-second updates. Choose a country/region to focus on its currency or select all currencies; countries sharing a currency use the same quote.
- Hourly price changes show start and end prices plus percentage moves for the current hour and the previous 23 hours.
- CoinGecko market summaries refresh every 60 seconds by default; choose 15 or 30 seconds in the chart controls.
- Historical price data and the last market summary are stored in browser `localStorage` for reloads and temporary API outages.
- API/network problems are shown in the dashboard rather than replaced with simulated prices.
The country selector includes representative country/region presets for supported national currencies; it is not a complete list of every country that uses those currencies. XDR is an IMF unit and is available in the all-currencies view only.

CoinGecko's public API may apply rate limits. The Binance trade stream continues updating the live price and chart independently; use the refresh button or wait to reload CoinGecko market details.

## Real Binance Spot orders

The trade panel supports confirmed market and limit BUY/SELL orders for BTC, ETH, SOL, and BNB against USDT. It is disabled until both `BINANCE_API_KEY` and `BINANCE_API_SECRET` are set in the local server process environment; restart the server after configuring them.

Create a Binance API key with Spot trading permission only. Disable withdrawals and enable Binance IP restrictions where possible. Set the key and secret in the local server's environment; never put them in the browser, source files, chat, or version control. The local server signs requests and sends them to Binance's production Spot API. Every order requires a review step and a separate confirmation; no orders are placed automatically. If a request times out, check Binance order history before retrying because the execution status may be unknown.
The dashboard has no user authentication or authorization. Keep the server bound to localhost and never expose it publicly with trading credentials configured.

Trading uses real funds. Verify the pair, side, quantity, order type, and limit price before confirming.

On Windows, start the server from PowerShell after entering the credentials in the secure prompt:

```powershell
$binanceCredential = Get-Credential -Message "Binance Spot API key and secret"
$env:BINANCE_API_KEY = $binanceCredential.UserName
$env:BINANCE_API_SECRET = $binanceCredential.GetNetworkCredential().Password
node server.mjs
```

Enter the API key as the username and the secret as the password. These environment variables apply only to that PowerShell process and its server child process.
