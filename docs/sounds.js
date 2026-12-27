// The sound of the roulette, made on the spot, so there is no sound file to load.

// One low thump, the same every time: a tone that drops from 175 to 58 Hz like a soft drum, with a short knock at the front.
// It is driven a little, because the overtones are what a phone or laptop speaker can play of a bass note
export function thump(rate) {
  const out = new Float32Array(Math.ceil(rate * 0.18));
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, left = (out.length - i) / rate;
    turn += 2 * Math.PI * (58 + 117 * Math.exp(-t / 0.02)) / rate;
    const body = Math.sin(turn) * Math.exp(-t / 0.045), knock = Math.sin(2 * Math.PI * 290 * t) * Math.exp(-t / 0.006) * 0.3;
    out[i] = Math.tanh(2.2 * (body + knock)) * 0.9 * Math.min(1, t / 0.002, left / 0.02); // no hard edges, so it does not tick
  }
  return out;
}

// Plays it in the page. Browsers allow sound only after a press, so wake() goes in the handler of one
export function player() {
  let ctx = null, sound = null, last = null;
  return {
    wake() {
      try {
        if (!ctx) { ctx = new AudioContext(); const d = thump(ctx.sampleRate); sound = ctx.createBuffer(1, d.length, ctx.sampleRate); sound.copyToChannel(d, 0); }
        if (ctx.state !== 'running') ctx.resume().catch(() => {});
      } catch { ctx = null; }
    },
    thump() {
      if (ctx?.state !== 'running') return;
      try {
        const now = ctx.currentTime, from = ctx.createBufferSource(), loud = ctx.createGain();
        last?.gain.setTargetAtTime(0, now, 0.004); // the one before makes way, so a fast wheel does not turn into a rumble
        from.buffer = sound; from.connect(loud).connect(ctx.destination); from.start(now); last = loud;
      } catch { /* no sound, and the wheel turns all the same */ }
    },
  };
}
