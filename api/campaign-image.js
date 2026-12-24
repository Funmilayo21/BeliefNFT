// Vercel serverless: serves a campaign's logo as a real image URL so link
// previews (WhatsApp / X / Discord) can show it as og:image.
const ENDPOINT = "https://script.google.com/macros/s/AKfycbx_aFLZsEaTM3efXb5Vd70zZRT-u5FLWg18vEeZ3mCaDhl7qZryizuerJMlqAvKgcX5/exec";

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || "").trim();
  let camp = null;
  try {
    const r = await fetch(ENDPOINT + "?action=listPublicCampaigns&format=json");
    const j = await r.json();
    const list = (j && j.campaigns) || [];
    camp = list.find((c) => String(c.slug || "") === slug || String(c.id || "") === slug) || null;
  } catch (e) { camp = null; }

  const logo = String((camp && camp.logo) || "").trim();
  if (!logo) {
    res.writeHead(302, { Location: "/icon-512.png", "Cache-Control": "public, max-age=60" });
    res.end();
    return;
  }
  if (/^https?:\/\//i.test(logo)) {
    // Proxy the remote logo so previews get a stable image on our own domain
    // (Discord CDN links can expire / be blocked by crawlers).
    try {
      const r = await fetch(logo, { headers: { "User-Agent": "Mozilla/5.0 (compatible; BeliefPreview/1.0)" } });
      if (r.ok) {
        const ct = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
        if (/^image\//i.test(ct)) {
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length && buf.length < 4 * 1024 * 1024) {
            res.setHeader("Content-Type", ct);
            res.setHeader("Cache-Control", "public, max-age=300, s-maxage=600");
            res.status(200).send(buf);
            return;
          }
        }
      }
    } catch (e) {}
    res.writeHead(302, { Location: logo, "Cache-Control": "public, max-age=60" });
    res.end();
    return;
  }
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i.exec(logo);
  if (!m) {
    res.writeHead(302, { Location: "/icon-512.png" });
    res.end();
    return;
  }
  const type = m[1].toLowerCase() === "jpg" ? "jpeg" : m[1].toLowerCase();
  const buf = Buffer.from(m[2], "base64");
  res.setHeader("Content-Type", "image/" + type);
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=600");
  res.status(200).send(buf);
};
