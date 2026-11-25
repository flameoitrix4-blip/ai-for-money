const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchBounties } = require("../api/radar.js");

test("fetchBounties deduplicates and sorts GitHub issues", async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({
      items: [
        {
          id: 1,
          title: "Build webhook integration ($200 bounty)",
          html_url: "https://github.com/acme/repo/issues/1",
          repository_url: "https://api.github.com/repos/acme/repo",
          labels: [{ name: "bounty" }],
          comments: 2,
          updated_at: "2026-11-25T10:00:00Z",
        },
        {
          id: 2,
          title: "Fix CLI auth flow ($150)",
          html_url: "https://github.com/acme/cli/issues/5",
          repository_url: "https://api.github.com/repos/acme/cli",
          labels: [{ name: "paid" }],
          comments: 1,
          updated_at: "2026-11-25T12:00:00Z",
        },
      ],
    }),
  });

  const items = await fetchBounties(fakeFetch);
  assert.equal(items.length, 2);
  assert.equal(items[0].repo, "acme/cli");
  assert.equal(items[1].repo, "acme/repo");
});
