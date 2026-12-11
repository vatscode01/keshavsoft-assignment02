const $ = (id) => document.getElementById(id);
const msg = (text, cls = "") => { $("msg").textContent = text; $("msg").className = cls; };

async function api(url, method = "GET", body) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

function actionBtn(label, cls, fn) {
  return el("button", { textContent: label, className: cls, onclick: async () => { try { await fn(); } catch (e) { msg(e.message, "err"); } } });
}

async function load() {
  const rows = await api("/api/appointments");
  $("empty").hidden = rows.length > 0;
  $("rows").replaceChildren(...rows.map((a) => el("tr", {},
    el("td", {}, a.appointmentNo), el("td", {}, a.name), el("td", {}, a.mobile),
    el("td", {}, el("span", { className: "badge " + a.status, textContent: a.status })),
    el("td", { className: "actions" },
      actionBtn(a.status === "Called" ? "Call again" : "Call", "", () => api(`/api/appointments/${a.pk}/call`, "POST")),
      actionBtn("Waiting", "sec", () => api(`/api/appointments/${a.pk}/status`, "POST", { status: "Waiting" })),
      actionBtn("Completed", "ok", () => api(`/api/appointments/${a.pk}/status`, "POST", { status: "Completed" })),
      actionBtn("Delete", "del", () => confirm(`Delete ${a.appointmentNo}?`) && api(`/api/appointments/${a.pk}`, "DELETE"))
    ))));
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const a = await api("/api/appointments", "POST", { name: $("name").value, mobile: $("mobile").value });
    msg(`Registered ${a.name} — appointment ${a.appointmentNo}`, "good");
    e.target.reset(); $("name").focus();
  } catch (err) { msg(err.message, "err"); }
});

// Real-time: refresh the list whenever any screen changes data (SSE auto-reconnects).
const es = new EventSource("/api/events");
let sseOpened = false;
es.addEventListener("changed", load);
es.addEventListener("open", () => { if (sseOpened) load(); sseOpened = true; });
load();
