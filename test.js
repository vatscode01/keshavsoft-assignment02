// End-to-end smoke test: node test.js  (starts the server on a temp data dir)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "appt-"));
const PORT = 3999, base = `http://localhost:${PORT}`;
const server = spawn(process.execPath, [...process.execArgv, "server.js"], { env: { ...process.env, PORT, DATA_DIR: dir }, stdio: "ignore" });
const call = async (p, m = "GET", b) => {
  const r = await fetch(base + p, { method: m, headers: { "Content-Type": "application/json" }, body: b && JSON.stringify(b) });
  return { code: r.status, body: await r.json() };
};
try {
  for (let i = 0; i < 30; i++) { try { await fetch(base); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

  // SSE listener
  const events = [];
  const sse = await fetch(base + "/api/events");
  (async () => { const dec = new TextDecoder(); for await (const c of sse.body) events.push(dec.decode(c)); })().catch(() => {});

  let r = await call("/api/appointments", "POST", { name: "Asha", mobile: "9876543210" });
  assert.equal(r.code, 201); assert.equal(r.body.appointmentNo, "A001"); assert.equal(r.body.status, "Waiting");
  r = await call("/api/appointments", "POST", { name: "Ravi", mobile: "98765 43211" });
  assert.equal(r.body.appointmentNo, "A002");
  assert.equal((await call("/api/appointments", "POST", { name: "", mobile: "123" })).code, 400);
  assert.equal((await call("/api/appointments", "POST", { name: "   ", mobile: "9876543210" })).code, 400);
  assert.equal((await call("/api/appointments", "POST", { name: "X", mobile: "abc" })).code, 400);

  assert.equal((await call("/api/current")).body, null);
  r = await call("/api/appointments/1/call", "POST"); assert.equal(r.body.status, "Called");
  assert.equal((await call("/api/current")).body.name, "Asha");
  await call("/api/appointments/2/call", "POST");
  const list = (await call("/api/appointments")).body;
  assert.equal(list[0].status, "Completed"); assert.equal(list[1].status, "Called");
  assert.equal((await call("/api/current")).body.name, "Ravi");
  assert.equal((await call("/api/appointments/2/status", "POST", { status: "Completed" })).body.status, "Completed");
  assert.equal((await call("/api/appointments/2/status", "POST", { status: "Nope" })).code, 400);
  assert.equal((await call("/api/appointments/1/call", "POST")).code, 409);
  assert.equal((await call("/api/appointments/99/call", "POST")).code, 404);
  assert.equal((await call("/api/appointments/1", "DELETE")).code, 200);
  assert.equal((await call("/api/appointments")).body.length, 1);
  assert.ok(events.join("").includes("event: called"), "SSE 'called' event received");
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, "appointments.json"), "utf8")).length === 1, "JSON file saved");
  assert.equal((await fetch(base + "/")).status, 200); assert.equal((await fetch(base + "/display")).status, 200);
  assert.equal((await fetch(base + "/../package.json")).status, 404);
  console.log("All tests passed ✅");
} catch (e) { console.error("FAILED:", e); process.exitCode = 1; }
finally { server.kill(); }
