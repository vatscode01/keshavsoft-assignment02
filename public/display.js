const $ = (id) => document.getElementById(id);
let soundOn = false, audioCtx;

function render(a) {
  $("no").textContent = a ? a.appointmentNo : "—";
  $("nm").textContent = a ? a.name : "Waiting for the next appointment";
  $("st").hidden = !a;
  if (a) { $("st").textContent = a.status; $("st").className = "badge st " + a.status; }
}

// Browsers only allow audio after a user click, hence the "Enable sound" button.
$("sound").onclick = () => {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  soundOn = !soundOn;
  $("sound").textContent = soundOn ? "🔊 Sound on" : "🔇 Enable sound";
  if (soundOn) beep();
};
function beep() {
  [660, 880].forEach((f, i) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + i * 0.3;
    o.frequency.value = f; g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.3);
  });
}
function announce(a) {
  if (!soundOn) return;
  beep();
  if ("speechSynthesis" in window) { // bonus: audio announcement
    const digits = a.appointmentNo.replace(/^A0*/, "") || "0";
    const spoken = "number " + digits.split("").join(" ");
    setTimeout(() => speechSynthesis.speak(new SpeechSynthesisUtterance(`${a.name}, appointment ${spoken}, please proceed to the doctor`)), 700);
  }
}

const es = new EventSource("/api/events"); // multiple display screens work automatically
es.addEventListener("called", (e) => {
  const { appointment } = JSON.parse(e.data);
  render(appointment);
  $("screen").classList.remove("flash"); void $("screen").offsetWidth; $("screen").classList.add("flash");
  announce(appointment);
});
es.addEventListener("changed", async () => render(await (await fetch("/api/current")).json()));
es.onopen = async () => render(await (await fetch("/api/current")).json()); // recovery after refresh / reconnect
