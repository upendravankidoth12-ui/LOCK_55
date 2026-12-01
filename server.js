const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const BLYNK_TOKEN = process.env.BLYNK_AUTH_TOKEN;
const BLYNK_BASE = (process.env.BLYNK_BASE_URL || "https://blynk.cloud").replace(/\/$/, "");
const LOCK_PIN = process.env.BLYNK_LOCK_PIN || "V0";
const RFID_PIN = process.env.BLYNK_RFID_PIN || "V1";
const DEVICE_PIN = process.env.BLYNK_DEVICE_PIN || "";

if (!JWT_SECRET) console.warn("WARNING: Set JWT_SECRET in your hosting environment.");
if (!BLYNK_TOKEN) console.warn("WARNING: Set BLYNK_AUTH_TOKEN to connect to Blynk.");

function loadUsers() {
  // USERS_JSON example: [{"username":"admin","password":"change-this","role":"admin"}]
  let users;
  try { users = JSON.parse(process.env.USERS_JSON || "[]"); } catch { users = []; }
  return users.map(u => ({
    username: String(u.username || ""),
    passwordHash: u.passwordHash || bcrypt.hashSync(String(u.password || ""), 10),
    role: u.role === "admin" ? "admin" : "member"
  })).filter(u => u.username && u.passwordHash);
}
const users = loadUsers();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
function auth(req, res, next) {
  try {
    if (!JWT_SECRET) return res.status(500).json({ error: "Server login is not configured." });
    const token = req.cookies.nexlock_session;
    const payload = jwt.verify(token || "", JWT_SECRET);
    req.user = { username: payload.username, role: payload.role };
    next();
  } catch { return res.status(401).json({ error: "Please log in again." }); }
}
function adminOnly(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admin access required." });
  next();
}
async function blynk(pathAndQuery) {
  if (!BLYNK_TOKEN) throw new Error("Blynk is not configured on the server.");
  const url = `${BLYNK_BASE}/external/api/${pathAndQuery}${pathAndQuery.includes("?") ? "&" : "?"}token=${encodeURIComponent(BLYNK_TOKEN)}`;
  const response = await fetch(url);
  const body = await response.text();
  if (!response.ok) throw new Error(`Blynk returned HTTP ${response.status}`);
  return body;
}

app.post("/api/login", loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find(u => u.username.toLowerCase() === String(username || "").toLowerCase());
  if (!user || !bcrypt.compareSync(String(password || ""), user.passwordHash)) {
    return res.status(401).json({ error: "Invalid username or password." });
  }
  if (!JWT_SECRET) return res.status(500).json({ error: "Set JWT_SECRET before login." });
  const token = jwt.sign({ username: user.username, role: user.role }, JWT_SECRET, { expiresIn: "12h" });
  res.cookie("nexlock_session", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", maxAge: 12 * 60 * 60 * 1000 });
  res.json({ username: user.username, role: user.role });
});
app.post("/api/logout", (req, res) => {
  res.clearCookie("nexlock_session", { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" });
  res.json({ ok: true });
});
app.get("/api/me", auth, (req, res) => res.json(req.user));

app.get("/api/status", auth, async (req, res) => {
  try {
    const [lock, rfid] = await Promise.all([
      blynk(`get?${encodeURIComponent(LOCK_PIN)}`),
      blynk(`get?${encodeURIComponent(RFID_PIN)}`)
    ]);
    let device = null;
    if (DEVICE_PIN) device = await blynk(`get?${encodeURIComponent(DEVICE_PIN)}`);
    res.json({ lock: String(lock).trim(), rfid: String(rfid).trim(), device: device && String(device).trim(), connected: true });
  } catch (e) {
    res.status(502).json({ error: e.message, connected: false });
  }
});
app.post("/api/lock", auth, async (req, res) => {
  const state = req.body && req.body.locked;
  if (typeof state !== "boolean") return res.status(400).json({ error: "locked must be true or false." });
  try {
    await blynk(`update?${encodeURIComponent(LOCK_PIN)}=${state ? "0" : "1"}`);
    res.json({ ok: true, locked: state });
  } catch (e) { res.status(502).json({ error: e.message }); }
});
app.get("/api/admin/users", auth, adminOnly, (req, res) => {
  res.json(users.map(u => ({ username: u.username, role: u.role })));
});
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`NEXLOCK running on port ${PORT}`));
