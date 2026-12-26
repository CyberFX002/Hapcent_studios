import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? path.join("/tmp", "hapcent-data")
  : path.resolve(__dirname, "data");
const STORE_PATH = path.resolve(DATA_DIR, "store.json");
const UPLOADS_DIR = IS_VERCEL
  ? path.join("/tmp", "hapcent-uploads")
  : path.resolve(__dirname, "assets", "uploads");

const DEFAULT_USERNAME = (process.env.ADMIN_USERNAME || "Hapcentstudios").trim() || "Hapcentstudios";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const ALLOWED_PROJECT_CATEGORIES = new Set(["marketing", "brand", "motion", "photo", "web"]);
const ALLOWED_INSIGHT_CATEGORIES = new Set(["Marketing", "Brand & Design", "Web & Technology", "Business Growth"]);
const ALLOWED_SOCIAL_KEYS = ["instagram", "linkedin", "x", "facebook", "tiktok", "youtube"];

const BLOCKED_PREFIXES = [
  "/_src",
  "/node_modules",
  "/.git",
  "/data",
];

const BLOCKED_FILES = new Set([
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/metadata.json",
  "/vercel.json",
  "/_headers",
  "/README.md",
  "/BRIEF.md",
  "/build.py",
  "/.env",
  "/.env.example",
]);

// Ensure writable directories exist (use /tmp when running on Vercel serverless)
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function defaultStore() {
  return {
    admin: {
      username: DEFAULT_USERNAME,
      salt: "",
      passwordHash: "",
      updatedAt: "",
    },
    projects: [],
    insights: [],
    media: [],
    enquiries: [],
    config: {
      email: "",
      whatsapp: "",
      social: {
        instagram: "",
        linkedin: "",
        x: "",
        facebook: "",
        tiktok: "",
        youtube: "",
      },
      emailjs: {
        serviceId: "",
        templateId: "",
        publicKey: "",
      },
      ga4Id: "",
    },
  };
}

function normalizeStore(raw) {
  const base = defaultStore();
  if (!raw || typeof raw !== "object") return base;
  return {
    admin: {
      username: typeof raw.admin?.username === "string" && raw.admin.username.trim()
        ? raw.admin.username.trim()
        : base.admin.username,
      salt: typeof raw.admin?.salt === "string" ? raw.admin.salt : "",
      passwordHash: typeof raw.admin?.passwordHash === "string" ? raw.admin.passwordHash : "",
      updatedAt: typeof raw.admin?.updatedAt === "string" ? raw.admin.updatedAt : "",
    },
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    insights: Array.isArray(raw.insights) ? raw.insights : [],
    media: Array.isArray(raw.media) ? raw.media : [],
    enquiries: Array.isArray(raw.enquiries) ? raw.enquiries : [],
    config: {
      email: typeof raw.config?.email === "string" ? raw.config.email : "",
      whatsapp: typeof raw.config?.whatsapp === "string" ? raw.config.whatsapp : "",
      social: ALLOWED_SOCIAL_KEYS.reduce((acc, k) => {
        acc[k] = typeof raw.config?.social?.[k] === "string" ? raw.config.social[k] : "";
        return acc;
      }, {}),
      emailjs: {
        serviceId: typeof raw.config?.emailjs?.serviceId === "string" ? raw.config.emailjs.serviceId : "",
        templateId: typeof raw.config?.emailjs?.templateId === "string" ? raw.config.emailjs.templateId : "",
        publicKey: typeof raw.config?.emailjs?.publicKey === "string" ? raw.config.emailjs.publicKey : "",
      },
      ga4Id: typeof raw.config?.ga4Id === "string" ? raw.config.ga4Id : "",
    },
  };
}

function loadStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      return normalizeStore(JSON.parse(fs.readFileSync(STORE_PATH, "utf8")));
    }
  } catch (err) {
    console.error("[Hapcent] Could not read store.json, initializing fresh store:", err.message);
  }
  const fresh = defaultStore();
  saveStore(fresh);
  return fresh;
}

function saveStore(next) {
  const tempPath = path.resolve(DATA_DIR, `.store.${process.pid}.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tempPath, STORE_PATH);
}

let store = loadStore();

// In-memory session store (tokens held only in client JS memory, sent via Authorization: Bearer)
const sessions = new Map();

function createSession(username) {
  pruneSessions();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(token);
  sessions.set(tokenHash, {
    username,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function pruneSessions() {
  const now = Date.now();
  for (const [k, v] of sessions.entries()) {
    if (v.expiresAt <= now) sessions.delete(k);
  }
}

function getBearerToken(req) {
  const header = req.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}

function getActiveSession(req) {
  pruneSessions();
  const token = getBearerToken(req);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const sess = sessions.get(tokenHash);
  if (!sess) return null;
  sess.expiresAt = Date.now() + SESSION_TTL_MS;
  return { tokenHash, ...sess };
}

function requireAdmin(req, res, next) {
  const sess = getActiveSession(req);
  if (!sess) {
    return res.status(401).json({ error: "Authentication required. Please sign in again." });
  }
  req.adminSession = sess;
  next();
}

// Password & constant-time helpers
function sha256Hex(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest("hex");
}

function timingSafeTextEqual(a, b) {
  const da = crypto.createHash("sha256").update(String(a), "utf8").digest();
  const db = crypto.createHash("sha256").update(String(b), "utf8").digest();
  return crypto.timingSafeEqual(da, db);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt, passwordHash: derived.toString("hex") };
}

function verifyScryptPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hasEnvPassword() {
  return typeof process.env.ADMIN_PASSWORD === "string" && process.env.ADMIN_PASSWORD.length > 0;
}

function hasStoredPassword() {
  return Boolean(store.admin.passwordHash && store.admin.salt);
}

function getEffectiveUsername() {
  if (store.admin.updatedAt && store.admin.username) {
    return store.admin.username;
  }
  if (typeof process.env.ADMIN_USERNAME === "string" && process.env.ADMIN_USERNAME.trim()) {
    return process.env.ADMIN_USERNAME.trim();
  }
  return store.admin.username || DEFAULT_USERNAME;
}

function isAdminInitialized() {
  return hasStoredPassword() || hasEnvPassword();
}

function verifyAdminPassword(password) {
  if (hasStoredPassword()) {
    return verifyScryptPassword(password, store.admin.salt, store.admin.passwordHash);
  }
  if (hasEnvPassword()) {
    return timingSafeTextEqual(password, process.env.ADMIN_PASSWORD);
  }
  return false;
}

// Simple in-memory IP rate limiter
const rateBuckets = new Map();
function createRateLimiter({ windowMs, max }) {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const waitSec = Math.ceil((bucket.resetAt - now) / 1000);
      return res.status(429).json({ error: `Too many requests. Please try again in ${waitSec} seconds.` });
    }
    next();
  };
}

const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15 });
const setupLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const enquiryLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 25 });

// Validation & sanitization helpers
function cleanString(value, maxLen = 300) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function isSafeUrl(url, { allowRelative = true, allowMailto = false } = {}) {
  const s = String(url || "").trim();
  if (!s) return true;
  if (allowRelative && /^\/?assets\/[a-zA-Z0-9._/-]+$/.test(s) && !s.includes("..")) return true;
  if (allowMailto && /^mailto:[^\s<>"]+$/i.test(s)) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function normalizeImageUrl(url) {
  const s = cleanString(url, 500);
  if (!s) return "";
  return isSafeUrl(s, { allowRelative: true }) ? s : "";
}

function normalizeLinkUrl(url) {
  const s = cleanString(url, 500);
  if (!s) return "";
  return isSafeUrl(s, { allowRelative: false }) ? s : "";
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function escapeHtmlAttr(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Allowlist sanitizer for article body HTML (strips scripts, events, styles, unsafe URLs)
const ALLOWED_HTML_TAGS = new Set(["p", "h2", "h3", "ul", "ol", "li", "strong", "b", "em", "i", "br", "blockquote", "a"]);
function sanitizeArticleHtml(input) {
  let html = String(input || "").slice(0, 40000);
  // Remove dangerous blocks with content
  html = html.replace(/<\s*(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  // Remove HTML comments
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  // Normalize contenteditable div blocks to clean paragraphs
  html = html.replace(/<\s*div\b[^>]*>/gi, "<p>").replace(/<\s*\/\s*div\s*>/gi, "</p>");
  // Process remaining tags
  html = html.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (match, closing, rawTag, attrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) return "";
    if (closing) return tag === "br" ? "" : `</${tag}>`;
    if (tag === "br") return "<br>";
    if (tag === "a") {
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const rawHref = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "").trim() : "";
      if (!isSafeUrl(rawHref, { allowRelative: false, allowMailto: true })) {
        return "<a>";
      }
      const isExt = /^https?:\/\//i.test(rawHref);
      const rel = isExt ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${escapeHtmlAttr(rawHref)}"${rel}>`;
    }
    return `<${tag}>`;
  });
  return html.trim();
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: ".jpg", mimeType: "image/jpeg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    return { ext: ".png", mimeType: "image/png" };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: ".webp", mimeType: "image/webp" };
  }
  return null;
}

function resolveInside(baseDir, candidateName) {
  const safeBase = path.resolve(baseDir);
  const resolved = path.resolve(safeBase, candidateName);
  if (!resolved.startsWith(safeBase + path.sep)) return null;
  return resolved;
}

// App middleware
app.disable("x-powered-by");
app.set("trust proxy", 1);

// Security headers (X-Frame-Options omitted so the AI Studio preview iframe can render the app)
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// Block access to internal source, data, config, and dot files
app.use((req, res, next) => {
  let reqPath;
  try {
    reqPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).send("Bad Request");
  }
  const normalized = path.posix.normalize(reqPath);
  if (
    reqPath.includes("..") ||
    reqPath.startsWith("/.") ||
    BLOCKED_FILES.has(normalized) ||
    BLOCKED_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(prefix + "/"))
  ) {
    return res.status(404).send("Not Found");
  }
  next();
});

// Parse JSON bodies for standard API routes
const jsonParser = express.json({ limit: "256kb" });

// ---------------- Public Dynamic Data Endpoints ----------------

app.get("/js/config.js", (_req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.send(`window.HAPCENT_CONFIG = ${safeJsonForScript(store.config)};\n`);
});

app.get("/js/projects.js", (_req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const publicProjects = store.projects.map(({ id, title, category, tags, date, year, summary, image, url }) => ({
    id, title, category, tags, date: date || "", year: year || (date ? String(date).slice(0, 4) : ""), summary, image, url,
  }));
  res.send(`window.HAPCENT_PROJECTS = ${safeJsonForScript(publicProjects)};\n`);
});

app.get("/js/insights.js", (_req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const publicInsights = store.insights.map(({ id, slug, title, category, date, excerpt, content, image }) => ({
    id, slug, title, category, date, excerpt, content, image,
  }));
  res.send(`window.HAPCENT_INSIGHTS = ${safeJsonForScript(publicInsights)};\n`);
});

// ---------------- Public Enquiry Submission ----------------

app.post("/api/enquiries", enquiryLimiter, jsonParser, (req, res) => {
  const body = req.body || {};
  // Silent honeypot
  if (typeof body.company_website === "string" && body.company_website.trim() !== "") {
    return res.json({ ok: true, id: "accepted" });
  }

  const formType = body.form_type === "Quick message" ? "Quick message" : "Project enquiry";
  const name = cleanString(body.name, 120);
  const email = cleanString(body.email, 180);
  const message = cleanString(body.message, 4000);

  if (name.length < 2) {
    return res.status(400).json({ error: "Please enter your name." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (message.length < 5) {
    return res.status(400).json({ error: "Please add a short message." });
  }

  const entry = {
    id: crypto.randomUUID(),
    formType,
    name,
    email,
    phone: cleanString(body.phone, 60),
    company: cleanString(body.company, 140),
    country: cleanString(body.country, 100),
    services: cleanString(body.services, 500),
    budget: cleanString(body.budget, 100),
    timeline: cleanString(body.timeline, 100),
    reference: normalizeLinkUrl(body.reference),
    requirements: cleanString(body.requirements, 2000),
    message,
    status: "new",
    createdAt: new Date().toISOString(),
  };

  store.enquiries.unshift(entry);
  if (store.enquiries.length > 500) {
    store.enquiries = store.enquiries.slice(0, 500);
  }
  saveStore(store);

  res.status(201).json({ ok: true, id: entry.id });
});

// ---------------- Admin Auth Endpoints ----------------

app.get("/api/admin/auth-status", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    initialized: isAdminInitialized(),
    envManaged: hasEnvPassword(),
    defaultUsername: getEffectiveUsername(),
  });
});

// One-time first-run setup when no password hash or env var exists yet
app.post("/api/admin/setup", setupLimiter, jsonParser, (req, res) => {
  if (isAdminInitialized()) {
    return res.status(409).json({ error: "Admin account is already configured. Please sign in." });
  }

  const username = cleanString(req.body?.username || DEFAULT_USERNAME, 60);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const confirmPassword = typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";

  if (username.length < 3) {
    return res.status(400).json({ error: "Username must be at least 3 characters." });
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return res.status(400).json({ error: "Username can only contain letters, numbers, dots, underscores, and hyphens." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }
  if (password.length > 128) {
    return res.status(400).json({ error: "Password must be 128 characters or fewer." });
  }
  if (confirmPassword && password !== confirmPassword) {
    return res.status(400).json({ error: "Passwords do not match." });
  }

  const { salt, passwordHash } = hashPassword(password);
  store.admin = {
    username,
    salt,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);

  const token = createSession(username);
  res.status(201).json({
    token,
    username,
    envManaged: false,
  });
});

app.post("/api/admin/login", loginLimiter, jsonParser, (req, res) => {
  if (!isAdminInitialized()) {
    return res.status(409).json({ error: "Admin setup has not been completed yet.", needsSetup: true });
  }

  const username = cleanString(req.body?.username, 80);
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!username || !password) {
    return res.status(400).json({ error: "Please enter both your username and password." });
  }

  const expectedUsername = getEffectiveUsername();
  const userOk = timingSafeTextEqual(username.toLowerCase(), expectedUsername.toLowerCase());
  const passOk = verifyAdminPassword(password);

  if (!userOk || !passOk) {
    return res.status(401).json({ error: "Incorrect username or password." });
  }

  const token = createSession(expectedUsername);
  res.json({
    token,
    username: expectedUsername,
    envManaged: hasEnvPassword(),
  });
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  sessions.delete(req.adminSession.tokenHash);
  res.json({ ok: true });
});

app.post("/api/admin/change-password", requireAdmin, jsonParser, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  const confirmPassword = typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";
  const newUsername = cleanString(req.body?.newUsername, 60);

  if (!verifyAdminPassword(currentPassword)) {
    return res.status(403).json({ error: "Current password is incorrect." });
  }

  if (newPassword) {
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters." });
    }
    if (newPassword.length > 128) {
      return res.status(400).json({ error: "New password must be 128 characters or fewer." });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: "New passwords do not match." });
    }
  }

  if (newUsername && !/^[a-zA-Z0-9._-]{3,60}$/.test(newUsername)) {
    return res.status(400).json({ error: "Username must be 3-60 characters (letters, numbers, ., _, -)." });
  }

  if (!newPassword && !newUsername) {
    return res.status(400).json({ error: "Enter a new password or username to update." });
  }

  if (newPassword) {
    const { salt, passwordHash } = hashPassword(newPassword);
    store.admin.salt = salt;
    store.admin.passwordHash = passwordHash;
  }
  if (newUsername) {
    store.admin.username = newUsername;
  }
  store.admin.updatedAt = new Date().toISOString();
  saveStore(store);

  // Revoke all previous sessions and issue a fresh token for this caller
  const effectiveUsername = getEffectiveUsername();
  sessions.clear();
  const nextToken = createSession(effectiveUsername);

  res.json({
    ok: true,
    token: nextToken,
    username: effectiveUsername,
    updatedAt: store.admin.updatedAt,
  });
});

// ---------------- Protected Admin Data & Uploads ----------------

app.get("/api/admin/overview", requireAdmin, (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    admin: {
      username: getEffectiveUsername(),
      updatedAt: store.admin.updatedAt || "",
      envManaged: hasEnvPassword(),
    },
    projects: store.projects,
    insights: store.insights,
    media: store.media,
    enquiries: store.enquiries,
    config: store.config,
  });
});

// Projects CRUD
app.post("/api/admin/projects", requireAdmin, jsonParser, (req, res) => {
  const b = req.body || {};
  const title = cleanString(b.title, 140);
  const category = cleanString(b.category, 40);
  if (title.length < 2) return res.status(400).json({ error: "Project title is required." });
  if (!ALLOWED_PROJECT_CATEGORIES.has(category)) return res.status(400).json({ error: "Invalid project category." });

  const tags = Array.isArray(b.tags)
    ? b.tags.map((t) => cleanString(String(t), 40)).filter(Boolean).slice(0, 8)
    : cleanString(b.tags, 240).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 8);

  const rawDate = String(b.date || "").trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
  const year = date.slice(0, 4);

  const project = {
    id: crypto.randomUUID(),
    title,
    category,
    tags,
    date,
    year,
    summary: cleanString(b.summary, 600),
    image: normalizeImageUrl(b.image),
    url: normalizeLinkUrl(b.url),
    createdAt: new Date().toISOString(),
  };

  store.projects.unshift(project);
  saveStore(store);
  res.status(201).json(project);
});

app.put("/api/admin/projects/:id", requireAdmin, jsonParser, (req, res) => {
  const idx = store.projects.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Project not found." });

  const b = req.body || {};
  const title = cleanString(b.title, 140);
  const category = cleanString(b.category, 40);
  if (title.length < 2) return res.status(400).json({ error: "Project title is required." });
  if (!ALLOWED_PROJECT_CATEGORIES.has(category)) return res.status(400).json({ error: "Invalid project category." });

  const tags = Array.isArray(b.tags)
    ? b.tags.map((t) => cleanString(String(t), 40)).filter(Boolean).slice(0, 8)
    : cleanString(b.tags, 240).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 8);

  const rawDate = String(b.date || "").trim();
  const prev = store.projects[idx];
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : (prev.date || "");
  const year = date ? date.slice(0, 4) : (cleanString(b.year, 10) || prev.year || "");

  const updated = {
    ...prev,
    title,
    category,
    tags,
    date,
    year,
    summary: cleanString(b.summary, 600),
    image: normalizeImageUrl(b.image),
    url: normalizeLinkUrl(b.url),
    updatedAt: new Date().toISOString(),
  };

  store.projects[idx] = updated;
  saveStore(store);
  res.json(updated);
});

app.delete("/api/admin/projects/:id", requireAdmin, (req, res) => {
  const idx = store.projects.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Project not found." });
  store.projects.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Insights CRUD
app.post("/api/admin/insights", requireAdmin, jsonParser, (req, res) => {
  const b = req.body || {};
  const title = cleanString(b.title, 160);
  const category = cleanString(b.category, 60);
  if (title.length < 2) return res.status(400).json({ error: "Article title is required." });
  if (!ALLOWED_INSIGHT_CATEGORIES.has(category)) return res.status(400).json({ error: "Invalid article category." });

  let slug = slugify(b.slug || title);
  if (!slug) slug = `article-${crypto.randomUUID().slice(0, 8)}`;
  if (store.insights.some((p) => p.slug === slug)) {
    slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;
  }

  const content = sanitizeArticleHtml(b.content);
  const plainText = content.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").trim();
  if (!plainText) return res.status(400).json({ error: "Article content is required." });

  const article = {
    id: crypto.randomUUID(),
    slug,
    title,
    category,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || "")) ? String(b.date) : new Date().toISOString().slice(0, 10),
    excerpt: cleanString(b.excerpt, 400),
    image: normalizeImageUrl(b.image),
    content,
    createdAt: new Date().toISOString(),
  };

  store.insights.unshift(article);
  saveStore(store);
  res.status(201).json(article);
});

app.put("/api/admin/insights/:id", requireAdmin, jsonParser, (req, res) => {
  const idx = store.insights.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Article not found." });

  const b = req.body || {};
  const title = cleanString(b.title, 160);
  const category = cleanString(b.category, 60);
  if (title.length < 2) return res.status(400).json({ error: "Article title is required." });
  if (!ALLOWED_INSIGHT_CATEGORIES.has(category)) return res.status(400).json({ error: "Invalid article category." });

  let slug = slugify(b.slug || title) || store.insights[idx].slug;
  if (store.insights.some((p) => p.slug === slug && p.id !== req.params.id)) {
    return res.status(409).json({ error: "Another article already uses that URL slug." });
  }

  const content = sanitizeArticleHtml(b.content);
  const plainText = content.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").trim();
  if (!plainText) return res.status(400).json({ error: "Article content is required." });

  const updated = {
    ...store.insights[idx],
    slug,
    title,
    category,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || "")) ? String(b.date) : store.insights[idx].date,
    excerpt: cleanString(b.excerpt, 400),
    image: normalizeImageUrl(b.image),
    content,
    updatedAt: new Date().toISOString(),
  };
  delete updated.readTime;

  store.insights[idx] = updated;
  saveStore(store);
  res.json(updated);
});

app.delete("/api/admin/insights/:id", requireAdmin, (req, res) => {
  const idx = store.insights.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Article not found." });
  store.insights.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Media Upload & Delete (validates magic bytes, random UUID filename, strict path boundary)
app.post(
  "/api/admin/upload",
  requireAdmin,
  express.raw({ type: ["image/jpeg", "image/png", "image/webp", "application/octet-stream"], limit: MAX_UPLOAD_BYTES }),
  (req, res) => {
    const buffer = req.body;
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      return res.status(400).json({ error: "No image file received." });
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ error: "Image must be 8 MB or smaller." });
    }

    const detected = detectImageType(buffer);
    if (!detected) {
      return res.status(400).json({ error: "Only JPG, PNG, and WebP images are supported." });
    }

    const fileName = `${crypto.randomUUID()}${detected.ext}`;
    const destPath = resolveInside(UPLOADS_DIR, fileName);
    if (!destPath) {
      return res.status(400).json({ error: "Invalid file path." });
    }

    fs.writeFileSync(destPath, buffer, { mode: 0o644 });

    const rawLabel = req.get("X-Upload-Name") || "studio-image";
    let decodedLabel = "studio-image";
    try {
      decodedLabel = decodeURIComponent(rawLabel);
    } catch {
      decodedLabel = "studio-image";
    }
    const cleanLabel = cleanString(path.basename(decodedLabel).replace(/[^a-zA-Z0-9._ -]/g, ""), 100) || "studio-image";

    const record = {
      id: crypto.randomUUID(),
      fileName,
      originalName: cleanLabel,
      mimeType: detected.mimeType,
      size: buffer.length,
      url: `assets/uploads/${fileName}`,
      uploadedAt: new Date().toISOString(),
    };

    store.media.unshift(record);
    saveStore(store);

    res.status(201).json(record);
  }
);

app.delete("/api/admin/media/:id", requireAdmin, (req, res) => {
  const idx = store.media.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Media file not found." });

  const item = store.media[idx];
  const filePath = resolveInside(UPLOADS_DIR, path.basename(item.fileName || ""));
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  store.media.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Site Settings (config.js)
app.put("/api/admin/config", requireAdmin, jsonParser, (req, res) => {
  const b = req.body || {};
  const email = cleanString(b.email, 180);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid studio email address." });
  }

  const whatsapp = String(b.whatsapp || "").replace(/\D/g, "").slice(0, 20);
  const social = {};
  for (const key of ALLOWED_SOCIAL_KEYS) {
    const val = cleanString(b.social?.[key], 300);
    if (val && !isSafeUrl(val, { allowRelative: false })) {
      return res.status(400).json({ error: `Invalid URL for ${key}. Please start with https://` });
    }
    social[key] = val;
  }

  const ga4Id = cleanString(b.ga4Id, 40);
  if (ga4Id && !/^G-[A-Z0-9]+$/i.test(ga4Id)) {
    return res.status(400).json({ error: "Google Analytics ID should look like G-XXXXXXXXXX." });
  }

  store.config = {
    email,
    whatsapp,
    social,
    emailjs: {
      serviceId: cleanString(b.emailjs?.serviceId, 120),
      templateId: cleanString(b.emailjs?.templateId, 120),
      publicKey: cleanString(b.emailjs?.publicKey, 120),
    },
    ga4Id,
  };
  saveStore(store);

  res.json(store.config);
});

// Enquiries management
app.patch("/api/admin/enquiries/:id", requireAdmin, jsonParser, (req, res) => {
  const item = store.enquiries.find((e) => e.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Enquiry not found." });
  const nextStatus = req.body?.status;
  if (!["new", "read", "archived"].includes(nextStatus)) {
    return res.status(400).json({ error: "Invalid status." });
  }
  item.status = nextStatus;
  saveStore(store);
  res.json(item);
});

app.delete("/api/admin/enquiries/:id", requireAdmin, (req, res) => {
  const idx = store.enquiries.findIndex((e) => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Enquiry not found." });
  store.enquiries.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// API 404 handler (return JSON for unknown /api/* routes)
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Endpoint not found." });
});

// Handle payload-too-large errors cleanly for uploads
app.use((err, _req, res, next) => {
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ error: "Uploaded file is too large. Maximum size is 8 MB." });
  }
  next(err);
});

// Static assets & clean HTML routes
app.use("/assets/uploads", express.static(UPLOADS_DIR, {
  dotfiles: "ignore",
  index: false,
  maxAge: "7d",
}));
app.use("/assets", express.static(path.join(__dirname, "assets")));
app.use("/css", express.static(path.join(__dirname, "css")));
app.use("/js", express.static(path.join(__dirname, "js")));

app.get("/robots.txt", (_req, res) => {
  res.sendFile(path.join(__dirname, "robots.txt"));
});

app.get("/sitemap.xml", (_req, res, next) => {
  const sitemapPath = path.join(__dirname, "sitemap.xml");
  if (fs.existsSync(sitemapPath)) {
    return res.sendFile(sitemapPath);
  }
  next();
});

app.get("/admin", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "admin.html"));
});

app.use(express.static(__dirname, {
  extensions: ["html"],
  index: "index.html",
  dotfiles: "ignore",
}));

app.use((_req, res) => {
  res.status(404).sendFile(path.join(__dirname, "index.html"));
});

if (!IS_VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`Hapcent Studios running at http://${HOST}:${PORT}`);
  });
}

export default app;
