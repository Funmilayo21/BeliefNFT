// Vercel serverless: per-campaign link preview (Open Graph) for /c/<slug>.
// Crawlers (WhatsApp, X, Discord) read the meta tags below; browsers are
// redirected straight to the app page (/#c/<slug>).
const ENDPOINT = "https://script.google.com/macros/s/AKfycbx_aFLZsEaTM3efXb5Vd70zZRT-u5FLWg18vEeZ3mCaDhl7qZryizuerJMlqAvKgcX5/exec";
const SITE = "https://beliefnft.site";

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const BOT_UA = /whatsapp|discordbot|twitterbot|telegrambot|slackbot|facebookexternalhit|facebot|linkedinbot|embedly|pinterest|redditbot|skypeuripreview|vkshare|w3c_validator|googlebot|bingbot|applebot|curl|wget|python-requests|axios|node-fetch/i;
const isBot = (req) => BOT_UA.test(String((req.headers && (req.headers["user-agent"] || req.headers["User-Agent"])) || ""));

// Serve the app shell at the clean URL (/c/<slug>) for real browsers.
let _indexHtml = null;
async function serveApp(res) {
  if (_indexHtml === null) {
    try {
      const fs = require("fs");
      const path = require("path");
      _indexHtml = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8");
    } catch (e) {
      try {
        const r = await fetch(SITE + "/index.html");
        _indexHtml = r.ok ? await r.text() : "";
      } catch (e2) { _indexHtml = ""; }
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  if (_indexHtml) { res.status(200).send(_indexHtml); return; }
  res.writeHead(302, { Location: "/" });
  res.end();
}

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || "").trim();
  let camp = null;
  try {
    const r = await fetch(ENDPOINT + "?action=listPublicCampaigns&format=json");
    const j = await r.json();
    const list = (j && j.campaigns) || [];
    camp = list.find((c) => String(c.slug || "") === slug || String(c.id || "") === slug) || null;
  } catch (e) { camp = null; }

  if (!isBot(req)) {
    await serveApp(res);
    return;
  }

  if (!camp) {
    res.writeHead(302, { Location: "/campaigns" });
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
  const target = "/c/" + encodeURIComponent(camp.slug || slug);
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
<meta http-equiv="refresh" content="0;url=${esc(target)}">
<script>location.replace(${JSON.stringify(target)});</script>
</head><body style="margin:0;background:#F6F1E6;color:#121A17;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif">
<div style="max-width:420px;margin:80px auto;padding:0 20px;text-align:center">
<div style="font-family:Georgia,serif;font-size:26px;font-weight:700">${esc(name)}</div>
<p style="opacity:.7;font-size:14px;margin:10px 0 18px">Opening the campaign…</p>
<a href="${esc(target)}" style="display:inline-block;padding:12px 22px;border-radius:100px;background:#121A17;color:#F6F1E6;text-decoration:none;font-weight:600;font-size:14px">Open campaign →</a>
</div></body></html>`);
};
