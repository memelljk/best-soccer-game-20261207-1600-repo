// audio.js — all sound is synthesised with WebAudio: no audio files, no
// network, nothing to load. A kick thump, a referee's whistle, a goal cheer.

export function createAudio() {
  const audio = { ctx: null, enabled: false };

  function ensure() {
    if (audio.ctx) return audio.ctx;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audio.ctx = new Ctor();
    } catch {
      return null;
    }
    return audio.ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, when = 0) {
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime + when;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(g).connect(ctx.destination);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    kick() { tone(110, 0.09, 'sine', 0.5); noise(0.05, 0.25); },
    pass() { tone(220, 0.06, 'triangle', 0.25); },
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i++) tone(2350, 0.28, 'square', 0.12, i * 0.35);
    },
    cheer() {
      noise(1.4, 0.4);
      tone(523, 0.5, 'triangle', 0.2);
      tone(659, 0.5, 'triangle', 0.2, 0.08);
      tone(784, 0.7, 'triangle', 0.22, 0.16);
    },
  };
}
