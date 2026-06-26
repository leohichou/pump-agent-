import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "127.0.0.1";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".css": "text/css; charset=utf-8"
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/pump/latest") {
      await handlePumpLatest(url, res);
      return;
    }
    if (url.pathname === "/api/dex/search") {
      await handleDexSearch(url, res);
      return;
    }
    await serveStatic(url.pathname, res);
  } catch (error) {
    sendJson(res, 500, { error: error.message });
  }
});

server.listen(port, host, () => {
  console.log(`Pump Agent running at http://${host}:${port}/`);
});

async function handlePumpLatest(url, res) {
  const limit = clamp(Number(url.searchParams.get("limit") || 50), 1, 100);
  const sort = url.searchParams.get("sort") || "created_timestamp";
  const order = url.searchParams.get("order") || "DESC";
  const endpoint = new URL("https://frontend-api-v3.pump.fun/coins");
  endpoint.searchParams.set("offset", "0");
  endpoint.searchParams.set("limit", String(limit));
  endpoint.searchParams.set("sort", sort);
  endpoint.searchParams.set("order", order);
  endpoint.searchParams.set("includeNsfw", "false");

  const response = await fetch(endpoint, {
    headers: {
      "accept": "application/json",
      "user-agent": "PumpAgent/0.1 read-only market scanner"
    }
  });
  if (!response.ok) {
    throw new Error(`Pump.fun feed returned ${response.status}`);
  }
  const raw = await response.json();
  const tokens = raw.map(normalizePumpToken);
  sendJson(res, 200, {
    source: "pump.fun",
    endpoint: endpoint.toString(),
    fetchedAt: new Date().toISOString(),
    tokens
  });
}

async function handleDexSearch(url, res) {
  const query = url.searchParams.get("q") || "pump.fun";
  const endpoint = new URL("https://api.dexscreener.com/latest/dex/search");
  endpoint.searchParams.set("q", query);
  const response = await fetch(endpoint, {
    headers: {
      "accept": "application/json",
      "user-agent": "PumpAgent/0.1 read-only market scanner"
    }
  });
  if (!response.ok) {
    throw new Error(`DexScreener returned ${response.status}`);
  }
  const data = await response.json();
  sendJson(res, 200, data);
}

async function serveStatic(pathname, res) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = normalize(join(root, safePath));
  if (!filePath.startsWith(root)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }
  try {
    const body = await readFile(filePath);
    res.writeHead(200, {
      "content-type": contentTypes[extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: "Not found" });
  }
}

function normalizePumpToken(token) {
  const createdAt = Number(token.created_timestamp || 0);
  const lastTradeAt = Number(token.last_trade_timestamp || createdAt);
  const virtualSol = Number(token.virtual_sol_reserves || token.virtual_quote_reserves || 0) / 1e9;
  const realSol = Number(token.real_sol_reserves || token.real_quote_reserves || 0) / 1e9;
  const virtualTokens = Number(token.virtual_token_reserves || 0) / 1e6;
  const priceSol = virtualTokens > 0 ? virtualSol / virtualTokens : 0.000001;
  const marketCapSol = Number(token.market_cap_quote || token.market_cap || 0);
  const athMarketCapSol = Number(token.ath_market_cap || marketCapSol);
  const priceChangeProxy = athMarketCapSol > 0
    ? ((marketCapSol - athMarketCapSol) / athMarketCapSol) * 100
    : 0;

  return {
    name: token.name || "Unknown",
    symbol: token.symbol || "UNK",
    mint: token.mint,
    creator: token.creator || "",
    source: "pump.fun",
    url: token.mint ? `https://pump.fun/coin/${token.mint}` : "",
    ageMinutes: createdAt ? Math.max(0, (Date.now() - createdAt) / 60000) : 0,
    liquiditySol: realSol || virtualSol,
    volume5mSol: 0,
    volume1hSol: 0,
    priceChange5mPct: priceChangeProxy,
    priceChange1hPct: priceChangeProxy,
    topHolderPct: null,
    devHoldingPct: null,
    uniqueHolders: null,
    buySellRatio: 1,
    mintAuthority: false,
    freezeAuthority: false,
    website: Boolean(token.website),
    socialScore: socialScore(token),
    priceSol,
    marketCapSol,
    usdMarketCap: Number(token.usd_market_cap || 0),
    complete: Boolean(token.complete),
    isBanned: Boolean(token.is_banned),
    nsfw: Boolean(token.nsfw),
    lastTradeAgeSeconds: lastTradeAt ? Math.max(0, (Date.now() - lastTradeAt) / 1000) : null,
    replyCount: Number(token.reply_count || 0),
    confidence: "medium",
    missingRiskData: ["holder concentration", "dev holding", "short-window volume"]
  };
}

function socialScore(token) {
  let score = 0;
  if (token.website) score += 30;
  if (token.twitter) score += 25;
  if (token.telegram) score += 20;
  if (token.reply_count) score += Math.min(25, Number(token.reply_count) * 2);
  return score;
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(payload, null, 2));
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
