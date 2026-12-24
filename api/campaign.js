// Vercel serverless: per-campaign link preview (Open Graph) for /c/<slug>.
// Crawlers (WhatsApp, X, Discord) read the meta tags below; browsers are
// redirected straight to the app page (/#c/<slug>).
const ENDPOINT = "https://script.google.com/macros/s/AKfycbx_aFLZsEaTM3efXb5Vd70zZRT-u5FLWg18vEeZ3mCaDhl7qZryizuerJMlqAvKgcX5/exec";
const SITE = "https://beliefnft.site";

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || "").trim();
  let camp = null;
  try {
    const r = await fetch(ENDPOINT + "?action=listPublicCampaigns&format=json");
    const j = await r.json();
    const list = (j && j.campaigns) || [];
    camp = list.find((c) => String(c.slug || "") === slug || String(c.id || "") === slug) || null;
  } catch (e) { camp = null; }

  if (!camp) {
    res.writeHead(302, { Location: "/#campaigns" });
    res.end();
    return;
  }
  const name = camp.name || "BELIEF campaign";
  const descRaw = String(camp.description || "").replace(/\s+/g, " ").trim();
  const desc = (descRaw || ("Join the giveaway campaign " + name + " — enter the raffle on BELIEF.")).slice(0, 180);
  // Campaign logo (uploaded image or URL) served as a real image URL for previews.
  const hasLogo = !!(camp.logo && String(camp.logo).trim());
  const image = hasLogo
    ? (SITE + "/api/campaign-image?slug=" + encodeURIComponent(camp.slug || slug) + "&v=" + encodeURIComponent(String(camp.updatedAt || "").slice(0, 19)))
    : (SITE + "/icon-512.png");
  const url = SITE + "/c/" + encodeURIComponent(camp.slug || slug);
  const target = "/#c/" + encodeURIComponent(camp.slug || slug);
  const title = name + " — BELIEF Giveaway";
  const logoUrl = String(camp.logo || "").trim();
  const isDirectImage = /^https?:\/\//i.test(logoUrl);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
  res.status(200).send(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BELIEF">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="${esc(image)}">
<meta property="og:image:alt" content="${esc(name)}">
<meta name="twitter:image:alt" content="${esc(name)}">
<link rel="canonical" href="${esc(url)}">
<script>location.replace(${JSON.stringify(target)});</script>
</head><body style="font-family:system-ui,sans-serif;padding:24px">
<p>Opening <a href="${esc(target)}">${esc(name)}</a>…</p>
</body></html>`);
};
