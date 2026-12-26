// Efectos de sonido sintetizados con WebAudio (sin archivos externos).
const KEY = "cdlp.sound";

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* ignore */
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.18, slideTo?: number) {
  const a = audio();
  if (!a || !soundEnabled()) return;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, a.currentTime + start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  osc.connect(g).connect(a.destination);
  osc.start(a.currentTime + start);
  osc.stop(a.currentTime + start + dur + 0.05);
}

function noise(dur: number, gain = 0.12, filterFrom = 400, filterTo = 4000) {
  const a = audio();
  if (!a || !soundEnabled()) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(filterFrom, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(filterTo, a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export const sfx = {
  click() {
    tone(880, 0, 0.05, "square", 0.06);
  },
  buzz() {
    tone(140, 0, 0.35, "sawtooth", 0.22, 90);
    tone(70, 0, 0.35, "square", 0.12);
  },
  correct() {
    tone(523.25, 0, 0.14, "triangle", 0.2);
    tone(659.25, 0.1, 0.14, "triangle", 0.2);
    tone(783.99, 0.2, 0.32, "triangle", 0.22);
  },
  wrong() {
    tone(220, 0, 0.22, "sawtooth", 0.18, 180);
    tone(160, 0.18, 0.4, "sawtooth", 0.18, 110);
  },
  tick() {
    tone(1400, 0, 0.03, "square", 0.05);
  },
  timeUp() {
    tone(330, 0, 0.5, "square", 0.15, 220);
  },
  whoosh() {
    noise(0.45, 0.1, 300, 5000);
  },
  reel() {
    noise(0.08, 0.06, 1500, 2500);
  },
  steal() {
    tone(392, 0, 0.12, "sawtooth", 0.18);
    tone(523.25, 0.1, 0.12, "sawtooth", 0.18);
    tone(659.25, 0.2, 0.25, "sawtooth", 0.2, 880);
  },
  wildcard() {
    tone(987.77, 0, 0.1, "triangle", 0.16);
    tone(1318.51, 0.08, 0.2, "triangle", 0.16);
  },
  freeze() {
    tone(1200, 0, 0.6, "sine", 0.12, 300);
    noise(0.6, 0.05, 3000, 500);
  },
  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
    notes.forEach((n, i) => tone(n, i * 0.12, 0.35, "triangle", 0.2));
    tone(261.63, 0.84, 1.2, "sawtooth", 0.08);
    noise(1.4, 0.05, 2000, 6000);
  },
  drumroll() {
    for (let i = 0; i < 14; i++) noise(0.06, 0.05, 600, 1400);
  },
};
