// Tiny synthesised sound effects — no audio files, everything is oscillators.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.08, slideTo = null) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  amp.gain.setValueAtTime(gain, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export const sfx = {
  play() { tone(520, 0.09, "triangle", 0.07, 760); },
  hit() { tone(180, 0.14, "square", 0.06, 70); },
  block() { tone(240, 0.1, "sine", 0.07, 180); },
  draw() { tone(880, 0.05, "sine", 0.03, 1180); },
  hurt() { tone(140, 0.2, "sawtooth", 0.07, 60); },
  coin() { tone(1320, 0.08, "sine", 0.05); setTimeout(() => tone(1760, 0.12, "sine", 0.05), 60); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, "triangle", 0.07), i * 110)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.07), i * 140)); },
  turn() { tone(392, 0.08, "triangle", 0.05, 523); },
};
