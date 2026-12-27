// The sounds of the roulette, made on the spot, so there are no sound files to load.
// Each one takes an AudioContext, where to play into, and when.

// A peg hitting the leather flap of a prize wheel: a short snap with a small wooden knock under it. `speed` from 0 to 1:
// a fast wheel clicks lighter and higher, a slow one fuller and lower
export function click(ctx, out, at, speed = 0) {
  const snap = ctx.createBufferSource(), band = ctx.createBiquadFilter(), loud = ctx.createGain();
  snap.buffer = noise(ctx); band.type = 'bandpass'; band.Q.value = 1.1; band.frequency.value = 2300 + 1100 * speed + Math.random() * 240;
  loud.gain.setValueAtTime(0.55 - 0.25 * speed, at); loud.gain.exponentialRampToValueAtTime(0.001, at + 0.022);
  snap.connect(band).connect(loud).connect(out); snap.start(at); snap.stop(at + 0.03);
  note(ctx, out, at, { from: 420 + 160 * speed, to: 190, length: 0.045, loud: 0.42 - 0.2 * speed, type: 'triangle' });
}

// The wheel comes to rest: a soft thud, then a bright chord that opens up
export function landing(ctx, out, at) {
  note(ctx, out, at, { from: 170, to: 62, length: 0.22, loud: 0.6 });
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { // C major, note by note
    note(ctx, out, at + 0.05 + i * 0.075, { from: f, to: f, length: 0.9 - i * 0.08, loud: 0.17 });
    note(ctx, out, at + 0.05 + i * 0.075, { from: f * 2, to: f * 2, length: 0.4, loud: 0.045 });
  });
}

function note(ctx, out, at, { from, to, length, loud, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, at); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + length);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g).connect(out); o.start(at); o.stop(at + length + 0.02);
}

const made = new WeakMap(); // one burst of noise for each context
function noise(ctx) {
  if (!made.has(ctx)) {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.03), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    made.set(ctx, b);
  }
  return made.get(ctx);
}

// Plays them in the page. Browsers allow sound only after a press, so wake() goes in the handler of one
export function player() {
  let ctx = null, out = null;
  const play = (fn) => (...more) => { if (ctx?.state === 'running') try { fn(ctx, out, ctx.currentTime, ...more); } catch { /* no sound, and the wheel turns all the same */ } };
  return {
    wake() {
      try {
        if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.7; out.connect(ctx.destination); }
        if (ctx.state !== 'running') ctx.resume().catch(() => {});
      } catch { ctx = null; }
    },
    click: play(click), landing: play(landing),
  };
}
