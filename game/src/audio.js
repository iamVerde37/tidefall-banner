// Tiny synthesized sound: WebAudio blips, no audio files, no network.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  click: () => tone(660, 0.06, 'triangle', 0.05),
  select: () => { tone(520, 0.07, 'triangle', 0.05); tone(780, 0.08, 'triangle', 0.04, 0, 0.05); },
  move: () => tone(300, 0.12, 'sine', 0.05, 140),
  hit: () => { tone(180, 0.14, 'square', 0.06, -110); tone(90, 0.18, 'sine', 0.09, -40); },
  crit: () => { tone(880, 0.1, 'square', 0.05, 440); tone(150, 0.2, 'square', 0.07, -90, 0.03); },
  shoot: () => tone(1200, 0.12, 'sawtooth', 0.03, -800),
  magic: () => { tone(440, 0.25, 'sine', 0.06, 660); tone(660, 0.3, 'triangle', 0.04, 440, 0.06); },
  heal: () => { tone(523, 0.18, 'sine', 0.05); tone(784, 0.22, 'sine', 0.05, 0, 0.09); },
  shield: () => tone(392, 0.2, 'triangle', 0.06, 130),
  death: () => tone(220, 0.4, 'sawtooth', 0.05, -170),
  turn: () => { tone(392, 0.12, 'triangle', 0.06); tone(587, 0.16, 'triangle', 0.06, 0, 0.1); },
  enemyTurn: () => { tone(330, 0.14, 'triangle', 0.06); tone(247, 0.2, 'triangle', 0.06, 0, 0.11); },
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.07, 0, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, 0, i * 0.16)),
};
