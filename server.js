// Plain Node.js http server: REST API + Server-Sent Events (SSE) + static files. No extra dependencies.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as svc from "./src/appointmentService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "public");
const PORT = process.env.PORT || 3000;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

svc.init(process.env.DATA_DIR);

// ---------- SSE (real-time push to all open screens) ----------
const clients = new Set();
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try { res.write(msg); } catch { clients.delete(res); }
  }
}
setInterval(() => {
  for (const res of clients) {
    try { res.write(": ping\n\n"); } catch { clients.delete(res); }
  }
}, 25000).unref();

// ---------- helpers ----------
const send = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve, reject) => {
  let raw = "", done = false;
  req.on("data", (c) => {
    if (done) return;
    raw += c;
    if (raw.length > 1e5) {
      done = true;
      req.destroy();
      reject(Object.assign(new Error("Payload too large"), { status: 413 }));
    }
  });
  req.on("error", (err) => { if (!done) { done = true; reject(err); } });
  req.on("end", () => {
    if (done) return;
    done = true;
    try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
  });
});

// ---------- API ----------
async function api(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api","appointments",":id","call"]
  const [, resource, id, action] = parts;

  if (resource === "events" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write("retry: 2000\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    res.on("close", () => clients.delete(res));
    return;
  }
  if (resource === "current" && req.method === "GET") return send(res, 200, svc.current());

  if (resource === "appointments") {
    if (!id && req.method === "GET") return send(res, 200, svc.list());
    if (!id && req.method === "POST") {
      const row = svc.register(await readBody(req));
      broadcast("changed", { appointment: row });
      return send(res, 201, row);
    }
    if (id && !action && req.method === "DELETE") {
      svc.remove(id);
      broadcast("changed", { deleted: Number(id), current: svc.current() });
      return send(res, 200, { deleted: Number(id) });
    }
    if (id && action === "call" && req.method === "POST") {
      const row = svc.call(id);
      broadcast("called", { appointment: row });
      broadcast("changed", { appointment: row });
      return send(res, 200, row);
    }
    if (id && action === "status" && req.method === "POST") {
      const { status } = await readBody(req);
      const row = svc.setStatus(id, status);
      broadcast(status === "Called" ? "called" : "changed", { appointment: row });
      if (status === "Called") broadcast("changed", { appointment: row });
      return send(res, 200, row);
    }
  }
  send(res, 404, { error: "Not found" });
}

// ---------- static files ----------
function serveStatic(res, pathname) {
  const map = { "/": "/index.html", "/display": "/display.html" };
  const rel = map[pathname] ?? pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: "Forbidden" });
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, { error: "Not found" });
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(buf);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) await api(req, res, url);
    else serveStatic(res, url.pathname);
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
}).listen(PORT, () => {
  console.log(`Doctor / registration : http://localhost:${PORT}/`);
  console.log(`Display screen        : http://localhost:${PORT}/display`);
});
