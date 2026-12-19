/**
 * POST /api/verify-turnstile
 * Body: { "token": "<turnstile response token>" }
 *
 * Verifies the Cloudflare Turnstile token server-side using
 * process.env.TURNSTILE_SECRET_KEY and returns { ok: true } only when
 * Cloudflare reports success === true. No external dependencies.
 */

const https = require("https");

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function sendJson(res, statusCode, payload, extraHeaders) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (extraHeaders) {
    Object.keys(extraHeaders).forEach((key) => res.setHeader(key, extraHeaders[key]));
  }
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
        resolve(req.body);
        return;
      }
      const text = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body);
      try {
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(new Error("Invalid JSON body"));
      }
      return;
    }

    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100 * 1024) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", (err) => reject(err));
  });
}

function siteverify(params) {
  return new Promise((resolve, reject) => {
    const form = new URLSearchParams(params).toString();
    const url = new URL(SITEVERIFY_URL);
    const request = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(form),
          Accept: "application/json",
        },
        timeout: 10000,
      },
      (response) => {
        let data = "";
        response.on("data", (chunk) => {
          data += chunk;
        });
        response.on("end", () => {
          try {
            resolve(JSON.parse(data || "{}"));
          } catch (err) {
            reject(new Error("Invalid response from Turnstile"));
          }
        });
      }
    );
    request.on("timeout", () => {
      request.destroy(new Error("Turnstile verification timed out"));
    });
    request.on("error", (err) => reject(err));
    request.write(form);
    request.end();
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, error: "Method not allowed" }, { Allow: "POST" });
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: "Invalid request body" });
    return;
  }

  const token = body && typeof body.token === "string" ? body.token.trim() : "";
  if (!token) {
    sendJson(res, 400, { ok: false, error: "Missing token" });
    return;
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    sendJson(res, 500, { ok: false, error: "Server not configured: TURNSTILE_SECRET_KEY is missing" });
    return;
  }

  const forwarded = req.headers && (req.headers["x-forwarded-for"] || req.headers["X-Forwarded-For"]);
  const remoteip = typeof forwarded === "string" && forwarded.length
    ? forwarded.split(",")[0].trim()
    : undefined;

  // Turnstile siteverify expects the token in the "response" field.
  const params = { secret, response: token };
  if (remoteip) params.remoteip = remoteip;

  try {
    const result = await siteverify(params);
    if (result && result.success === true) {
      sendJson(res, 200, { ok: true });
    } else {
      const codes = result && Array.isArray(result["error-codes"]) ? result["error-codes"].join(", ") : "";
      sendJson(res, 403, {
        ok: false,
        error: codes ? "Verification failed: " + codes : "Verification failed",
      });
    }
  } catch (err) {
    sendJson(res, 502, { ok: false, error: "Verification service unavailable" });
  }
};
