const test = require("node:test");
const assert = require("node:assert/strict");
const { verifyOnChain, RECIPIENT } = require("../api/unlock.js");

const VALID_HASH = "0x" + "a".repeat(64);
const USDC_BASE = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

function mockRpc(receipt, tx) {
  return async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const result = body.method === "eth_getTransactionReceipt" ? receipt : tx;
    return { ok: true, json: async () => ({ jsonrpc: "2.0", id: 1, result }) };
  };
}

test("rejects malformed txHash and unsupported chain", async () => {
  const badChain = await verifyOnChain({ chainKey: "solana", txHash: VALID_HASH, productId: "reality-standard" });
  assert.equal(badChain.ok, false);
  assert.equal(badChain.status, 400);

  const badHash = await verifyOnChain({ chainKey: "base", txHash: "0x123", productId: "reality-standard" });
  assert.equal(badHash.ok, false);
  assert.equal(badHash.status, 400);
});

test("rejects failed on-chain transactions", async () => {
  const res = await verifyOnChain({
    chainKey: "base",
    txHash: VALID_HASH,
    productId: "reality-standard",
    fetchImpl: mockRpc({ status: "0x0", logs: [] }, { to: RECIPIENT, value: "0x0" }),
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 400);
});

test("verifies valid Base USDC Transfer to official recipient", async () => {
  const paddedTo = "0x" + "0".repeat(24) + RECIPIENT.slice(2);
  const amountHex = "0x" + (49n * 1000000n).toString(16); // 49 USDC
  const res = await verifyOnChain({
    chainKey: "base",
    txHash: VALID_HASH,
    productId: "reality-master",
    fetchImpl: mockRpc(
      {
        status: "0x1",
        logs: [{ address: USDC_BASE, topics: [TRANSFER_TOPIC, "0x0", paddedTo], data: amountHex }],
      },
      { to: USDC_BASE, value: "0x0" },
    ),
  });
  assert.equal(res.ok, true);
  assert.equal(res.verified, true);
  assert.equal(res.asset, "USDC");
  assert.equal(res.amount, 49);
});

test("rejects underpaid USDC transfer", async () => {
  const paddedTo = "0x" + "0".repeat(24) + RECIPIENT.slice(2);
  const amountHex = "0x" + (5n * 1000000n).toString(16); // 5 USDC < 29 USDC
  const res = await verifyOnChain({
    chainKey: "base",
    txHash: VALID_HASH,
    productId: "reality-standard",
    fetchImpl: mockRpc(
      {
        status: "0x1",
        logs: [{ address: USDC_BASE, topics: [TRANSFER_TOPIC, "0x0", paddedTo], data: amountHex }],
      },
      { to: USDC_BASE, value: "0x0" },
    ),
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 402);
});
