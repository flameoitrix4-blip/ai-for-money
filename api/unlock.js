const RECIPIENT = "0x240c74a953fc04fe8cd713c68b53e94d9b449f8c";
const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const CHAINS = {
  base: {
    name: "Base",
    rpc: "https://mainnet.base.org",
    tokens: {
      "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": { symbol: "USDC", decimals: 6 },
    },
  },
  arbitrum: {
    name: "Arbitrum One",
    rpc: "https://arb1.arbitrum.io/rpc",
    tokens: {
      "0xaf88d065e77c8cc2239327c5edb3a432268e5831": { symbol: "USDC", decimals: 6 },
      "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": { symbol: "USDT", decimals: 6 },
    },
  },
  polygon: {
    name: "Polygon PoS",
    rpc: "https://polygon-rpc.com",
    tokens: {
      "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359": { symbol: "USDC", decimals: 6 },
      "0xc2132d05d31c914a87c6611c10748aeb04b58e8f": { symbol: "USDT", decimals: 6 },
    },
  },
  optimism: {
    name: "Optimism",
    rpc: "https://mainnet.optimism.io",
    tokens: {
      "0x0b2c639c533813f4aa9d7837caf62653d097ff85": { symbol: "USDC", decimals: 6 },
      "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58": { symbol: "USDT", decimals: 6 },
    },
  },
  ethereum: {
    name: "Ethereum",
    rpc: "https://cloudflare-eth.com",
    tokens: {
      "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { symbol: "USDC", decimals: 6 },
      "0xdac17f958d2ee523a2206206994597c13d831ec7": { symbol: "USDT", decimals: 6 },
    },
  },
};

const PRODUCTS = {
  "reality-standard": {
    title: "《现实主权》标准阅读版 (Standard)",
    minUsd: 29,
    minEthWei: 10000000000000000n, // 0.01 ETH floor
    deliveryUrl: "https://psyverse.fun/pay",
    note: "已核验链上付款。请保存本页凭证并前往数字自贩机或联系 gewenbo888@gmail.com 领取完整 PDF + Web-Book。",
  },
  "reality-master": {
    title: "《现实主权》极客终身合辑版 (Master)",
    minUsd: 49,
    minEthWei: 15000000000000000n, // 0.015 ETH floor
    deliveryUrl: "https://psyverse.fun/pay",
    note: "已核验链上付款。包含 PDF + Web-Book + Obsidian 双链库，附带终身更新权限。",
  },
  "advisory-1v1": {
    title: "1v1 硅基智能体架构与变现诊断",
    minUsd: 499,
    minEthWei: 150000000000000000n, // 0.15 ETH floor
    deliveryUrl: "mailto:gewenbo888@gmail.com?subject=Verified%201v1%20Advisory%20Booking",
    note: "已核验链上付款。请发送交易哈希至 gewenbo888@gmail.com 预约 2 小时 1v1 深度诊断时间。",
  },
};

async function rpcCall(rpcUrl, method, params, fetchImpl = fetch) {
  const res = await fetchImpl(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "RPC error");
  return data.result;
}

function parseTopicAddress(topic) {
  if (typeof topic !== "string" || topic.length < 42) return "";
  return ("0x" + topic.slice(-40)).toLowerCase();
}

async function verifyOnChain({ chainKey, txHash, productId, fetchImpl = fetch }) {
  const chain = CHAINS[chainKey];
  if (!chain) return { ok: false, status: 400, error: "Unsupported chain" };
  const product = PRODUCTS[productId];
  if (!product) return { ok: false, status: 400, error: "Unknown product" };
  if (!/^0x[0-9a-fA-F]{64}$/.test(String(txHash || "").trim())) {
    return { ok: false, status: 400, error: "Invalid transaction hash format" };
  }

  const hash = txHash.trim();
  const [receipt, tx] = await Promise.all([
    rpcCall(chain.rpc, "eth_getTransactionReceipt", [hash], fetchImpl),
    rpcCall(chain.rpc, "eth_getTransactionByHash", [hash], fetchImpl),
  ]);

  if (!receipt || !tx) {
    return { ok: false, status: 404, error: "Transaction not found or still pending" };
  }
  if (receipt.status !== "0x1") {
    return { ok: false, status: 400, error: "Transaction failed on-chain" };
  }

  // 1. Check native ETH transfer to recipient
  if (tx.to && tx.to.toLowerCase() === RECIPIENT) {
    const valWei = BigInt(tx.value || "0x0");
    if (valWei >= product.minEthWei) {
      return {
        ok: true,
        status: 200,
        verified: true,
        chain: chain.name,
        asset: "ETH",
        txHash: hash,
        product: product.title,
        deliveryUrl: product.deliveryUrl,
        note: product.note,
      };
    }
  }

  // 2. Check ERC-20 USDC/USDT Transfer logs to recipient
  for (const log of receipt.logs || []) {
    const tokenAddr = (log.address || "").toLowerCase();
    const token = chain.tokens[tokenAddr];
    if (!token) continue;
    const topics = log.topics || [];
    if (topics[0]?.toLowerCase() !== TRANSFER_TOPIC) continue;
    if (parseTopicAddress(topics[2]) !== RECIPIENT) continue;
    const rawAmount = BigInt(log.data || "0x0");
    const minUnits = BigInt(product.minUsd) * 10n ** BigInt(token.decimals);
    if (rawAmount >= minUnits) {
      const humanAmount = Number(rawAmount) / 10 ** token.decimals;
      return {
        ok: true,
        status: 200,
        verified: true,
        chain: chain.name,
        asset: token.symbol,
        amount: humanAmount,
        txHash: hash,
        product: product.title,
        deliveryUrl: product.deliveryUrl,
        note: product.note,
      };
    }
  }

  return {
    ok: false,
    status: 402,
    error: `Payment to ${RECIPIENT} did not meet minimum requirement ($${product.minUsd} USDC/USDT or ${Number(product.minEthWei) / 1e18} ETH) on ${chain.name}`,
  };
}

async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const result = await verifyOnChain({
      chainKey: body.chain,
      txHash: body.txHash,
      productId: body.productId,
    });
    return res.status(result.status).json(result);
  } catch (err) {
    return res.status(502).json({ ok: false, error: err?.message || "Verification failed" });
  }
}

module.exports = handler;
module.exports.verifyOnChain = verifyOnChain;
module.exports.CHAINS = CHAINS;
module.exports.PRODUCTS = PRODUCTS;
module.exports.RECIPIENT = RECIPIENT;
