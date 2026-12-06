async function fetchBounties(fetchImpl = fetch) {
  const queries = [
    'label:bounty is:open is:issue',
    'label:"💎 Bounty" is:open is:issue',
    'label:paid is:open is:issue',
  ];

  const seen = new Set();
  const items = [];

  for (const q of queries) {
    const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=8`;
    try {
      const res = await fetchImpl(url, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "ai-for-money-radar/1.0",
        },
      });
      if (!res.ok) continue;
      const data = await res.json();
      for (const issue of data.items || []) {
        if (seen.has(issue.html_url)) continue;
        seen.add(issue.html_url);
        const repoMatch = String(issue.repository_url || "").match(/repos\/([^\/]+\/[^\/]+)$/);
        items.push({
          id: issue.id,
          title: issue.title,
          url: issue.html_url,
          repo: repoMatch ? repoMatch[1] : "",
          labels: (issue.labels || []).map((l) => l.name || String(l)).slice(0, 4),
          comments: issue.comments || 0,
          updatedAt: issue.updated_at,
        });
      }
    } catch {
      // ignore network errors per query
    }
  }

  items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return items.slice(0, 12);
}

async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const bounties = await fetchBounties();
    return res.status(200).json({
      updatedAt: new Date().toISOString(),
      count: bounties.length,
      items: bounties,
    });
  } catch (err) {
    return res.status(502).json({ error: err?.message || "Radar fetch failed", items: [] });
  }
}

module.exports = handler;
module.exports.fetchBounties = fetchBounties;
