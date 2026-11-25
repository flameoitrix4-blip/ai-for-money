#!/usr/bin/env node
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { fetchBounties } = require("../api/radar.js");

(async () => {
  const items = await fetchBounties();
  console.log(`# AI for Money · Live Paid Bounty Radar (${new Date().toISOString()})\n`);
  if (!items.length) {
    console.log("No open bounty issues fetched (check network or GitHub rate limit).");
    process.exit(0);
  }
  for (const [i, item] of items.entries()) {
    console.log(`${i + 1}. [${item.repo}] ${item.title}`);
    console.log(`   Labels: ${item.labels.join(", ") || "none"} | Comments: ${item.comments}`);
    console.log(`   URL: ${item.url}\n`);
  }
})();
