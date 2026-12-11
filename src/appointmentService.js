// Business logic. All storage goes through @keshavsoft/kschema (JSON file CRUD).
import { fileURLToPath } from "node:url";
import path from "node:path";
import { kschema } from "@keshavsoft/kschema";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const STATUSES = ["Waiting", "Called", "Completed"];

export function init(dataDir = path.join(root, "data")) {
  // kschema reads DataPath (where <table>.json is stored) and SchemaPath (column rules)
  kschema.loadConfig({ DataPath: dataDir, SchemaPath: path.join(root, "schema") });
}

const table = () => kschema.table("appointments");
const pad = (n) => "A" + String(n).padStart(3, "0");
const httpError = (status, message) => Object.assign(new Error(message), { status });

export const list = () => table().query.findAll();

export function get(pk) {
  const row = table().query.findByPk(pk);
  if (!row) throw httpError(404, `Appointment ${pk} not found`);
  return row;
}

export function register({ name, mobile } = {}) {
  name = String(name ?? "").trim();
  mobile = String(mobile ?? "").replace(/[\s-]/g, "");
  // kschema's insertGenPk/insertWithChecks generate the pk; we pre-compute it so the
  // human-friendly appointment number (A001...) can be stored in the same write.
  const nextPk = list().reduce((m, r) => Math.max(m, Number(r.pk) || 0), 0) + 1;
  try {
    return table().mutate.insertWithChecks({
      pk: nextPk,
      appointmentNo: pad(nextPk),
      name,
      mobile,
      status: "Waiting",
      createdAt: new Date().toISOString(),
      calledAt: null
    });
  } catch (e) {
    throw httpError(400, e.message.replace(/^Insert failed \[\w+\]: /, ""));
  }
}

// kschema's updateWithChecks validates the merged record, so we always send the full row.
function save(pk, changes) {
  const row = get(pk);
  try {
    return table().mutate.updateWithChecks(Number(pk), { ...row, ...changes });
  } catch (e) {
    throw httpError(400, e.message);
  }
}

/** Call an appointment. Any other appointment currently "Called" is auto-completed. */
export function call(pk) {
  pk = Number(pk);
  const row = get(pk);
  if (row.status === "Completed") throw httpError(409, `${row.appointmentNo} is already completed`);
  for (const r of list()) if (r.status === "Called" && r.pk !== pk) save(r.pk, { status: "Completed" });
  return save(pk, { status: "Called", calledAt: new Date().toISOString() });
}

export function setStatus(pk, status) {
  if (!STATUSES.includes(status)) throw httpError(400, `status must be one of ${STATUSES.join(", ")}`);
  if (status === "Called") return call(pk);
  return save(Number(pk), { status });
}

export const remove = (pk) => (get(Number(pk)), table().mutate.deleteWithChecks(Number(pk)));

/** The appointment shown on the display screen = most recently called one (any status). */
export function current() {
  const called = list().filter((r) => r.calledAt);
  called.sort((a, b) => a.calledAt.localeCompare(b.calledAt));
  return called.at(-1) ?? null;
}
