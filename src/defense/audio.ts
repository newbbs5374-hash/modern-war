// 최후 방어선 — 소리(파일 없이 바로 만들어 냄)
type Snd = 'mg' | 'flak' | 'cannon' | 'arty' | 'missile' | 'boom' | 'bigboom' | 'build' | 'coin' | 'alarm' | 'click' | 'jet' | 'hurt' | 'win' | 'lose' | 'ew';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
const last: Partial<Record<Snd, number>> = {};
const GAP: Partial<Record<Snd, number>> = { mg: 0.06, flak: 0.07, cannon: 0.08, arty: 0.12, missile: 0.15, boom: 0.06, coin: 0.05, ew: 0.4 };

try {
  muted = localStorage.getItem('ll-mute') === '1';
} catch {
  /* 무시 */
}

export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 6;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
}
export function isMuted(): boolean {
  return muted;
}
export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem('ll-mute', m ? '1' : '0');
  } catch {
    /* 무시 */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.05);
}

function noise(t: number, dur: number, f: number, q: number, vol: number, type: BiquadFilterType = 'lowpass', fEnd?: number): void {
  if (!ctx || !master || !noiseBuf) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f, t);
  if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
  fl.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(fl).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}
function tone(t: number, dur: number, f0: number, f1: number, vol: number, type: OscillatorType = 'sine'): void {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function play(s: Snd, vol = 1): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const gap = GAP[s] ?? 0;
  if ((last[s] ?? -1) + gap > t) return;
  last[s] = t;
  switch (s) {
    case 'mg':
      noise(t, 0.07, 2400, 0.8, 0.22 * vol, 'bandpass');
      tone(t, 0.05, 180, 60, 0.12 * vol, 'square');
      break;
    case 'flak':
      noise(t, 0.09, 1600, 1, 0.25 * vol, 'bandpass');
      tone(t, 0.07, 140, 50, 0.16 * vol, 'square');
      break;
    case 'cannon':
      noise(t, 0.35, 900, 0.7, 0.5 * vol, 'lowpass', 120);
      tone(t, 0.3, 110, 35, 0.5 * vol);
      break;
    case 'arty':
      noise(t, 0.6, 700, 0.6, 0.55 * vol, 'lowpass', 80);
      tone(t, 0.5, 80, 28, 0.6 * vol);
      break;
    case 'missile':
      noise(t, 0.9, 600, 1.2, 0.3 * vol, 'bandpass', 2400);
      break;
    case 'boom':
      noise(t, 0.6, 1200, 0.5, 0.45 * vol, 'lowpass', 90);
      tone(t, 0.45, 90, 30, 0.45 * vol);
      break;
    case 'bigboom':
      noise(t, 1.4, 900, 0.5, 0.8 * vol, 'lowpass', 50);
      tone(t, 1.0, 70, 22, 0.8 * vol);
      break;
    case 'build':
      tone(t, 0.08, 320, 300, 0.25, 'square');
      tone(t + 0.09, 0.12, 480, 460, 0.25, 'square');
      noise(t, 0.15, 500, 1, 0.25, 'lowpass');
      break;
    case 'coin':
      tone(t, 0.06, 1300, 1300, 0.08, 'triangle');
      tone(t + 0.05, 0.12, 1900, 1900, 0.08, 'triangle');
      break;
    case 'alarm':
      for (let i = 0; i < 3; i++) tone(t + i * 0.32, 0.26, 620, 880, 0.13, 'sawtooth');
      break;
    case 'click':
      tone(t, 0.04, 900, 700, 0.12, 'triangle');
      break;
    case 'jet':
      noise(t, 2.2, 300, 0.7, 0.55, 'lowpass', 2600);
      break;
    case 'hurt':
      tone(t, 0.3, 220, 90, 0.35, 'sawtooth');
      break;
    case 'ew':
      tone(t, 0.25, 1400, 2600, 0.04, 'sine');
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.16, 0.5, f, f, 0.18, 'triangle'));
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => tone(t + i * 0.22, 0.6, f, f * 0.98, 0.18, 'sawtooth'));
      break;
  }
}
