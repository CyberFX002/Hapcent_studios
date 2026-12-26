import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const BLOCKED_PREFIXES = [
  "/_src",
  "/node_modules",
  "/.git",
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
]);

app.disable("x-powered-by");

// Security headers (X-Frame-Options omitted so the AI Studio preview iframe can render the app)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// Block access to internal source, config, and dot files
app.use((req, res, next) => {
  let reqPath;
  try {
    reqPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).send("Bad Request");
  }
  if (
    reqPath.includes("..") ||
    reqPath.startsWith("/.") ||
    BLOCKED_FILES.has(reqPath) ||
    BLOCKED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(prefix + "/"))
  ) {
    return res.status(404).send("Not Found");
  }
  next();
});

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

// Serve root HTML pages with clean URL support (matching vercel.json cleanUrls: true)
app.use(express.static(__dirname, {
  extensions: ["html"],
  index: "index.html",
  dotfiles: "ignore",
}));

app.use((_req, res) => {
  res.status(404).sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log(`Hapcent Studios running at http://${HOST}:${PORT}`);
});
