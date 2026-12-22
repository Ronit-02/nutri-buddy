import { createServer } from "node:http";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { isIP } from "node:net";
import { resolve } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { AnalysisError, catalog, createGeminiAnalyzer, validateImage } from "./analysis.mjs";

export function privateHost(value) {
  const host = value.replace(/^::ffff:/, "").replace(/^\[|\]$/g, "");
  if (["localhost", "::1"].includes(host)) return true;
  if (isIP(host) === 4) {
    const [a, b] = host.split(".").map(Number);
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  return isIP(host) === 6 && /^(fc|fd|fe80:)/i.test(host);
}

function allowedOrigin(origin, accessMode, allowedOrigins) {
  try {
    const url = new URL(origin);
    if (origin !== url.origin) return false;
    return accessMode === "sandbox" ? allowedOrigins.includes(origin) :
      ["http:", "https:"].includes(url.protocol) && privateHost(url.hostname);
  } catch { return false; }
}

export function createAnalysisServer({ analyze, configured = true, limitPerHour = 30, maxConcurrent = 2, now = Date.now,
  accessMode = "local", accessToken = "", allowedOrigins = [] }) {
  if (!["local", "sandbox"].includes(accessMode)) throw new Error("Invalid analysis access mode.");
  if (accessMode === "sandbox" && !/^[A-Za-z0-9_-]{32,128}$/.test(accessToken)) {
    throw new Error("Sandbox mode requires an ANALYSIS_ACCESS_TOKEN of 32 to 128 URL-safe characters.");
  }
  if (!Number.isInteger(limitPerHour) || limitPerHour < 1 || limitPerHour > 100 ||
      !Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 2) throw new Error("Invalid analysis request limit.");
  if (!Array.isArray(allowedOrigins) || allowedOrigins.some(origin => {
    try { const url = new URL(origin); return !["http:", "https:"].includes(url.protocol) || origin !== url.origin; }
    catch { return true; }
  })) throw new Error("Analysis browser origins must be exact HTTP or HTTPS origins without paths.");
  const tokenBytes = Buffer.from(accessToken);
  const authorized = header => {
    if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
    const supplied = Buffer.from(header.slice(7));
    return supplied.length === tokenBytes.length && timingSafeEqual(supplied, tokenBytes);
  };
  let windowStart = now(); let count = 0; let concurrent = 0;
  return createServer(async (req, res) => {
    const send = (status, body) => {
      if (res.destroyed) return;
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.end(JSON.stringify(body));
    };
    if (accessMode === "local" && !privateHost(req.socket.remoteAddress ?? "")) return send(403, { code: "LOCAL_ONLY", message: "This analysis server is available only on the local network." });
    let host;
    try { host = new URL(`http://${req.headers.host}`).hostname; } catch { return send(400, { message: "Invalid request." }); }
    if (accessMode === "local" && !privateHost(host)) return send(403, { message: "Invalid server address." });
    const origin = req.headers.origin;
    if (origin && !allowedOrigin(origin, accessMode, allowedOrigins)) return send(403, { message: "This origin is not allowed." });
    if (origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "600" }); res.end(); return;
    }
    if (req.method === "GET" && req.url === "/health") return send(200, { service: "nutri-buddy-analysis", configured, accessMode });
    if (accessMode === "sandbox" && !authorized(req.headers.authorization)) {
      res.setHeader("WWW-Authenticate", "Bearer");
      return send(401, { code: "SANDBOX_ACCESS_REQUIRED", message: "Private meal analysis requires a valid testing access token." });
    }
    if (req.method === "GET" && req.url === "/foods") return send(200, { catalog: catalog.foods, catalogVersion: catalog.version });
    if (req.method !== "POST" || req.url !== "/analyze") return send(404, { message: "Endpoint not found." });
    if (!req.headers["content-type"]?.startsWith("application/json")) return send(415, { code: "INVALID_REQUEST", message: "Send a meal photo as JSON." });
    if (Number(req.headers["content-length"]) > 6 * 1024 * 1024) return send(413, { code: "IMAGE_TOO_LARGE", message: "Choose a smaller meal photo." });
    if (now() - windowStart >= 3600000) { count = 0; windowStart = now(); }
    if (count >= limitPerHour || concurrent >= maxConcurrent) {
      res.setHeader("Retry-After", "60");
      return send(429, { code: "LOCAL_LIMIT", message: "Meal analysis is busy or its local limit has been reached. Try later, or save the photo." });
    }
    const controller = new AbortController();
    res.once("close", () => { if (!res.writableEnded) controller.abort(); });
    let reserved = false;
    try {
      // Reserve a slot before reading the body so simultaneous uploads cannot bypass the limit.
      concurrent += 1; reserved = true;
      let size = 0; const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 6 * 1024 * 1024) throw new AnalysisError("IMAGE_TOO_LARGE", "Choose a smaller meal photo.", 413);
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { throw new AnalysisError("INVALID_REQUEST", "The meal photo request could not be read."); }
      const image = validateImage(body);
      // Check again after the upload, since another upload may have consumed the last request.
      if (count >= limitPerHour) throw new AnalysisError("LOCAL_LIMIT", "The local analysis limit has been reached. Try later.", 429);
      count += 1;
      const analysis = await analyze(image, controller.signal);
      send(200, { analysis, catalog: catalog.foods });
    } catch (error) {
      if (error instanceof AnalysisError) send(error.status, { code: error.code, message: error.message });
      else send(500, { code: "ANALYSIS_FAILED", message: "Meal analysis could not finish. Please try again." });
    } finally { if (reserved) concurrent -= 1; }
  });
}

export function startServer() {
  try { loadEnvFile(new URL("../.env", import.meta.url)); }
  catch (error) { if (error.code !== "ENOENT") throw new Error("Could not load the backend environment file."); }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || "0.0.0.0";
  const accessMode = process.env.ANALYSIS_ACCESS_MODE || "local";
  const accessToken = process.env.ANALYSIS_ACCESS_TOKEN || "";
  const allowedOrigins = (process.env.ANALYSIS_ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  const limitPerHour = Number(process.env.ANALYSIS_HOURLY_LIMIT || (accessMode === "sandbox" ? 10 : 30));
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(limitPerHour) || limitPerHour < 1 || limitPerHour > 100) throw new Error("Invalid backend port or hourly limit.");
  const server = createAnalysisServer({ analyze: createGeminiAnalyzer({ apiKey, model }), configured: Boolean(apiKey), limitPerHour, accessMode, accessToken, allowedOrigins });
  server.headersTimeout = 15000; server.requestTimeout = 60000;
  server.on("error", (error) => { console.error(error.code === "EADDRINUSE" ? `Port ${port} is already in use.` : "The local analysis server could not start."); process.exitCode = 1; });
  server.listen(port, host, () => console.log(`Meal analysis listening on ${host}:${port} (${accessMode}; ${model}; key ${apiKey ? "configured" : "missing"}).`));
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) startServer();
