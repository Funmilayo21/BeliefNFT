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
    res.writeHead(302, { Location: "/icon-512.png" });
    res.end();
    return;
  }
  if (/^https?:\/\//i.test(logo)) {
    res.writeHead(302, { Location: logo });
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
