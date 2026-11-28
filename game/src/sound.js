// Synthesized sound effects only — no audio files, no network. A tiny WebAudio helper:
// short oscillator sweeps and filtered noise bursts. The AudioContext is created on the
// first user gesture (browsers block audio before one); everything is a no-op until then,
// and the mute flag is kept in localStorage.

const MUTE_KEY = 'turkey-run.muted';

function loadMuted() {
  try { return window.localStorage.getItem(MUTE_KEY) === '1'; }
  catch { return false; }
}

export function createSound() {
  let context = null;
  let master = null;
  let muted = loadMuted();

  function ensure() {
    if (context !== null) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.35;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from any user gesture so the browser lets audio start. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freqA, freqB, duration, type, volume) {
    if (!ensure() || muted) return;
    try {
      const t0 = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqA, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqB), t0 + duration);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch { /* audio is decorative; never break the game */ }
  }

  function noise(duration, volume, lowpass) {
    if (!ensure() || muted) return;
    try {
      const t0 = context.currentTime;
      const length = Math.max(1, Math.floor(context.sampleRate * duration));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = context.createBufferSource();
      src.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
    } catch { /* audio is decorative */ }
  }

  function setMuted(value) {
    muted = value;
    try { window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
    if (master !== null) master.gain.value = muted ? 0 : 0.35;
  }

  return {
    unlock,
    isMuted() { return muted; },
    toggleMuted() { setMuted(!muted); return muted; },
    jump() { tone(280, 620, 0.14, 'sine', 0.5); },
    flap() { tone(500, 760, 0.09, 'triangle', 0.35); noise(0.06, 0.12, 1800); },
    corn() { tone(880, 880, 0.07, 'sine', 0.4); setTimeout(() => tone(1318, 1318, 0.1, 'sine', 0.35), 60); },
    closeCall() { tone(1046, 1568, 0.12, 'triangle', 0.35); setTimeout(() => tone(1568, 1568, 0.09, 'triangle', 0.3), 80); },
    feather() { [784, 1046, 1318, 1568].forEach((f, i) => setTimeout(() => tone(f, f, 0.12, 'sine', 0.35), i * 70)); },
    hit() { noise(0.22, 0.6, 700); tone(160, 60, 0.25, 'sawtooth', 0.4); },
    clear() { tone(660, 660, 0.06, 'triangle', 0.2); },
    caught() { tone(392, 392, 0.16, 'triangle', 0.4); setTimeout(() => tone(311, 311, 0.16, 'triangle', 0.4), 150); setTimeout(() => tone(233, 180, 0.3, 'triangle', 0.4), 300); },
    escaped() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, f, 0.16, 'triangle', 0.4), i * 110));
    },
    click() { tone(700, 700, 0.05, 'square', 0.2); },
  };
}
