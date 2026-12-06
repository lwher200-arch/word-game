// Word Cascade — sound: every effect is synthesised with WebAudio, no audio files.
// The context is created lazily on the first user gesture (browsers block audio
// before that) and every sound is a short oscillator + gain envelope.
let ctx = null;
let muted = false;

function audio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// Unlock audio on the first pointer or key press, so later sounds play.
export function unlockAudio() {
  const c = audio();
  if (c && c.state === 'suspended') c.resume();
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone({ freq = 440, end = null, type = 'sine', dur = 0.12, vol = 0.12, when = 0 }) {
  if (muted) return;
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(end, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// A soft click for picking a tile; the pitch rises with the path length.
export function clickTile(step) {
  tone({ freq: 320 + step * 40, type: 'triangle', dur: 0.07, vol: 0.08 });
}

// The clear: a rising three-note chime, brighter for longer words.
export function clearWord(length) {
  const base = 392 + Math.min(length, 8) * 28;
  tone({ freq: base, type: 'sine', dur: 0.14, vol: 0.12 });
  tone({ freq: base * 1.25, type: 'sine', dur: 0.16, vol: 0.11, when: 0.06 });
  tone({ freq: base * 1.5, type: 'sine', dur: 0.22, vol: 0.10, when: 0.12 });
}

// A dull thud for a word that is not in the dictionary.
export function invalidWord() {
  tone({ freq: 160, end: 90, type: 'square', dur: 0.16, vol: 0.07 });
}

// A tick-tock as the timer passes the halfway mark, and a warning at 10 seconds.
export function tick() {
  tone({ freq: 880, type: 'sine', dur: 0.05, vol: 0.06 });
}

// Win: a short ascending arpeggio. Lose: a slow falling phrase.
export function winJingle() {
  [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.2, vol: 0.12, when: i * 0.11 }));
}

export function loseJingle() {
  [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.24, vol: 0.1, when: i * 0.16 }));
}

// The cascade refill: a soft rain of short blips, one per new tile.
export function cascadeBlips(count) {
  for (let i = 0; i < Math.min(count, 6); i++) {
    tone({ freq: 700 + i * 60, type: 'sine', dur: 0.05, vol: 0.05, when: i * 0.03 });
  }
}
