/* =====================================================================
   server.js – the backend. Run with:  node server.js
   Needs only Node.js 18+. No installs (no npm packages).
   - Serves your web files
   - /api/signup, /api/login  -> accounts (passwords hashed with scrypt)
   - /api/data                -> loads/saves each user's progress
   Data is stored in users.json next to this file.
   ===================================================================== */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, "users.json");
const SECRET_FILE = path.join(__dirname, "secret.key");
const TOKEN_DAYS = 30;
const NAME_RULE = /^[A-Za-z0-9][A-Za-z0-9_]{2,19}$/;   // keep same as Auth.js

/* ---- Secret key for signing login tokens (made once, then reused) ---- */
let secret;
try { secret = fs.readFileSync(SECRET_FILE, "utf8"); }
catch (e) {
  secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
}

/* ---- Tiny database: one JSON file ---- */
let db = { users: {} };
try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) {}
function saveDb() {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);              // safe write: never leaves half a file
}
const getUser = (id) => (Object.hasOwn(db.users, id) ? db.users[id] : null);

/* ---- Passwords ---- */
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString("hex");
function checkPw(pw, user) {
  const a = Buffer.from(hashPw(pw, user.salt), "hex");
  const b = Buffer.from(user.hash, "hex");
  return crypto.timingSafeEqual(a, b);
}

/* ---- Login tokens (signed, expire after 30 days) ---- */
const sign = (p) => crypto.createHmac("sha256", secret).update(p).digest("base64url");
function makeToken(id) {
  const p = Buffer.from(JSON.stringify({ u: id, exp: Date.now() + TOKEN_DAYS * 864e5 })).toString("base64url");
  return p + "." + sign(p);
}
function userFromRequest(req) {
  const h = req.headers.authorization || "";
  const [p, s] = (h.startsWith("Bearer ") ? h.slice(7) : "").split(".");
  if (!p || !s) return null;
  const good = sign(p);
  if (s.length !== good.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good))) return null;
  try {
    const x = JSON.parse(Buffer.from(p, "base64url"));
    return x.exp > Date.now() && getUser(x.u) ? x.u : null;
  } catch (e) { return null; }
}

/* ---- Slow down password guessing: 8 wrong tries = 10 minute wait ---- */
const fails = new Map();
const limited = (k) => { const f = fails.get(k); return f && f.n >= 8 && Date.now() - f.t < 6e5; };
function recordFail(k) {
  const f = fails.get(k) || { n: 0, t: 0 };
  f.n = Date.now() - f.t > 6e5 ? 1 : f.n + 1;
  f.t = Date.now();
  fails.set(k, f);
}

/* ---- Check progress data sent by the browser before saving it ---- */
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function cleanData(d) {
  if (!d || typeof d !== "object") return null;
  const out = { goal: 10000, days: {}, unlocked: {}, lastRank: 0 };
  const g = Math.round(Number(d.goal));
  if (g >= 100 && g <= 1e6) out.goal = g;
  for (const [k, v] of Object.entries(d.days || {}))
    if (DATE.test(k) && Number.isFinite(v) && v >= 0 && v <= 1e6) out.days[k] = Math.round(v);
  for (const [k, v] of Object.entries(d.unlocked || {}))
    if (/^[\w-]{1,50}$/.test(k) && DATE.test(String(v))) out.unlocked[k] = String(v);
  const r = Math.round(Number(d.lastRank));
  if (r >= 0 && r <= 50) out.lastRank = r;
  return out;
}

/* ---- Helpers ---- */
function readJson(req) {
  return new Promise((resolve, reject) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 1e6) { req.destroy(); reject(new Error("too big")); } });
    req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch (e) { reject(e); } });
  });
}
function send(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

/* Only these files can be downloaded. server.js, users.json and
   secret.key are NOT in this list, so they stay private. */
const FILES = {
  "/": "Achieve.html", "/Achieve.html": "Achieve.html", "/Achieve.css": "Achieve.css",
  "/Achieve.js": "Achieve.js", "/StepCounter.js": "StepCounter.js", "/Auth.js": "Auth.js",
};
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                ".js": "text/javascript; charset=utf-8" };

http.createServer(async (req, res) => {
  const url = req.url.split("?")[0];
  try {
    if (req.method === "GET" && Object.hasOwn(FILES, url)) {
      const f = FILES[url];
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)], "X-Content-Type-Options": "nosniff" });
      return res.end(fs.readFileSync(path.join(__dirname, f)));
    }

    if (req.method === "POST" && (url === "/api/signup" || url === "/api/login")) {
      const body = await readJson(req);
      const name = String(body.username || "").trim();
      const pw = String(body.password || "");
      const id = name.toLowerCase();
      const key = req.socket.remoteAddress + ":" + id;
      if (limited(key)) return send(res, 429, { error: "Too many tries. Wait 10 minutes." });

      if (url === "/api/signup") {
        if (!NAME_RULE.test(name)) return send(res, 400, { error: "Name: 3–20 letters, numbers or _ (start with a letter or number)." });
        if (pw.length < 6 || pw.length > 100) return send(res, 400, { error: "Password must be 6–100 characters." });
        if (getUser(id)) return send(res, 409, { error: "That wizard name is taken." });
        const salt = crypto.randomBytes(16).toString("hex");
        db.users[id] = { display: name, salt: salt, hash: hashPw(pw, salt), data: {} };
        saveDb();
        return send(res, 200, { token: makeToken(id), username: name });
      }

      const user = getUser(id);
      if (!user || !checkPw(pw, user)) { recordFail(key); return send(res, 401, { error: "Wrong name or password." }); }
      fails.delete(key);
      return send(res, 200, { token: makeToken(id), username: user.display });
    }

    if (url === "/api/data" && (req.method === "GET" || req.method === "PUT")) {
      const id = userFromRequest(req);
      if (!id) return send(res, 401, { error: "Please log in again." });
      const user = getUser(id);
      if (req.method === "GET") return send(res, 200, { username: user.display, data: user.data });
      const clean = cleanData(await readJson(req));
      if (!clean) return send(res, 400, { error: "Bad data." });
      user.data = clean;
      saveDb();
      return send(res, 200, { ok: true });
    }

    send(res, 404, { error: "Not found" });
  } catch (e) {
    send(res, 400, { error: "Bad request." });
  }
}).listen(PORT, () => console.log(`Arcane Ascent running at http://localhost:${PORT}`));
