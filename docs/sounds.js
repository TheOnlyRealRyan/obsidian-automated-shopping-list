// The sounds of the roulette, made on the spot, so there are no sound files to load.

// The pegs. One low thump, the same every time: a tone that drops from 175 to 58 Hz like a soft drum, with a short knock at the front.
// It is driven a little, because the overtones are what a phone or laptop speaker can play of a bass note
export function thump(rate) {
  const out = new Float32Array(Math.ceil(rate * 0.1));
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, left = (out.length - i) / rate;
    turn += 2 * Math.PI * (58 + 117 * Math.exp(-t / 0.014)) / rate;
    const body = Math.sin(turn) * Math.exp(-t / 0.024), knock = Math.sin(2 * Math.PI * 290 * t) * Math.exp(-t / 0.006) * 0.3;
    out[i] = Math.tanh(2.2 * (body + knock)) * 0.8 * Math.min(1, t / 0.002, left / 0.02); // no hard edges, so it does not tick.
    // It is over before the next peg at full speed, so that no two run into each other and all sound alike
  }
  return out;
}

const SHARE = Array.from({ length: 10 }, (_, k) => 1 / Math.max(1, k) ** 1.15); // how much of each overtone brass has

// The celebration: a party popper as the confetti flies, then a brass fanfare, three quick notes and a held chord
export function fanfare(rate) {
  const out = new Float32Array(Math.ceil(rate * 2)), G = 392, chord = [130.81, 261.63, 392, 523.25, 659.25, 783.99];
  const brass = (from, length, f, loud) => { // the overtones come in after the attack and leave first, which is what makes it brass
    for (let i = 0, n = Math.round(length * rate), at = Math.round(from * rate); i < n && at + i < out.length; i++) {
      const t = i / rate, open = Math.min(1, t / 0.035) * (0.55 + 0.45 * Math.exp(-t / 0.3)), shake = t > 0.25 ? 0.0007 * Math.sin(2 * Math.PI * 5.5 * t) : 0;
      const turn = 2 * Math.PI * f * (t + shake), twice = 2 * Math.cos(turn), duller = open ** 0.6;
      let v = 0, one = Math.sin(turn), before = 0, loudness = 1; // each overtone follows from the two before it, which is much faster than working it out
      for (let k = 1; k <= 9; k++) { loudness *= duller; v += one * loudness * SHARE[k]; [one, before] = [twice * one - before, one]; }
      out[at + i] += v * loud * Math.min(1, t / 0.012) * Math.min(1, (length - t) / Math.min(0.5, length / 2)) ** 1.4;
    }
  };
  for (const at of [0.1, 0.22, 0.34]) { brass(at, 0.11, G, 0.2); brass(at, 0.11, G * 0.75, 0.13); }
  for (const f of chord) brass(0.48, 1.45, f, f < 200 ? 0.16 : 0.1);
  let seed = 7, low = 0; // the popper: a bang and the crackle of paper after it, the same every time
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bits = Array.from({ length: 26 }, () => 0.04 + luck() ** 1.6 * 0.8);
  for (let i = 0; i < rate; i++) {
    const t = i / rate, noise = luck() * 2 - 1;
    low += (noise - low) * 0.35;
    let v = low * Math.exp(-t / 0.03) * 0.8;
    if (t < 0.9) for (const b of bits) if (t >= b && t < b + 0.02) v += (noise - low) * Math.exp(-(t - b) / 0.003) * 0.13;
    out[i] += v * Math.min(1, t / 0.001);
  }
  thump(rate).forEach((v, i) => { out[i + Math.round(0.48 * rate)] += v * 0.45; }); // a drum under the chord
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.1) * 0.85;
  return out;
}

const RATE = 24000; // enough for these sounds, and half the work

// Plays them in the page. Browsers allow sound only after a press, so wake() goes in the handler of one
export function player() {
  let ctx = null, sounds = {}, out = null;
  const put = (name, when) => { const from = ctx.createBufferSource(); from.buffer = sounds[name]; from.connect(out); from.start(when); };
  const fresh = () => { out?.disconnect(); out = ctx.createGain(); out.connect(ctx.destination); };
  // The sound clock's time for a moment on the page's clock, counting what the sound needs to reach the speakers
  function clock(ms) {
    const heard = ctx.getOutputTimestamp?.();
    return heard?.performanceTime ? heard.contextTime + (ms - heard.performanceTime) / 1000 : ctx.currentTime + (ms - performance.now()) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0);
  }
  return {
    async wake() { // done when there is sound, or when waiting any longer would be noticed
      try {
        if (!ctx) {
          ctx = new AudioContext(); fresh();
          for (const [name, make] of Object.entries({ thump, fanfare })) { const d = make(RATE); sounds[name] = ctx.createBuffer(1, d.length, RATE); sounds[name].copyToChannel(d, 0); }
        }
        if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
      } catch { ctx = null; }
    },
    play(name) { if (ctx?.state === 'running') put(name, 0); },
    // Sounds at exact moments: [[name, milliseconds on the page's clock]]. The sound card keeps the time, whatever the page is doing
    queue(list) {
      if (ctx?.state !== 'running') return;
      fresh();
      for (const [name, ms] of list) { const when = clock(ms); if (when >= ctx.currentTime) put(name, when); }
    },
    hush() { if (ctx) fresh(); }, // drops everything still to come
  };
}
