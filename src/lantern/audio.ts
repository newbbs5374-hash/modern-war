// 등불 원정대 — 소리(파일 없이 Web Audio로 만듦)
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem('lantern-mute') === '1';
} catch {
  /* 무시 */
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}
export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
  try {
    localStorage.setItem('lantern-mute', m ? '1' : '0');
  } catch {
    /* 무시 */
  }
}
export const isMuted = () => muted;

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}
let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, vol: number, freq: number, q = 1, delay = 0) {
  if (!ctx || !master) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

let lastHit = 0;
export const sfx = {
  swing: () => noise(0.12, 0.25, 2200, 0.8),
  bolt: () => tone(900, 0.12, 'sine', 0.12, 0.5),
  hit: (crit: boolean) => {
    if (!ctx) return;
    if (ctx.currentTime - lastHit < 0.03) return;
    lastHit = ctx.currentTime;
    noise(0.08, crit ? 0.4 : 0.25, crit ? 900 : 500, 1.5);
    tone(crit ? 220 : 160, 0.09, 'square', 0.06, 0.5);
  },
  hurt: () => {
    tone(140, 0.2, 'sawtooth', 0.15, 0.5);
    noise(0.15, 0.3, 300);
  },
  dodge: () => noise(0.18, 0.18, 1200, 0.6),
  perfect: () => {
    tone(1320, 0.25, 'sine', 0.15);
    tone(1980, 0.35, 'sine', 0.1, 1, 0.06);
  },
  orb: () => tone(1500 + Math.random() * 300, 0.07, 'sine', 0.05),
  boom: () => {
    noise(0.5, 0.45, 180, 0.7);
    tone(90, 0.4, 'sine', 0.25, 0.4);
  },
  frost: () => {
    noise(0.4, 0.25, 4000, 2);
    tone(1200, 0.3, 'triangle', 0.06, 0.6);
  },
  die: () => noise(0.25, 0.2, 700, 2),
  spawn: () => tone(110, 0.4, 'triangle', 0.08, 1.6),
  bonus: () => tone(880, 0.12, 'triangle', 0.08, 1.5),
  floor: () => {
    tone(392, 0.3, 'triangle', 0.1);
    tone(523, 0.4, 'triangle', 0.1, 1, 0.15);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, 1, i * 0.14)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, 1, i * 0.2)),
  click: () => tone(660, 0.05, 'square', 0.04),
  bossSlam: () => {
    noise(0.6, 0.5, 120, 0.6);
    tone(60, 0.6, 'sine', 0.3, 0.5);
  },
};
