// ===== SFX: every sound effect and all the music of Honeyroof, made in code with Web Audio (no audio files) =====
// SFX.init()                    once at the start: listens for taps (the first one starts the sound) and for the page being hidden
// SFX.unlock()                  from any touch, as often as you like. iPhones count a finger going up or a click, not one going down
// SFX.play(name, {n, w})        fire and forget. n = how many (squares, days, hives), w = 'A' or 'B', whose roof it is
// SFX.music('home'|'morning'|'noon'|'evening'|'over'|null)   changes over at the next bar line, never restarts
// SFX.on(bool)  SFX.musicOn(bool)   the two switches. Off is silent at once
// SFX.hold(bool)                silent at once and lets go of the audio session (the microphone is in use)
// SFX.pause(bool)               the page is hidden: silent, nothing is scheduled. The tune goes on from the phrase it was in
// SFX.names, SFX.moods, SFX.stats()
// for tests: SFX.render(what, seconds, {n, w, seed, raw}) -> Promise<{L, R, a, peak}>  what: 'plant', 'cat+music:noon', 'music:home>morning@12>noon@24'
//            SFX.score(mood, bars, seed), SFX.bank(name), SFX.tunes
// Nothing here throws, and nothing touches the audio hardware before the first unlock.
//
// How it is made: small instruments are worked out once, sample by sample, in BANK (a plucked string, a kalimba, a mallet, a cat …),
// so a note costs two nodes. An effect is a short recipe in FX; its loudness is levelled in LV (tests/sfx_check.py measures it).
// The music is one piece, written out below in TUNES and CHORDS. A mood is a way of playing it, so all moods share one bar counter.
const SFX = (() => {
  'use strict';
  const W = typeof window !== 'undefined' ? window : {}, DOC = typeof document !== 'undefined' ? document : null;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);          // MIDI note to Hz. Everything pitched belongs to G major
  const rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.floor(Math.random() * a.length)];
  const num = (v, d, lo, hi) => { v = v == null ? NaN : +v; return v === v ? Math.min(hi, Math.max(lo, v)) : d; };
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const ms = () => W.performance ? performance.now() : Date.now();
  const quiet = p => { try { if (p && p.catch) p.catch(() => {}); } catch (_) {} };
  const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function hash(...a){                                       // the same words always give the same number, 0 to 1
    let h = 2166136261; for (const c of a.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // ---------- the bank: instruments worked out sample by sample, each when it is first needed ----------
  const SR = 24000, TAU = Math.PI * 2;
  const blank = s => new Float32Array(Math.floor(s * SR));
  function done(a, lv, at, rel){                             // no offset, soft ends, and the loudest 40 ms brought to lv
    let m = 0; for (const x of a) m += x; m /= a.length; const n = a.length, A = Math.max(1, (at || .0008) * SR), R = (rel || .03) * SR, w = Math.floor(.04 * SR); let e = 0, top = 1e-9;
    for (let i = 0; i < n; i++){ a[i] = (a[i] - m) * Math.min(1, i / A, (n - 1 - i) / R); e += a[i] * a[i]; if (i >= w) e -= a[i - w] * a[i - w]; if (e > top) top = e; }
    const k = (lv || .25) / Math.sqrt(top / Math.min(n, w)); for (let i = 0; i < n; i++) a[i] *= k; return a;
  }
  function ring(a, f, g, t60, i0){                           // adds one mode of something that was struck
    if (f > SR * .45) return a; const w = TAU * f / SR, r = Math.pow(10, -3 / (t60 * SR)), c = 2 * r * Math.cos(w), rr = r * r; let y1 = g * Math.sin(w), y2 = 0;
    for (let i = i0 || 0; i < a.length; i++){ a[i] += y1; const y = c * y1 - rr * y2; y2 = y1; y1 = y; } return a;
  }
  function body(a, f, bw, g){                                // adds what a box tuned to f answers
    const r = Math.exp(-Math.PI * bw / SR), w = TAU * f / SR, c = 2 * r * Math.cos(w), k = g * (1 - r) * Math.sqrt(1 - 2 * r * Math.cos(2 * w) + r * r); let y1 = 0, y2 = 0;
    const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++){ const y = k * a[i] + c * y1 - r * r * y2; y2 = y1; y1 = y; o[i] = y; } for (let i = 0; i < a.length; i++) a[i] += o[i]; return a;
  }
  const lowp = (a, f) => { const k = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < a.length; i++) a[i] = y += k * (a[i] - y); return a; };
  const highp = (a, f) => { const k = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < a.length; i++){ y += k * (a[i] - y); a[i] -= y; } return a; };
  function puff(a, t, d, g, r, rise){ const i0 = Math.floor(t * SR), n = Math.floor(d * SR), u = Math.max(1, (rise == null ? .15 : rise) * n); for (let i = 0; i < n && i0 + i < a.length; i++) a[i0 + i] += (r() * 2 - 1) * g * Math.min(1, i / u) * Math.pow(1 - i / n, 2); }
  function string(m, T, o){                                  // a plucked string: a bent line running round and round, a little duller each time
    const f = hz(m), P = SR / f, S = o.damp, L = Math.floor(P - S - .2), d = P - S - L, C = (1 - d) / (1 + d), g = Math.pow(10, -3 / (f * o.t60)), a = blank(T), z = new Float32Array(L), r = seeded(m * 7 + 1), b = o.at;
    let q = 0; for (let i = 0; i < L; i++){ const x = (i + .5) / L; q += .4 * (r() * 2 - 1 - q); z[i] = (1 - o.edge) * ((x < b ? x / b : (1 - x) / (1 - b)) - .5) + o.edge * (x < b ? .5 : -.5 * b / (1 - b)) + .22 * q; }
    let p = 0, x1 = 0, ax = 0, ay = 0; for (let i = 0; i < a.length; i++){ const x = z[p]; a[i] = x; const y = g * ((1 - S) * x + S * x1); x1 = x; const v = C * y + ax - C * ay; ax = y; ay = v; z[p] = v; p = p + 1 === L ? 0 : p + 1; }
    return a;
  }
  // a line through points [time, value, time, value …], eased
  const along = (p, t) => { let i = 0; while (i + 2 < p.length && p[i + 2] <= t) i += 2; if (i + 2 >= p.length || t <= p[0]) return p[i + 1]; let x = (t - p[i]) / (p[i + 2] - p[i]); x = x * x * (3 - 2 * x); return p[i + 1] + (p[i + 3] - p[i + 1]) * x; };
  const SINE = new Float32Array(4097); for (let i = 0; i < 4097; i++) SINE[i] = Math.sin(TAU * i / 4096);
  function voice3(o){                                        // a small animal: f pitch, a loudness, F [path, width, level] of the mouth, tilt, purl [rate path, depth path], air
    const a = blank(o.T), H = o.H || 16, r = seeded(o.s || 3), g0 = new Float32Array(H + 1), g1 = new Float32Array(H + 1), B = 48; let ph = 0, pp = 0, wob = 0, f0 = along(o.f, 0), y = 0, A0 = 0;
    for (let i = 0; i < a.length; i += B){ const t = (i + B) / SR; wob += (r() - .5) * .5 - wob * .12; const f1 = along(o.f, t) * (1 + wob * .012); let A = along(o.a, t) * (1 + wob * .06); const tl = typeof o.tilt === 'number' ? o.tilt : along(o.tilt, t);
      if (o.purl){ pp += along(o.purl[0], t) * B / SR; A *= 1 - along(o.purl[1], t) * (.5 - .5 * Math.cos(TAU * pp)); }
      for (let h = 1; h <= H; h++){ const x = h * f1; let g = 0; for (const [p, bw, k] of o.F){ const c = (x - along(p, t)) / bw; g += k / (1 + c * c); } g1[h] = x > 9500 ? 0 : A * (g + .06) * Math.pow(h, -tl); }
      for (let j = 0; j < B && i + j < a.length; j++){ const u = j / B; ph += (f0 + (f1 - f0) * u) / SR; if (ph >= 1) ph -= 1; let s = 0; for (let h = 1; h <= H; h++) s += (g0[h] + (g1[h] - g0[h]) * u) * SINE[(ph * h % 1) * 4096 | 0]; y += .45 * (r() * 2 - 1 - y); a[i + j] = s + y * (o.air || 0) * (A0 + (A - A0) * u); }
      g0.set(g1); f0 = f1; A0 = A; }
    return a;
  }
  // The loudest partial is the second or third, not the lowest, and it moves as the mouth opens: that is what makes it a cat and not a whistle
  const MEW = [                                              // short, asking ones: closed mouth, open, nearly closed, and up at the end
    {T: .56, f: [0, 480, .1, 590, .24, 720, .4, 690, .56, 735], a: [0, 0, .05, .4, .11, .5, .2, 1, .34, .75, .46, .35, .56, 0], F: [[[0, 620, .2, 1430, .38, 1180, .56, 760], 380, 1], [[0, 1800, .2, 2850, .38, 2350, .56, 1700], 480, .6], [[0, 4300], 700, .2]], tilt: [0, 1.5, .1, 1.2, .21, .15, .36, .4, .56, 1.5]},
    {T: .48, f: [0, 560, .08, 680, .19, 830, .34, 770, .48, 700], a: [0, 0, .04, .4, .09, .55, .17, 1, .29, .7, .4, .3, .48, 0], F: [[[0, 680, .17, 1640, .32, 1300, .48, 800], 400, 1], [[0, 1900, .17, 3000, .32, 2450, .48, 1750], 480, .55], [[0, 4500], 700, .18]], tilt: [0, 1.5, .08, 1.1, .18, .15, .32, .45, .48, 1.6]},
    {T: .64, f: [0, 360, .1, 400, .2, 540, .32, 660, .48, 620, .64, 690], a: [0, 0, .03, .6, .15, .65, .28, 1, .42, .7, .54, .35, .64, 0], F: [[[0, 560, .16, 740, .3, 1330, .46, 1050, .64, 700], 360, 1], [[0, 1500, .3, 2600, .46, 2150, .64, 1600], 460, .6], [[0, 4100], 700, .18]], tilt: [0, 1.2, .17, .9, .3, .15, .46, .45, .64, 1.5], purl: [[0, 26], [0, .85, .14, .8, .22, 0]]},
  ];
  const TRILL = [                                            // the little rolled greeting: brrrp?
    {T: .36, f: [0, 330, .12, 390, .24, 530, .36, 700], a: [0, 0, .03, .8, .2, 1, .29, .7, .36, 0], F: [[[0, 700, .2, 900, .36, 1350], 340, 1], [[0, 1700, .36, 2500], 460, .5], [[0, 3900], 700, .14]], tilt: [0, .7, .2, .5, .3, .25, .36, .6], purl: [[0, 25, .3, 31], [0, .88, .18, .8, .28, 0]]},
    {T: .32, f: [0, 390, .1, 420, .2, 560, .32, 640], a: [0, 0, .03, .8, .17, 1, .25, .7, .32, 0], F: [[[0, 760, .18, 980, .32, 1250], 340, 1], [[0, 1800, .32, 2400], 460, .5], [[0, 4100], 700, .14]], tilt: [0, .7, .18, .5, .27, .3, .32, .7], purl: [[0, 28, .3, 33], [0, .88, .16, .75, .25, 0]]},
    {T: .46, f: [0, 300, .14, 360, .26, 440, .34, 560, .46, 760], a: [0, 0, .03, .7, .24, 1, .38, .7, .46, 0], F: [[[0, 640, .26, 850, .46, 1450], 330, 1], [[0, 1600, .46, 2600], 460, .5], [[0, 3800], 700, .14]], tilt: [0, .7, .26, .5, .38, .25, .46, .6], purl: [[0, 24, .4, 30], [0, .9, .24, .8, .36, 0]]},
  ];
  function purr(s, T){                                       // about 25 soft knocks a second, in on a breath and out on the next
    const a = blank(T), r = seeded(s); let t = .01, i = 0; while (t < T - .06){ const x = t / T, br = x < .44 ? Math.sin(Math.PI * x / .44) * .75 : Math.sin(Math.PI * Math.min(1, (x - .46) / .54)); if (br > .02) puff(a, t, .011, Math.pow(Math.max(0, br), .7) * (.8 + r() * .4), r, .3); t += (x < .44 ? 1 / 24.5 : 1 / 27) * (.97 + r() * .06); i++; }
    const o = blank(T); for (const [f, bw, g] of [[190, 90, 1], [330, 110, 1.3], [620, 170, 1.1], [1150, 300, .7], [2100, 500, .25]]){ const c = Float32Array.from(a); body(c, f, bw, 1); for (let j = 0; j < o.length; j++) o[j] += (c[j] - a[j]) * g; } return done(o, .2, .02, .08);
  }
  function leaves(s, T, k, lo, hi, shape){ const a = blank(T), r = seeded(s); for (let i = 0; i < k; i++){ const x = r(), t = x * (T - .03); puff(a, t, .004 + r() * .016, (.3 + r() * .7) * shape(x), r, .2); } return done(lowp(lowp(highp(a, lo), hi), hi), .2, .003, .04); }
  function chirps(T, list){ const a = blank(T); for (const [t, d, f0, f1, f2, g, fm] of list){ let ph = 0; const n = Math.floor(d * SR), i0 = Math.floor(t * SR); for (let i = 0; i < n && i0 + i < a.length; i++){ const x = i / n, f = x < .5 ? f0 + (f1 - f0) * x * 2 : f1 + (f2 - f1) * (x * 2 - 1); ph += TAU * (f + (fm ? fm * Math.sin(TAU * 38 * i / SR) : 0)) / SR; a[i0 + i] += g * Math.pow(Math.sin(Math.PI * Math.pow(x, .7)), 1.4) * (Math.sin(ph) + .06 * Math.sin(2 * ph)); } } return done(a, .2, .002, .01); }
  const BANK = {                                             // zones: one for every few notes, moved up or down from there
    gtr: {z: [52, 55, 58, 61, 64, 67, 70, 73, 76, 79, 82, 85, 88], make(m){ const a = string(m, m < 64 ? 1.9 : 1.6, {damp: .2, at: .22, edge: .5, t60: 2.6 - (m - 52) * .03}), r = seeded(m); puff(a, 0, .03, .16, r, .1); lowp(a, 6000); body(a, 112, 40, .5); body(a, 226, 60, .55); body(a, 415, 90, .35); return done(a, .25, .0012, .12); }},
    bas: {z: [43, 46, 49, 52, 55], make(m){ const a = string(m, 1.25, {damp: .42, at: .14, edge: .6, t60: 1.5}), r = seeded(m); puff(a, 0, .02, .2, r, .1); let k = 0; for (const x of a) k = Math.max(k, Math.abs(x)); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(2.4 * a[i] / k); body(a, 240, 90, .5); body(a, 520, 200, .4); return done(highp(lowp(a, 2600), 90), .25, .003, .15); }},      // the upper partials are what a phone can play
    kal: {z: [62, 66, 70, 74, 78, 82, 86, 90], make(m){ const f = hz(m), a = blank(1.5), r = seeded(m), T = 1.5 - (m - 62) * .02; ring(a, f, 1, T); ring(a, f * 1.004, .22, T * .7); ring(a, f * 2.01, .13, .4); ring(a, f * 3.03, .07, .22); ring(a, f * 5.93, .12, .07); ring(a, f * 9.1, .05, .03); const b = blank(.05); puff(b, 0, .022, .9, r, .1); lowp(b, 900); for (let i = 0; i < b.length; i++) a[i] += b[i]; ring(a, 310, .13, .06); return done(a, .25, .0016, .1); }},      // a tine on a wooden box
    mal: {z: [59, 63, 67, 71, 75, 79, 83, 87], make(m){ const f = hz(m), a = blank(.95), r = seeded(m); ring(a, f, 1, .95 - (m - 59) * .012); ring(a, f * 3.93, .24, .16); ring(a, f * 9.3, .06, .045); const b = blank(.04); puff(b, 0, .016, .8, r, .2); lowp(b, 700); for (let i = 0; i < b.length; i++) a[i] += b[i]; return done(a, .25, .003, .08); }},      // wood bar, yarn mallet
    bel: {z: [74, 79, 84, 89, 94], make(m){ const f = hz(m), a = blank(1.9); ring(a, f, 1, 1.7); ring(a, f * 1.003, .3, 1.5); ring(a, f * 2.71, .2, .55); ring(a, f * 5.1, .07, .16); return done(a, .25, .0015, .15); }},      // a small glass bell
    glp: {z: [67, 74, 81], make(m){ const f = hz(m), a = blank(.42); let ph = 0; for (let i = 0; i < a.length; i++){ const t = i / SR; ph += TAU * f * (1 - .38 * Math.exp(-t / .013) + .05 * Math.exp(-Math.pow((t - .075) / .02, 2))) / SR; a[i] = (Math.sin(ph) + .22 * Math.sin(2 * ph) + .06 * Math.sin(3 * ph)) * Math.min(1, t / .004) * (.75 * Math.exp(-t / .055) + .25 * Math.exp(-t / .13)); } return done(a, .25, .002, .06); }},      // a drop of honey: round, and closing upward
    wod0: {make(){ const a = blank(.16), r = seeded(1); ring(a, 540, 1, .09); ring(a, 1420, .5, .05); ring(a, 2630, .22, .03); puff(a, 0, .006, .5, r, .1); return done(a, .25, .0006, .02); }},
    wod1: {make(){ const a = blank(.2), r = seeded(2); ring(a, 390, 1, .13); ring(a, 1010, .5, .07); ring(a, 2240, .2, .035); puff(a, 0, .008, .5, r, .1); return done(a, .25, .0006, .02); }},
    cly0: {make(){ const a = blank(.3), r = seeded(3); ring(a, 720, .9, .2); ring(a, 1235, .7, .13); ring(a, 2090, .4, .08); ring(a, 3270, .16, .05); puff(a, 0, .005, .4, r, .1); return done(a, .25, .0006, .03); }},      // fired clay: a dull ring
    cly1: {make(){ const a = blank(.34), r = seeded(4); ring(a, 560, 1, .24); ring(a, 1010, .6, .16); ring(a, 1690, .4, .09); ring(a, 2860, .14, .05); puff(a, 0, .006, .4, r, .1); return done(a, .25, .0006, .03); }},
    soil: {make(){ const a = blank(.34), r = seeded(5); let ph = 0; for (let i = 0; i < a.length; i++){ const t = i / SR, f = 92 + 120 * Math.exp(-t / .018); ph += TAU * f / SR; a[i] = (Math.sin(ph) + .5 * Math.sin(2 * ph) + .22 * Math.sin(3 * ph)) * Math.exp(-t / .05); } const b = blank(.34); puff(b, 0, .07, 1.6, r, .05); for (let i = 0; i < 16; i++) puff(b, .02 + r() * .2, .008, .9 * r(), r, .2); lowp(b, 1100); for (let i = 0; i < a.length; i++) a[i] += b[i]; return done(highp(a, 70), .25, .0015, .05); }},      // a trowel of earth
    lf0: {make: () => leaves(11, .34, 34, 1700, 4600, x => Math.sin(Math.PI * Math.pow(x, .6)))},
    lf1: {make: () => leaves(12, .28, 26, 1500, 4200, x => 1 - x * .8)},
    lf2: {make: () => leaves(13, .3, 30, 1900, 4800, x => .2 + x)},
    lfs: {make: () => leaves(14, .07, 7, 1700, 4200, x => 1 - x * .6)},
    nib: {make(){ const a = blank(.3), r = seeded(15); for (const t0 of [0, .13]) for (let i = 0; i < 9; i++) puff(a, t0 + i * .006 + r() * .003, .006, 1 - i * .08, r, .1); highp(a, 900); lowp(a, 3800); body(a, 1700, 500, .8); return done(a, .22, .001, .03); }},      // teeth on a biscuit
    shk: {make(){ const a = blank(.11), r = seeded(16); puff(a, 0, .085, 1, r, .22); highp(a, 2300); lowp(a, 5200); lowp(a, 5600); return done(a, .2, .002, .02); }},
    brs: {make(){ const a = blank(.3), r = seeded(17); puff(a, 0, .28, 1, r, .4); highp(a, 1400); lowp(a, 4200); lowp(a, 4200); return done(a, .2, .004, .04); }},
    brd0: {make: () => chirps(.62, [[0, .12, 3500, 3150, 2600, 1], [.17, .11, 3650, 3300, 2700, .9], [.36, .2, 2500, 2950, 2750, .7]])},
    brd1: {make: () => chirps(.6, [0, 1, 2, 3, 4].map(i => [i * .085, .07, 2900 + i * 60, 3300 + i * 40, 2850, .6 + i * .1]).concat([[.45, .13, 3500, 2900, 2500, .8]]))},
    brd2: {make: () => chirps(.75, [[0, .26, 2250, 2400, 3050, .8], [.33, .1, 3300, 3050, 2800, 1], [.47, .22, 2700, 2550, 2300, .7, 90]])},
    brd3: {make: () => chirps(.34, [[0, .1, 2700, 3200, 3000, .8], [.15, .15, 3300, 2900, 2450, 1]])},
    crk: {make: () => chirps(.13, [0, 1, 2, 3].map(i => [i * .029, .021, 4150, 4200, 4120, .6 + i * .13]))},
    bee: {make: () => done(voice3({T: 1.9, s: 9, H: 14, f: [0, 196, .5, 205, 1, 216, 1.4, 200, 1.9, 186], a: [0, 0, .7, .8, 1, 1, 1.9, 0], F: [[[0, 420], 260, 1], [[0, 900], 420, .7], [[0, 1900], 600, .35]], tilt: .5, purl: [[0, 13], [0, .3]], air: .04}), .2, .05, .2)},
    pur0: {make: () => purr(21, 1.25)}, pur1: {make: () => purr(22, 1.05)},
  };
  MEW.forEach((o, i) => BANK['mew' + i] = {make: () => done(voice3(Object.assign({s: 30 + i, air: .1}, o)), .25, .004, .03)});
  TRILL.forEach((o, i) => BANK['trl' + i] = {make: () => done(voice3(Object.assign({s: 40 + i, air: .08}, o)), .25, .004, .03)});
  const raw = {}, bufs = {}; let late = 0;
  const zone = (name, m) => { const z = BANK[name].z; if (!z) return name; let b = z[0]; for (const x of z) if (Math.abs(x - m) <= Math.abs(b - m)) b = x; return name + '@' + b; };
  const wave = id => { if (raw[id]) return raw[id]; const [n, m] = id.split('@'); return raw[id] = BANK[n].make(+m); };
  function buffer(c, id){ if (bufs[id]) return bufs[id]; if (!raw[id]) late++; const a = wave(id), b = c.createBuffer(1, a.length, SR); b.getChannelData(0).set(a); delete raw[id]; return bufs[id] = b; }
  const every = () => { const o = []; for (const n of ['gtr', 'kal', 'bas', 'wod0', 'wod1', 'soil', 'lf0', 'lf1', 'lf2', 'lfs', 'cly0', 'cly1', 'mal', 'glp', 'bel']) for (const z of BANK[n].z || [null]) o.push(z ? n + '@' + z : n); for (const n in BANK) if (!BANK[n].z && !o.includes(n)) o.push(n); return o; };

  // ---------- one kit per context: buses, limiter, a small courtyard to ring in ----------
  let yard = null, guard = null;
  function courtyard(c){                                     // plaster walls close by, then a short tail that darkens
    if (yard && yard.sampleRate === c.sampleRate) return yard; const r = c.sampleRate, b = c.createBuffer(2, Math.floor(1.25 * r), r), q = seeded(77);
    for (let ch = 0; ch < 2; ch++){ const d = b.getChannelData(ch), n = d.length; let y = 0; for (let i = 0; i < n; i++){ const t = i / n; y += (.5 * Math.pow(1 - t, 2) + .07) * (q() * 2 - 1 - y); d[i] = .8 * y * Math.exp(-5.6 * t) * Math.min(1, i / (.012 * r)) * (1 - t); } for (const [t, g] of [[.011, .3], [.019, -.2], [.031, .16], [.043, -.1]]) d[Math.floor((t + ch * .0027) * r)] += g; }
    return yard = b;
  }
  function bend(){ if (guard) return guard; const n = 2049; guard = new Float32Array(n); for (let i = 0; i < n; i++){ const x = (i / (n - 1) * 2 - 1) * 2, v = Math.abs(x); guard[i] = Math.sign(x) * (v < .58 ? v : .58 + .28 * Math.tanh((v - .58) / .28)); } return guard; }      // the last stop: straight to .58, then bends, never past .86
  const MAKEUP = .78;                                        // undoes the gain a compressor adds by itself (measured by the test)
  const WAVES = {str: [1, .42, .3, .16, .12, .07, .05, .03], reed: [1, .62, .38, .3, .14, .15, .06, .05, .03]};
  function kit(c, plain, later){
    const g = v => { const n = c.createGain(); n.gain.value = v; return n; }, hp = f => { const n = c.createBiquadFilter(); n.type = 'highpass'; n.frequency.value = f; return n; };
    const K = {c, fx: g(1), mus: g(1), musWet: g(1), verb: g(1), ret: g(1), master: g(1), off: false, waves: {}}, conv = c.createConvolver(), wetCut = hp(260), low = hp(60);
    if (later) setTimeout(safe(() => { conv.buffer = courtyard(c); }), 70); else conv.buffer = courtyard(c); K.musWet.connect(K.verb); K.verb.connect(wetCut); wetCut.connect(conv); conv.connect(K.ret); K.ret.connect(K.master); K.fx.connect(K.master); K.mus.connect(K.master); K.master.connect(low);
    if (plain){ low.connect(c.destination); return K; }
    const comp = c.createDynamicsCompressor(), P = {threshold: -7, knee: 6, ratio: 12, attack: .003, release: .18}; for (const k in P) comp[k].value = P[k];
    const pre = g(.5 * MAKEUP), clip = c.createWaveShaper(); clip.curve = bend(); low.connect(comp); comp.connect(pre); pre.connect(clip); clip.connect(c.destination); return K;
  }

  // ---------- voices ----------
  let V = null;                                              // the voice being built (a recipe runs start to finish in one go)
  function voice(K, t, o){
    const c = K.c, v = {K, c, t, name: o.name || '', home: o.home, n: [], src: [], left: 0, dead: false, out: o.to};
    if (o.gain != null){ v.out = c.createGain(); v.out.gain.value = o.gain; v.out.connect(o.to || K.fx); v.n.push(v.out); if (o.wet){ const w = c.createGain(); w.gain.value = o.wet; v.out.connect(w); w.connect(K.verb); v.n.push(w); } }
    if (v.home) v.home.add(v); return v;
  }
  function free(v){ if (v.dead) return; v.dead = true; if (v.home) v.home.delete(v); for (const s of v.src){ s.onended = null; try { s.stop(); } catch (_) {} } for (const n of v.n) try { n.disconnect(); } catch (_) {} v.n = v.src = []; }
  function glide(p, to, t, tau){ const v = p.value; p.cancelScheduledValues(0); p.setValueAtTime(v, t); p.setTargetAtTime(to, t, tau); }      // from wherever it is now, so no jump
  function cutoff(v){ try { glide(v.out.gain, 0, v.c.currentTime, .004); } catch (_) {} if (v.home) v.home.delete(v); setTimeout(() => free(v), 40); }
  function build(v, fn, a){ V = v; try { fn(a || {}); } finally { V = null; } if (!v.left) free(v); return v; }
  const keep = n => { V.n.push(n); return n; };
  function start(s, t, end, off){ const v = V; v.src.push(s); v.n.push(s); v.left++; s.onended = () => { if (--v.left <= 0) free(v); }; off == null ? s.start(t) : s.start(t, off); if (end) s.stop(end); }
  function path(p, s, t){                                    // a value, or [from, to, seconds, to, seconds …] on exponential ramps
    const one = typeof s === 'number'; p.value = one ? s : s[0]; p.setValueAtTime(p.value, t); if (!one) for (let i = 1; i < s.length; i += 2){ t += s[i + 1]; p.exponentialRampToValueAtTime(s[i], t); }
  }
  function tail(head, o, t){                                 // filters in front of a gain, a pan behind it
    const c = V.c; let last = head; for (const [k, type] of [['bp', 'bandpass'], ['hp', 'highpass'], ['lp', 'lowpass']]) if (o[k]){ const f = keep(c.createBiquadFilter()); f.type = type; f.Q.value = o.q == null ? .7 : o.q; path(f.frequency, o[k], t); last.connect(f); last = f; }
    if (o.p && c.createStereoPanner){ const p = keep(c.createStereoPanner()); if (typeof o.p === 'number') p.pan.value = o.p; else { p.pan.value = o.p[0]; p.pan.setValueAtTime(o.p[0], t); p.pan.linearRampToValueAtTime(o.p[1], t + o.p[2]); } last.connect(p); last = p; } last.connect(V.out);
  }
  function S(name, o){                                       // a sound from the bank. m note, r speed, g level, d: damped after so long, a: a slower start
    const c = V.c, t = V.t + (o.t || 0), id = o.m == null ? name : zone(name, o.m), s = c.createBufferSource(), G = keep(c.createGain()), g = G.gain, a = o.a || 0, pk = o.g == null ? .3 : o.g; s.buffer = buffer(c, id);
    const r = (o.m == null ? 1 : Math.pow(2, (o.m - +id.split('@')[1]) / 12)) * (o.r || 1); s.playbackRate.value = r; if (o.to) s.playbackRate.setValueAtTime(r, t), s.playbackRate.exponentialRampToValueAtTime(r * o.to[0], t + o.to[1]);
    g.value = a ? 0 : pk; if (a){ g.setValueAtTime(0, t); g.linearRampToValueAtTime(pk, t + a); } let end = 0; const len = s.buffer.duration / (o.to ? Math.min(r, r * o.to[0]) : r);
    if (o.d && o.d + .3 < len){ g.setValueAtTime(pk, t + Math.max(a, o.d)); g.setTargetAtTime(0, t + Math.max(a, o.d), .05); end = t + Math.max(a, o.d) + .4; } s.connect(G); tail(G, o, t); start(s, t, end);
  }
  function T(o){                                             // a held tone: w wave, f pitch path, a rise, h hold, d fall, two: a pair ± cents apart, vib [Hz, cents]
    const c = V.c, K = V.K, t = V.t + (o.t || 0), G = keep(c.createGain()), g = G.gain, a = o.a || .004, h = o.h || 0, d = o.d || .1, end = t + a + h + d + .012;
    g.value = 0; g.setValueAtTime(0, t); g.linearRampToValueAtTime(o.g, t + a); if (h) g.setValueAtTime(o.g, t + a + h); g.exponentialRampToValueAtTime(o.g * .001, t + a + h + d); g.linearRampToValueAtTime(0, end - .004); tail(G, o, t);
    for (const ct of o.two ? [-o.two, o.two] : [0]){ const s = c.createOscillator(), H = WAVES[o.w]; if (H) s.setPeriodicWave(K.waves[o.w] = K.waves[o.w] || c.createPeriodicWave(new Float32Array(H.length + 1), new Float32Array([0, ...H]))); else s.type = o.w || 'sine'; path(s.frequency, o.f, t); if (ct) s.detune.value = ct;
      if (o.vib){ const l = c.createOscillator(), x = keep(c.createGain()); l.frequency.value = o.vib[0]; x.gain.value = o.vib[1]; l.connect(x); x.connect(s.detune); start(l, t, end); } s.connect(G); start(s, t, end); }
  }
  let hiss = null;
  function N(o){                                             // moving air: noise through a filter that travels
    const c = V.c, t = V.t + (o.t || 0), s = c.createBufferSource(), G = keep(c.createGain()), g = G.gain, end = t + o.a + (o.h || 0) + o.d + .01; if (!hiss){ hiss = c.createBuffer(1, SR * 2, SR); const w = hiss.getChannelData(0), r = seeded(7); for (let i = 0; i < w.length; i++) w[i] = r() * 2 - 1; }
    g.value = 0; g.setValueAtTime(0, t); g.linearRampToValueAtTime(o.g, t + o.a); g.setValueAtTime(o.g, t + o.a + (o.h || 0)); g.exponentialRampToValueAtTime(o.g * .001, end - .006); g.linearRampToValueAtTime(0, end - .002); s.buffer = hiss; s.loop = true; tail(G, o, t); s.connect(G); start(s, t, end, rnd(0, 1.9));
  }

  // ---------- the effects ----------
  const j = (x, k) => x * rnd(1 - (k || .03), 1 + (k || .03));      // never quite the same twice
  const wood = (t, r, g, o) => S(any(['wod0', 'wod1']), Object.assign({t, r: j(r), g: j(g, .1)}, o));
  const clay = (t, r, g, o) => S(any(['cly0', 'cly1']), Object.assign({t, r: j(r, .04), g: j(g, .1)}, o));
  const leaf = (t, r, g, o) => S(any(['lf0', 'lf1', 'lf2']), Object.assign({t, r: j(r, .06), g: j(g, .12)}, o));
  const strum = (t, ns, g, gap, o) => ns.forEach((m, i) => S('gtr', Object.assign({t: t + i * gap, m, r: j(1, .0012), g: g * j(1 - i * .04, .06), p: (i - 1.5) * .12}, o)));
  const breeze = (t, a, d, g, f, p) => N({t, a, d, g, bp: f, q: .6, p});
  // chord notes going up from lo: what plant, harvest and the rest climb on, so that they sit in the music
  const tones = ch => { const pcs = [...new Set(ch.v.map(m => m % 12))], b = ch.b % 12; if (!pcs.some(p => (p - b + 12) % 12 === 11 || (p - b + 12) % 12 === 1 || p === b)) pcs.push(b); return pcs; };
  const climb = (ch, lo, n) => { const pcs = tones(ch), o = []; for (let m = lo; o.length < n && m < 110; m++) if (pcs.includes(m % 12)) o.push(m); return o; };
  let chordAt = () => CH.G;                                  // the harmony at a moment, from the music that is playing
  const own2 = w => w === 'B' ? {i: 'mal', p: .16} : {i: 'kal', p: -.16};      // each neighbour has an instrument: A the kalimba, B the mallets

  // [level, how much of it goes to the courtyard]
  const LV = {
    tap: [1.48, .02], no: [1.87, .04], open: [1.45, .06], close: [1.67, .06], lift: [1.38, .05], turnbed: [1.5, .04], flip: [1.36, .05], step: [1.03, 0], fit: [1.63, .12], plant: [2.13, .16], pot: [1.59, .12], rest: [1.58, .2], walk: [2.05, .08],
    harvest: [1.98, .16], jar: [1.94, .16], treat: [1.22, .1], cat: [1.4, .12], gift: [1.95, .18], wish: [2.2, .34], turn: [1.39, .24], join: [1.69, .2], undo: [1.47, .06], win: [1.45, .28], lose: [2.05, .28], draw: [1.74, .26],
  };
  const BIG = {win: 3.2, lose: 3, draw: 2.4};                // the music steps back for these (seconds)
  const FX = {
    tap(){ S('wod0', {r: j(1.55, .05), g: .3}); S('lfs', {r: j(1.2), g: .05}); },
    no(){ S('mal', {m: 64, r: j(1), g: .26, d: .07, lp: 1500}); wood(0, .72, .16); S('mal', {t: .13, m: 60, r: j(1), g: .28, d: .1, lp: 1300}); wood(.13, .62, .18); },
    open(){ leaf(0, 1.15, .16); S('mal', {t: .02, m: 74, r: j(1, .002), g: .14, d: .1}); S('mal', {t: .09, m: 79, r: j(1, .002), g: .17, d: .2}); },
    close(){ leaf(0, .95, .14); S('mal', {t: .01, m: 79, r: j(1, .002), g: .13, d: .1}); S('mal', {t: .08, m: 74, r: j(1, .002), g: .15, d: .16}); },
    lift(){ wood(0, .9, .2); leaf(.015, 1.1, .2, {a: .02}); S('gtr', {t: .03, m: any([74, 76, 79]), r: j(.94), to: [1.06, .05], g: .15, d: .12}); },      // off the stall, leaves trembling
    turnbed(){ wood(0, .95, .22); wood(.05, 1.22, .3); S('lfs', {t: .02, r: j(1), g: .1}); },
    flip(){ S('lf2', {r: j(1.6), g: .12, a: .01}); wood(.075, .74, .34); clay(.08, .8, .08); wood(.115, 1.05, .16); },
    step(){ S(any(['wod0', 'wod1']), {r: j(1.9, .1), g: j(.2, .14), a: .0015, d: .02, lp: 2600}); },
    fit(){ const [a, b] = any([[74, 79], [71, 74], [74, 78], [76, 79]].filter(x => x.every(m => tones(chordAt(V.t)).includes(m % 12)))) || [74, 79]; S('kal', {m: a, r: j(1, .002), g: .17, d: .16}); S('kal', {t: .085, m: b, r: j(1, .002), g: .24, d: .4}); },
    plant({n = 4, w}){                                       // earth, then leaves, then the bed comes into flower: a note for each square and two more
      n = Math.round(num(n, 4, 1, 9)); const {i, p} = own2(w), k = n + 2, gap = .082 - k * .0022, t0 = .13;
      S('soil', {r: j(1.12, .06), g: .22}); wood(.02, .72, .15); wood(.03, .95, .08); leaf(.05, .95, .3, {p: -p}); leaf(.17, 1.15, .17, {p});
      let m = any([60, 62]); for (let q = 0; q < k; q++){ const t = t0 + q * gap + rnd(-.004, .004), last = q === k - 1; m = climb(chordAt(V.t + t), m + 1, 1)[0]; S(i, {t, m, r: j(1, .0015), g: (.2 + .11 * q / k) * j(1, .08) * (last ? 1.15 : 1), p: p + (q % 2 ? .12 : -.12)}); if (q % 2) S('gtr', {t: t + .004, m, r: j(1, .0015), g: .11, d: .3, p}); S('lfs', {t: t - .008, r: j(1.1, .15), g: .045, p}); }
      S('bel', {t: t0 + k * gap, m: climb(chordAt(V.t + t0 + k * gap), m + 1, 1)[0], g: .055, p}); },
    pot({w}){ const {i, p} = own2(w); clay(0, .86, .34); wood(.004, .7, .12); S('soil', {t: .05, r: j(1.35, .05), g: .2}); S('lfs', {t: .1, r: j(1), g: .12}); climb(chordAt(V.t + .2), any([67, 69, 71]), 2).forEach((m, q) => S(i, {t: .17 + q * .1, m, r: j(1, .002), g: .2 + q * .05, p})); },
    rest({n = 3}){                                           // a breath of wind, a lazy strum, and a drop of honey for each day
      const ch = chordAt(V.t + .2), k = Math.round(num(n, 3, 1, 6)); breeze(0, .35, .75, .3, [420, 1000, .4, 480, .7], .2); strum(.06, [...climb(ch, 55, 2), ...climb(ch, 63, 3)].filter((m, i, a) => a.indexOf(m) === i).sort((a, b) => a - b), .2, .05, {d: 1}); climb(ch, 72, k).forEach((m, q) => S('glp', {t: .42 + q * .11, m, r: j(1, .004), g: .15 + q * .012, p: q % 2 ? .2 : -.2})); },
    walk({n = 4}){ const k = Math.round(num(n, 4, 2, 7)), gap = Math.min(.17, .85 / k); for (let q = 0; q < k; q++){ const t = Math.max(0, q * gap + rnd(-.008, .008)), s = q % 2; clay(t, s ? 1.02 : .9, .26, {p: s ? .14 : -.14}); S('soil', {t: t + .014, r: j(s ? 1.9 : 1.75, .04), g: .24}); S('lfs', {t: t + .02, r: j(.95), g: .1}); } },      // sandals on roof tiles
    harvest({n = 3, w}){                                     // so many drops of honey, warm and round, and a bee that minds
      const k = Math.round(num(n, 3, 1, 8)), {p} = own2(w), gap = k > 5 ? .1 : .13; S('bee', {r: j(1.05), g: .05, d: .5 + k * gap, a: .08, p: [p - .3, p + .3, 1]});
      climb(chordAt(V.t + .3), any([64, 66, 67]), k).forEach((m, q) => { const t = .03 + q * gap; S('glp', {t, m, r: j(1, .004), g: .34 + q * .008, p: p + (q % 2 ? .1 : -.1)}); S('kal', {t: t + .012, m, r: j(1, .002), g: .06, d: .3, p}); }); },
    jar(){ T({f: [260, 620, .035], a: .003, d: .05, g: .3}); wood(0, .8, .12); S('cly0', {t: .1, r: j(2.05), g: .1}); S('bel', {t: .1, m: 91, r: j(1, .004), g: .07, d: .25}); climb(chordAt(V.t + .3), 67, 4).forEach((m, q) => S('glp', {t: .22 + q * .115, m, r: j(1, .004), g: .26 + q * .015})); },      // the cork, the glass, then four drops
    treat(){ S('nib', {r: j(1.05, .06), g: .16}); S(any(['trl0', 'trl1', 'trl2']), {t: .3, r: j(1, .04), g: .3}); },
    cat(){ if (Math.random() < .36){ S(any(['pur0', 'pur1']), {r: j(1, .04), g: .3}); S(any(['trl0', 'trl1']), {t: .02, r: j(.96, .04), g: .2}); } else S(any(['mew0', 'mew1', 'mew2']), {r: j(1, .05), g: .3}); },
    gift(){ wood(0, .8, .2); wood(.13, .84, .22); const ns = climb(chordAt(V.t + .4), any([67, 69, 71]), 4); ns.forEach((m, q) => S('kal', {t: .32 + q * .085, m, r: j(1, .002), g: .2 + q * .02, p: (q - 1.5) * .15})); S('bel', {t: .32 + 3 * .085, m: ns[3], g: .11}); leaf(.3, 1.2, .1); },      // two knocks at the door, and something for you
    wish(){ const ns = climb(chordAt(V.t + .3), any([71, 72]), 7); ns.forEach((m, q) => { S(q % 2 ? 'bel' : 'kal', {t: q * .06, m, r: j(1, .002), g: .15 + q * .012, p: (q % 2 ? .3 : -.3)}); }); S('bel', {t: .46, m: ns[6], g: .15}); S('kal', {t: .46, m: ns[4], g: .16}); S('bel', {t: .6, m: ns[5], g: .07, p: .3}); leaf(.05, 1.3, .08, {a: .05}); },
    turn(){ wood(0, 1.1, .1); S('kal', {m: 79, r: j(1, .001), g: .26}); S('bel', {m: 79, g: .13, p: -.12}); S('kal', {t: .17, m: 86, r: j(1, .001), g: .3}); S('bel', {t: .17, m: 86, g: .19, p: .12}); S('gtr', {t: .17, m: 74, g: .12}); S('gtr', {t: .19, m: 71, g: .1}); },      // the tune's own first leap, G up to D
    join(){ wood(0, 1.3, .26); S('cly0', {t: .012, r: 1.9, g: .12}); clay(.16, .95, .26); clay(.32, 1.05, .26); [[.5, 67], [.62, 74], [.76, 71]].forEach(([t, m], q) => { S('gtr', {t, m, g: .3 + q * .04, d: .75, p: -.1}); S('kal', {t: t + .006, m: m + 12, g: .15 + q * .03, p: .15}); }); },      // the gate, two steps, hello
    undo(){ S('lf2', {r: j(1.35), g: .15, a: .02}); S('gtr', {t: .05, m: 79, r: j(1, .002), g: .17, d: .09}); S('gtr', {t: .13, m: 74, r: j(1, .002), g: .19, d: .22}); wood(.15, .85, .12); },
    win(){                                                   // the tune's first bar, up on the roof ridge, then home with every bell in town
      strum(0, [55, 59, 62, 67], .18, .022); strum(.62, [52, 59, 64, 67], .2, .016); strum(1.02, [50, 57, 60, 66], .2, .014); strum(1.42, [55, 62, 67, 71, 74], .21, .026);
      for (const [t, m, g] of [[0, 79, 1], [.2, 86, .95], [.3, 84, .85], [.5, 81, .8], [.62, 83, 1], [1.02, 81, .9], [1.17, 84, .9], [1.32, 90, .8]]){ S('kal', {t, m, g: .24 * g}); S('mal', {t: t + .004, m: m - 12, g: .13 * g}); }
      S('kal', {t: 1.42, m: 91, g: .24}); S('bel', {t: 1.42, m: 91, g: .15}); S('bas', {t: 1.43, m: 43, g: .2}); S('bas', {m: 43 + 12, g: .16, d: .5}); [79, 81, 83, 86, 88, 91, 95].forEach((m, q) => S('bel', {t: 1.6 + q * .085, m, g: .1 - q * .006, p: q % 2 ? .35 : -.35})); leaf(1.4, 1.1, .16); leaf(1.6, 1.3, .1);
      for (const m of [59, 62, 67, 71]) T({t: 1.42, w: 'str', two: 5, f: hz(m), a: .12, h: .7, d: 1.2, g: .035, lp: 1500}); S('trl0', {t: 2.35, g: .1, p: .25}); },
    lose(){                                                  // a warm hand on the shoulder, and the cat sits down beside you
      strum(0, [48, 55, 59, 64], .2, .04); strum(.72, [47, 55, 62, 67], .18, .04); strum(1.3, [45, 55, 60, 64], .17, .04); strum(1.86, [43, 55, 59, 62, 69], .2, .055, {d: 1.2});
      for (const [t, m, g] of [[.08, 76, 1], [.44, 74, .8], [.8, 71, .9], [1.36, 72, .85], [1.6, 69, .75], [2, 71, 1]]){ S('gtr', {t, m, g: .25 * g, p: -.08, d: 1.2}); S('kal', {t: t + .006, m, g: .07 * g, p: .1}); }
      for (const [t, ms, h] of [[0, [59, 64, 67], .5], [.72, [59, 62, 67], .45], [1.3, [60, 64, 67], .4], [1.86, [59, 62, 67], .6]]) for (const m of ms) T({t, w: 'str', two: 5, f: hz(m), a: .14, h, d: t > 1.5 ? .95 : .35, g: .03, lp: 1200}); S('pur1', {t: 2, g: .13, p: .15}); },
    draw(){                                                  // one says it, the other says it back, both say it together, and the cups touch
      for (const [t, m] of [[0, 74], [.17, 71]]) S('kal', {t, m, g: .26, p: -.3}); for (const [t, m] of [[.42, 74], [.59, 71]]) S('mal', {t, m, g: .28, p: .3}); strum(0, [55, 62], .13, .02); strum(.42, [52, 59], .13, .02); strum(.86, [48, 55, 60, 64], .17, .02);
      for (const [t, a, b] of [[.86, 76, 72], [1.04, 79, 76], [1.26, 74, 71]]){ S('kal', {t, m: a, g: .23, p: -.25}); S('mal', {t: t + .004, m: b, g: .23, p: .25}); } strum(1.26, [43, 55, 59, 62, 67], .19, .025, {d: 1.4}); for (const m of [59, 62, 67]) T({t: 1.26, w: 'str', two: 5, f: hz(m), a: .1, h: .4, d: .9, g: .032, lp: 1300});
      S('cly0', {t: 1.78, r: 2.1, g: .11, p: -.1}); S('bel', {t: 1.78, m: 91, g: .06, p: -.1}); S('cly1', {t: 1.83, r: 2.5, g: .08, p: .1}); S('bel', {t: 1.83, m: 86, g: .06, p: .1}); },
  };
  const names = Object.keys(LV);

  // ---------- the piece ----------
  // G major, four beats to the bar. The hook is in the first bar of A: up a fifth, a step back, a third down and a step up, leaning across
  // the middle of the bar. A asks and stays open, a asks and comes home, B turns the hook upside down, C is the shady side of the street,
  // D is the cat crossing the square, E runs along the washing lines, V is A again with more to say.
  const CH = {};                                             // name: bass, then four notes above it, placed so that each moves to the next by a step or stays
  for (const [n, b, ...v] of [['G', 55, 59, 62, 67, 69], ['Gl', 43, 59, 62, 67, 69], ['D/F#', 54, 57, 62, 64, 69], ['Em7', 52, 59, 62, 64, 67], ['Cmaj9', 48, 55, 59, 62, 64], ['C69', 48, 55, 60, 62, 64], ['G/B', 47, 55, 62, 64, 67], ['Am7', 45, 55, 60, 64, 67], ['D7sus', 50, 57, 60, 62, 67], ['D7', 50, 57, 60, 62, 66],
    ['Bm7', 47, 57, 62, 66, 69], ['Cm6', 48, 55, 60, 63, 69], ['A7', 49, 55, 61, 64, 69], ['Fmaj9', 53, 57, 60, 64, 67], ['C/E', 52, 55, 60, 62, 67], ['G/D', 50, 59, 62, 67, 69], ['G7', 55, 59, 62, 65, 69], ['D', 50, 57, 62, 66, 69]]) CH[n] = {n, b, v};
  const CHORDS = {                                           // eight bars each; a comma: two chords in the bar
    A: 'G D/F# Em7 Cmaj9 G/B Am7 D7sus D7', a: 'G D/F# Em7 Cmaj9 G/B C69 Am7,D7 Gl', B: 'Em7 Bm7 C69 G/B Am7 Bm7 C69 D7sus,D7', C: 'Cmaj9 Cm6 G/B Em7 A7 Am7 D7sus D7',
    D: 'G Fmaj9 C/E G/D G7 Fmaj9 C/E Am7,D7', E: 'Cmaj9 D Bm7 Em7 C69 D G/B D7sus', V: 'G D/F# Em7 Cmaj9 G/B C69 Am7,D7 Gl',
  };
  const TUNES = {                                            // note and beats, - is a rest; a bar line between two-bar phrases of eight beats
    A: 'G4 1 D5 .5 C5 1 A4 .5 B4 2 A4 .5 F#4 .5 A4 1.5 - .5 | B4 1 G5 .5 E5 1 D5 .5 E5 2 D5 .5 A4 .5 B4 1.5 - .5 | G4 1 D5 .5 G5 1 F#5 .5 E5 2 C5 .5 E5 .5 D5 1 C5 .5 B4 .5 | A4 1 C5 .5 E5 1 C5 .5 D5 3 - 2',
    a: 'G4 1 D5 .5 C5 1 A4 .5 B4 2 A4 .5 F#4 .5 A4 1.5 - .5 | B4 1 G5 .5 E5 1 D5 .5 E5 2 G5 .5 E5 .5 B4 1.5 - .5 | G4 1 D5 .5 G5 1 F#5 .5 E5 2 D5 .5 C5 .5 E5 1 D5 .5 C5 .5 | C5 1 B4 .5 A4 1 F#4 .5 A4 1 G4 3 - 1',
    B: 'B5 1 E5 .5 F#5 1 A5 .5 G5 1 F#5 2 D5 1.5 - .5 | G5 1 C5 .5 D5 1 F#5 .5 E5 1 D5 2 B4 1.5 - .5 | C5 1 E5 .5 D5 1 C5 .5 E5 1 D5 1 F#5 .5 E5 1 D5 .5 F#5 1 | E5 1 G5 .5 A5 1 G5 .5 E5 1 G5 2 F#5 1 - 1',
    C: 'E5 3 G5 1 Eb5 3 D5 1 | D5 2 B4 2 G4 1 B4 1 E5 2 | C#5 2 E5 1 A5 1 G5 2 E5 1 C5 1 | D5 2 E5 1 C5 1 A4 1.5 C5 .5 F#4 1 - 1',
    D: '- 1 D5 .5 C5 1 A4 .5 B4 1 - 1 C5 .5 E5 1 C5 .5 A4 1 | - 1 G4 .5 C5 1 D5 .5 E5 1 D5 2.5 - 1.5 | - 1 D5 .5 G5 1 F5 .5 D5 1 - 1 C5 .5 G5 1 E5 .5 C5 1 | E5 1.5 D5 .5 C5 2 B4 1 A4 2 - 1',
    E: '- .5 E5 .5 G5 .5 B5 1.5 A5 .5 G5 .5 F#5 1.5 D5 2 - .5 | - .5 D5 .5 F#5 .5 A5 1.5 G5 .5 F#5 .5 E5 1.5 B4 2 - .5 | - .5 E5 .5 G5 .5 B5 1 C6 .5 B5 1 A5 1 F#5 1 D5 1 E5 .5 F#5 .5 | G5 1.5 D5 1.5 B4 1 A4 1 C5 1 D5 1 - 1',
    V: 'G4 .5 B4 .5 D5 .5 C5 1 A4 .5 B4 1 D5 .5 B4 .5 A4 .5 F#4 .5 A4 1.5 - .5 | B4 .5 E5 .5 G5 .5 E5 1 D5 .5 E5 1 G5 .5 E5 .5 D5 .5 A4 .5 B4 1.5 - .5 | D5 .5 G5 .5 B5 .5 A5 1 F#5 .5 G5 1 E5 .5 G5 .5 E5 .5 D5 .5 C5 1 D5 1 | C5 .5 E5 .5 D5 .5 C5 1 A4 .5 F#4 .5 A4 .5 G4 3 - 1',
  };
  const ORDER = {main: 'AaBVDCEaBADVCBEa'.split(''), over: 'aCAVBE'.split('')};
  const PC = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}, midi = s => PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12 * (+s.slice(-1) + 1);
  const PHR = {}, BAR = {};
  for (const s in TUNES){ PHR[s] = TUNES[s].split('|').map(p => { const w = p.trim().split(/\s+/), o = []; let t = 0; for (let i = 0; i < w.length; i += 2){ if (w[i] !== '-') o.push({t, m: midi(w[i]), d: +w[i + 1]}); t += +w[i + 1]; } o.beats = t; return o; }); BAR[s] = CHORDS[s].split(' ').map(x => x.split(',').map(n => CH[n])); }
  const inBar = (s, b, t) => { const c = BAR[s][b]; return c.length > 1 && t >= 2 - 1e-6 ? c[1] : c[0]; };
  const scale = ch => { const v = new Set([...ch.v, ch.b].map(m => m % 12)); return [7, 9, 11, 0, 2, 4, 6].map(p => !v.has(p) && (v.has((p + 1) % 12) && ![7, 9, 11, 0, 2, 4, 6].includes((p + 1) % 12)) ? p + 1 : !v.has(p) && v.has((p + 11) % 12) && ![7, 9, 11, 0, 2, 4, 6].includes((p + 11) % 12) ? p - 1 : p); };      // G major, bent where the chord bends it
  const stepFrom = (m, dir, ch) => { const s = scale(ch); let x = m + dir; while (!s.includes(x % 12)) x += dir; return x; };

  const BEAT = .72, BARS = BEAT * 4;                         // 83 to the minute
  // how each mood plays it. sw: where the second eighth falls, half is even
  const MOOD = {
    home: {level: 0.501, sw: .56}, morning: {level: 0.621, sw: .54}, noon: {level: 0.516, sw: .635}, evening: {level: 0.44, sw: .53}, over: {level: 0.553, sw: .53},
  };
  // the players: [pan, courtyard]
  const DESK = {gtr: [-.2, .2], kal: [.26, .28], mal: [.16, .2], reed: [.08, .34], bel: [.3, .42], acc: [-.32, .16], bas: [0, .03], pad: [0, .3], shk: [.34, .05], nat: [0, .45]};
  // broken chords: beat, which chord note (0 low to 3 high), how hard
  const PICK = {
    home: [[[.5, 0, .7], [1, 1, .8], [1.5, 2, .7], [2, 1, .9], [2.5, 3, .7], [3, 2, .8], [3.5, 1, .6]], [[1, 0, .8], [1, 2, .8], [1.5, 3, .6], [2.5, 1, .7], [3, 0, .8], [3, 2, .8]], [[.5, 0, .7], [1, 1, .7], [1.5, 2, .8], [2, 3, .9], [3, 2, .7], [3.5, 1, .6]], [[0, 0, .8], [1, 1, .7], [1.5, 2, .7], [2.5, 3, .8], [3, 1, .7]]],
    morning: [[[0, 0, .8], [1.5, 2, .7], [2, 3, .8]], [[0, 0, .8], [1, 1, .7], [2.5, 3, .7]], [[.5, 1, .7], [2, 2, .8], [3.5, 3, .6]], [[0, 1, .7], [2, 0, .7], [2.5, 2, .7], [3, 3, .7]], [[0, 0, .9], [.5, 2, .6]]],
    evening: [[[0, 0, .8], [1, 1, .7], [2, 2, .8], [3, 3, .7]], [[1, 1, .7], [2, 3, .7], [3, 2, .7]], [[0, 0, .8], [2, 2, .8], [2.5, 3, .6]], [[1, 0, .7], [1.5, 2, .7], [3, 3, .7]], [[0, 1, .7], [1.5, 3, .7], [2.5, 2, .7]], [[.5, 0, .7], [1, 1, .7], [2, 3, .8], [3.5, 2, .6]]],
    over: [[[.5, 0, .7], [1, 1, .7], [1.5, 2, .8], [2.5, 3, .7]], [[1, 1, .7], [2, 2, .8], [3, 3, .6]], [[.5, 1, .7], [1.5, 3, .7], [2.5, 2, .7], [3, 1, .6]]],
  };
  const COMP = [[[1, 1], [3, 1]], [[1, 1], [2.5, .7]], [[.5, .7], [1, .9], [3, 1]], [[1, 1], [3, .9], [3.5, .6]], [[1.5, .9], [3, 1]]];      // where the noon guitar chops
  const ANSWER = [[[0, 0], [.5, 1], [1, 2]], [[0, 2], [.5, 1], [1, 0]], [[0, 1], [.5, 2], [1, 1]], [[0, 0], [1, 2]], [[0, 1], [.5, 0], [1.5, 2]]];
  // One bar as a list of notes. It depends only on what is passed in, so the player, the tests and the printed score all see the same thing.
  // at: {s section, b bar in it, k how many sections have gone by, then: the bar that follows {s, b}}, seed
  function compose(mood, at, seed){
    const {s, b, k} = at, M = MOOD[mood], R = (...w) => hash(seed, k, mood, ...w), pick = (a, ...w) => a[Math.floor(R(...w) * a.length)], ev = [], ph = b >> 1, off = (b & 1) * 4, ch = t => inBar(s, b, t), chP = t => inBar(s, b - (b & 1) + (t >= 4 ? 1 : 0), t % 4);
    const swing = t => { const i = Math.floor(t + 1e-6), f = t - i; return i + (f < .5 ? f * 2 * M.sw : M.sw + (f - .5) * 2 * (1 - M.sw)); };
    const fits = (m, c) => tones(c).includes(m % 12) && ![...c.v, c.b].some(y => Math.abs(y - m) % 12 === 1);
    const arch = .88 + .2 * Math.sin(Math.PI * ((b % 4) + .5) / 4);      // every four bars swell and settle
    const add = (i, t, m, beats, g, x) => ev.push(Object.assign({i, t: Math.max(0, swing(t) + (R('h', i, b, t, m) - .5) * .018), m, d: beats * BEAT, g: g * (.93 + .14 * R('v', i, b, t, m))}, x));

    // -- the tune: the two-bar phrase this bar is in, and what is done with it this time
    const P = PHR[s][ph], tune = P.map(x => Object.assign({}, x)), last = tune[tune.length - 1]; let who, oct = 0, how = R('how', ph), rest = false, thin = false, both = false;
    if (mood === 'home'){ who = (ph + k) % 2 ? 'kal' : 'gtr'; both = ph === 3; }
    else if (mood === 'morning'){ who = (k + (ph >> 1)) % 2 ? 'gtr' : 'kal'; thin = how < .62 && ph !== 0; rest = ph !== 0 && ph !== 3 && R('rest', ph) < .42; }
    else if (mood === 'noon'){ who = [['mal', 'gtr'], ['gtr', 'mal'], ['kal', 'mal']][k % 3][ph & 1]; both = ph === 3 && k % 2 === 1; rest = k % 4 === 3 && (ph === 1 || ph === 2) && R('rest', ph) < .5; }
    else if (mood === 'evening'){ const high = 'BE'.includes(s); who = high || s === 'C' ? 'reed' : s === 'D' ? 'kal' : (ph + k) % 2 ? 'reed' : 'gtr'; oct = who === 'reed' && high ? -12 : 0; thin = how > .24; }
    else { who = ph === 1 && k % 2 ? 'kal' : 'gtr'; thin = how < .4; both = ph === 3; }
    if (rest) tune.length = 0;
    if (thin){                                               // only the notes that carry it, held until the next one
      for (let i = tune.length - 1; i > 0; i--) if (tune[i].d < 1 && !(i === 1 && s === 'A' && ph === 0)) tune.splice(i, 1); tune.forEach((x, i) => { const n = tune[i + 1], end = Math.min(x.t + 3.5, n ? n.t : 8, n ? 99 : x.t + Math.max(x.d, 1.8)); let e = x.t + x.d; while (e < end - .01 && fits(x.m, chP(e))) e = Math.min(end, e + .5); x.d = e - x.t; }); }
    else if (tune.length){                                   // small changes a player would make, one or two to a phrase
      const longest = tune.reduce((a, x) => x.d > a.d ? x : a, tune[0]);
      if (how < .3 && longest.t > .4){ const c = chP(longest.t), z = tune[tune.indexOf(longest) - 1], up = R('up', ph) < .5 ? 1 : -1; let m = stepFrom(longest.m, up, c); if (z && z.m === m) m = stepFrom(longest.m, -up, c); tune.push({t: longest.t - .14, m, d: .14, grace: true}); }
      else if (how < .55){ for (let i = 0; i + 1 < tune.length; i++){ const x = tune[i], y = tune[i + 1], gap = Math.abs(x.m - y.m); if (x.d >= 1 && Math.abs(x.t + x.d - y.t) < .01 && gap > 2 && gap < 5 && (stepFrom(x.m, Math.sign(y.m - x.m), chP(y.t - .5)) - chP(y.t - .5).b) % 12 !== 1){ x.d -= .5; tune.splice(i + 1, 0, {t: x.t + x.d, m: stepFrom(x.m, Math.sign(y.m - x.m), chP(x.t + x.d)), d: .5}); break; } } }
      else if (how < .78 && longest.d >= 2 && who !== 'reed'){ longest.d = 1.5; tune.push({t: longest.t + 1.5, m: longest.m, d: .5, again: true}); }
      else if (mood === 'noon'){ const y = tune.find(x => x.t === 4), i = tune.indexOf(y), x = tune[i - 1]; if (y && x && x.d >= 1 && [...chP(3.5).v, chP(4).b].every(m => (Math.abs(m - y.m) % 12) !== 1)){ x.d -= .5; y.t = 3.5; y.d += .5; } }
      tune.sort((x, y) => x.t - y.t); }
    const c0 = ch(0), c2 = ch(2), N = inBar(at.then.s, at.then.b, 0), split = c0 !== c2, nextUp = ph < 3 ? PHR[s][ph + 1][0] : null;
    const up = mood === 'home' || tune.some(x => x.m > 79) ? 0 : 12;      // the second instrument: along with the tune, or an octave over it
    const sings = tune.map(x => ({t: x.t, e: x.t + x.d, m: x.m + oct}));
    for (const [n, x] of tune.entries()) if (x.t >= off && x.t < off + 4){ const t = x.t - off, m = x.m + oct, y = tune[n + 1] || nextUp, long = Math.max(1, x.d * 1.25), hold = who === 'reed' || y && Math.abs(y.m - x.m) < 3 || !fits(x.m, x.t + long < 8 ? chP(x.t + long) : N) ? x.d : long, g = (x.grace ? .55 : x.again ? .7 : 1) * arch * (t % 1 ? .92 : 1); add(who, t, m, hold, g, {lead: 1});
      if (both && !x.grace && !x.again) add(who === 'gtr' ? 'kal' : 'gtr', t, m + up, hold, g * (mood === 'over' ? .35 : .45), {lead: 1, dbl: 1});
      if (mood === 'noon' && !both && x.d >= 1 && !x.again && R('third', b, t) < .6){ const c = [...climb(chP(x.t), 57, 14)].filter(y => m - y >= 3 && m - y <= 9).pop(); let e = .5; while (e < hold && fits(c, x.t + e < 8 ? chP(x.t + e) : N)) e += .5; if (c) add(who, t, c, Math.min(e, hold), g * .5, {lead: 1, dbl: 1}); } }
    // -- the answer from across the street, in the breath at the end of a phrase
    const from = rest ? 1 : last.d >= 1.5 ? last.t + (last.d > 2.5 ? 1.5 : last.d >= 2 ? 1 : 1) : last.t + last.d, room = 8 - from, other = who === 'kal' ? 'gtr' : who === 'mal' ? 'kal' : 'kal';
    const talk = {home: .7, morning: .75, noon: .6, evening: .5, over: .7}[mood]; const says = [];
    if (room >= 1.5 && (rest || R('talk', ph) < talk)){ const shape = pick(ANSWER, 'shape', ph), base = rest ? 71 : last.m + oct + (R('side', ph) < .5 || last.m + oct > 76 ? -5 : 3); for (const rep of rest ? [0, 4] : [0]) for (const [t, st] of shape){ const x = from + t + rep; if (x > 7.6) continue; const m = climb(chP(x), Math.max(64, base), 4)[st]; says.push({t: x, e: x + 1, m}); if (x >= off && x < off + 4) add(rest ? who : other, x - off, m, Math.min(1.4, 8.1 - x), (rest ? .8 : .55) * arch, {ans: 1}); } }
    // a chord note that would rub against the tune steps aside
    const rubs = (t, m, len) => [...sings, ...says].some(x => x.t < t + off + len && x.e > t + off + .05 && Math.abs(x.m - m) % 12 === 1);
    const clear = (t, m, len, v) => { if (!rubs(t, m, len)) return m; const o = v.filter(x => !rubs(t, x, len)).sort((x, y) => Math.abs(x - m) - Math.abs(y - m)); return o.length ? o[0] : null; };

    // -- the broken chords
    if (PICK[mood]){ const pat = pick(PICK[mood], 'pat', b >> 1, (b & 1) && R('alt', b) < .5 ? 1 : 0), done = {}; for (const [t, v, g] of pat){ const c = ch(t); let m = clear(t, c.v[v], 1.2, c.v); if (m != null && m - 12 > 51 && sings.some(x => x.t <= t + off + .6 && x.e > t + off && x.m <= m + 1)) m = clear(t, m - 12, 1.2, c.v); const id = t + ':' + m; if (m == null || done[id]) continue; done[id] = 1; add('acc', t, m, Math.min(1.8, (split && t < 2 ? 2 : 4) - t + .05), g * arch * {home: 1, morning: .95, evening: .85, over: .95}[mood]); } }
    if (mood === 'noon') for (const [t, g] of pick(COMP, 'comp', b)){ const c = ch(t), used = []; [0, 1, 2].forEach((v, q) => { const m = clear(t, c.v[v], .5, c.v); if (m != null && !used.includes(m)){ used.push(m); add('acc', t + q * .024, m, .34, g * .72 * arch); } }); }
    // -- the bass
    const grates = (t, len) => m => rubs(t, m, len) || ch(t).v.some(y => (y - m + 120) % 12 === 1);      // a bass note a hair under the harmony
    if (mood === 'noon' && R('two', b >> 2) < .72){ const w = split ? [c0.b, near(c2.b, c0.b, grates(1, .9)), c2.b, near(N.b, c2.b, grates(3, .9))] : line(c0, N, (...a) => R('w', b, ...a), t => grates(t, .9)); w.forEach((m, t) => add('bas', t, m, .92, (t % 2 ? .86 : 1))); }
    else if (mood === 'noon' || mood === 'home'){ const five = climb(c2, c0.b < 50 ? c0.b + 3 : c0.b - 6, 4).find(m => m !== c0.b && m < 60 && !grates(2, 1.5)(m)) || c0.b; add('bas', 0, c0.b, mood === 'home' ? 1.7 : 1.4, 1); add('bas', 2, split ? c2.b : five, 1.5, .78); if (mood === 'noon' && b % 2) add('bas', 3.5, near(N.b, five, grates(3.5, .45)), .45, .66); }
    else if (mood === 'morning'){ if (b % 2 === 0 || R('low', b) < .4) add('bas', 0, c0.b, 2.6, .8); if (split) add('bas', 2, c2.b, 1.6, .7); }
    else { add('bas', 0, c0.b, split ? 1.8 : 3.4, .95); if (split) add('bas', 2, c2.b, 1.8, .85); else if (R('pick', b) < .4) add('bas', 3.5, near(N.b, c0.b, grates(3.5, .45)), .45, .55); }
    // -- the long notes underneath
    const padded = {home: 'BCE'.includes(s) ? .55 : .3, morning: 0, noon: 'C'.includes(s) ? .5 : 0, evening: 1, over: .85}[mood];
    if (padded) for (const [t, c, len] of split ? [[0, c0, 2], [2, c2, 2]] : [[0, c0, 4]]) c.v.forEach((m, q) => { if (q === (R('gap', b) < .5 ? 1 : 2) && mood !== 'evening') return; const low = oct && m > 61 ? m - 12 : m; if (low < 52 || low !== m && c.v.includes(low)) return; const y = clear(t, low, len, [low, low - 12].filter(x => x >= 52)); if (y != null) add('pad', t, y, len, padded * (q === 3 ? .75 : 1) * arch, {q}); });
    // -- the shaker
    if (mood === 'noon'){ const light = R('lt', b >> 2) < .3; [.5, .22, 1, .3, .55, .24, 1, .36].forEach((g, i) => { if (light && i % 2 && i !== 7) return; add('shk', i / 2, 0, .1, g * (i % 4 === 2 ? 1 : .8)); }); if (b === 7) add('shk', 3, 1, .3, .8); else if (b % 2) add('shk', 1, 1, .3, .5); }
    // -- the street: birds, a bee, crickets
    const near2 = (t, m, g, p) => ev.push({i: 'nat', t, m, d: 1, g, p});
    if (mood === 'morning' && R('bird', b) < .42 || mood === 'home' && R('bird', b) < .1 || mood === 'over' && R('bird', b) < .05){ const t = R('bt', b) * 2.4, q = Math.floor(R('bq', b) * 4), sd = R('bs', b) < .5 ? -1 : 1; near2(t, 'brd' + q, .8, sd * .6); if (R('ba', b) < .5) near2(t + 1.2 + R('b2', b) * .5, 'brd' + (q + 1 + Math.floor(R('b3', b) * 3)) % 4, .45, sd * -.7); }
    if (mood === 'noon' && R('bee', b) < .07) near2(R('bt', b) * 2, 'bee', .8, R('bs', b) < .5 ? [-.7, .7, 1.7] : [.7, -.7, 1.7]);
    if ((mood === 'evening' && R('crk', b >> 1) < .46) || (mood === 'over' && R('crk', b >> 1) < .25)){ const sd = R('cs', b >> 1) < .5 ? -.55 : .6, n = 3 + Math.floor(R('cn', b) * 3); for (let i = 0; i < n; i++) near2(.2 + i * .78 + R('ct', b, i) * .06, 'crk', .55 + .45 * Math.sin(Math.PI * (i + .5) / n), sd); }
    return ev.filter(e => e.t < 4).sort((x, y) => x.t - y.t);
  }
  const inG = m => [7, 9, 11, 0, 2, 4, 6].includes(m % 12);
  function near(to, from, bad){ let best = to, c = 99; for (const m of [to - 1, to + 1, to - 2, to + 2, to + 7, to - 5]){ if (m < 42 || m > 58 || m === from) continue; const far = Math.abs(m - to) > 2, x = (inG(m) ? 0 : (m < to ? 1.2 : 2.6) + (Math.abs(m - to) > 1 ? 2.5 : 0)) + (far ? 1.6 : 0) + Math.abs(m - from) * .22 + (bad(m) ? 3 : 0); if (x < c){ c = x; best = m; } } return best; }      // a step into the next root
  function line(c, N, R, bad){                                    // a walking bass bar: root, two chord notes, a step into what comes next; the smoothest path wins
    const pcs = [...tones(c), c.b % 12], pool = []; for (let m = 43; m < 59; m++) if (pcs.includes(m % 12)) pool.push(m); let best = null, cost = 1e9;
    for (const x of pool) for (const y of pool){ if (x === c.b || y === x) continue; const z = near(N.b, y, bad(3)); if (z === y || z === x) continue; const s1 = Math.abs(x - c.b), s2 = Math.abs(y - x), s3 = Math.abs(z - y); const q = Math.max(0, s1 - 5) + Math.max(0, s2 - 5) + Math.max(0, s3 - 3) + (y === c.b ? 2 : 0) + (Math.sign(x - c.b) !== Math.sign(y - x) ? .5 : 0) + (inG(z) ? 0 : .7) + (bad(1)(x) ? 3 : 0) + (bad(2)(y) ? 3 : 0) + R(x, y) * 2.4; if (q < cost){ cost = q; best = [c.b, x, y, z]; } }
    return best || [c.b, c.b, c.b, N.b];
  }

  // ---------- the player: one bar counter, whatever the mood ----------
  const MIX = {gtr: .3, kal: .26, mal: .27, bel: .16, acc: .125, bas: .23, pad: .021, reed: .062, shk: .042, nat: .05};      // how loud each one sits
  function desk(K, mood, t, rise){                           // a mood's own set of channels
    const c = K.c, g = v => { const n = c.createGain(); n.gain.value = v; return n; }, D = {mood, vs: new Set(), out: g(0), wet: g(0), ch: {}, dead: 0, n: []}; D.out.connect(K.mus); D.wet.connect(K.musWet);
    for (const p of [D.out.gain, D.wet.gain]){ p.setValueAtTime(0, t); p.linearRampToValueAtTime(MOOD[mood].level, t + rise); }
    D.to = i => { if (D.ch[i]) return D.ch[i]; const [p, w] = DESK[i], x = g(1), y = g(w); let z = x; if (p && c.createStereoPanner){ z = c.createStereoPanner(); z.pan.value = p; x.connect(z); D.n.push(z); } z.connect(D.out); z.connect(y); y.connect(D.wet); D.n.push(x, y); return D.ch[i] = x; };
    D.fade = (t0, t1) => { for (const p of [D.out.gain, D.wet.gain]){ p.cancelScheduledValues(t0); p.setValueAtTime(MOOD[mood].level, t0); p.linearRampToValueAtTime(0, t1); } D.dead = t1 + .1; };
    D.drop = tau => { for (const p of [D.out.gain, D.wet.gain]) glide(p, 0, c.currentTime, tau); D.dead = Math.min(D.dead || 1e9, c.currentTime + tau * 7); };
    D.clear = () => { for (const v of [...D.vs]) free(v); for (const n of [D.out, D.wet, ...D.n]) try { n.disconnect(); } catch (_) {} };
    return D;
  }
  function sound(K, D, e, t){                                // one written note becomes a voice
    const g = e.g * MIX[e.i]; build(voice(K, t, {to: D.to(e.i), home: D.vs}), () => {
      if (e.i === 'pad') T({w: 'str', two: 6, f: hz(e.m), a: Math.min(.5, e.d * .2), h: e.d * .72, d: Math.min(1.1, e.d * .45), g, lp: D.mood === 'evening' ? 1250 : 1050, p: (e.q - 1.5) * .3});
      else if (e.i === 'reed') T({w: 'reed', two: 4, f: hz(e.m), a: .07, h: Math.max(.03, e.d - .16), d: .26, g, lp: 1900, vib: [4.7, 5]});
      else if (e.i === 'shk') S(e.m ? 'brs' : 'shk', {g, r: 1 + (e.g * 37 % 1 - .5) * .1});
      else if (e.i === 'nat') S(e.m, {g: g * (e.m === 'crk' ? .5 : 1), r: 1 + (e.t * 13 % 1 - .5) * .05, p: e.p});
      else if (e.i === 'bas') S('bas', {m: e.m, g, d: e.d});
      else S(e.i === 'acc' ? 'gtr' : e.i, {m: e.m, g, d: e.d, lp: e.i === 'acc' ? 2600 : 0}); });
  }
  function player(K, seed){
    const P = {want: null, live: null, seed, bars: 0}, c = K.c; let next = 0, q = [], gone = [], log = [], list = 'main', i = 0, b = 0, k = 0, hush = false;
    const sec = () => ORDER[list][i], follow = () => b + 1 < 8 && !(hush && b % 4 === 3) ? {s: sec(), b: b + 1} : {s: hush ? ORDER.over[0] : list === 'over' && P.want !== 'over' ? ORDER.main[0] : ORDER[list][(i + 1) % ORDER[list].length], b: 0};
    function on(){ const f = follow(); if (f.b === 0){ if (hush){ hush = false; list = 'over'; i = 0; } else if (list === 'over' && P.want !== 'over'){ list = 'main'; i = 0; } else i = (i + 1) % ORDER[list].length; k++; } b = f.b; P.bars++; }
    function write(){                                        // the next bar goes on the list; at a change both moods play it, one going and one coming
      const at = {s: sec(), b, k, then: follow()}, put = (D, only) => { for (const e of compose(D.mood, at, seed)) if (!only || only(e)) q.push({t: next + e.t * BEAT, D, e}); };
      if (P.live.mood !== P.want){ const old = P.live, was = old.mood; if (P.want === 'over' && list === 'main') hush = true; else if (P.want !== 'over') hush = false; at.then = follow(); put(old); old.fade(next + BARS * .3, next + BARS * 1.05); gone.push(old); P.live = desk(K, P.want, next, BARS * .5); put(P.live, e => !e.lead && !e.ans && !(e.i === 'bas' && was !== 'morning')); log.push({t: next, ch: BAR[at.s][b], mood: P.want, s: at.s, b, change: was}); }
      else { put(P.live, hush ? e => !e.lead && !e.ans : null); log.push({t: next, ch: BAR[at.s][b], mood: P.want, s: at.s, b}); }
      if (log.length > 6 && !P.keep) log.shift(); q.sort((x, y) => x.t - y.t); on(); next += BARS;
    }
    P.fill = (now, until) => {
      for (const D of gone.filter(D => D.dead && D.dead < now)){ D.clear(); gone.splice(gone.indexOf(D), 1); q = q.filter(x => x.D !== D); }
      if (!P.want) return;
      if (!P.live){ next = now + .06; b -= b % 2; if (P.want === 'over' && list === 'main'){ list = 'over'; i = b = 0; k++; } else if (P.want !== 'over' && list === 'over'){ list = 'main'; i = b = 0; k++; } P.live = desk(K, P.want, next, .3); }
      if (next < now - .1){ next = now + .06; q = []; }      // the page was stuck for a while: pick up again from here
      while (next < until) write();
      while (q.length && q[0].t < until){ const x = q.shift(); if (x.t > now - .04) sound(K, x.D, x.e, Math.max(x.t, now)); }
    };
    P.stop = tau => { if (P.live){ gone.push(P.live); P.live = null; b = Math.max(0, b - 1); } for (const D of gone) D.drop(tau); q = []; log = []; };
    P.clear = () => { if (P.live){ gone.push(P.live); P.live = null; b = Math.max(0, b - 1); } for (const D of gone) D.clear(); gone = []; q = []; log = []; };
    P.chord = t => { for (const x of log) if (t >= x.t && t < x.t + BARS) return x.ch.length > 1 && t - x.t >= 2 * BEAT ? x.ch[1] : x.ch[0]; return log.length ? BAR[sec()][b][0] : null; };
    P.busy = () => !!P.live || gone.length > 0; P.log = () => log; P.count = f => [P.live, ...gone].reduce((n, D) => D ? n + f(D.vs) : n, 0); P.at = () => sec() + b;
    return P;
  }
  function score(mood, bars, seed, list){                    // the notes of a mood from its beginning, for reading and checking
    if (!own(MOOD, mood)) return []; const L = ORDER[list || (mood === 'over' ? 'over' : 'main')], o = []; for (let n = 0; n < bars; n++){ const i = Math.floor(n / 8), s = L[i % L.length], b = n % 8, t = n % 8 < 7 ? {s, b: b + 1} : {s: L[(i + 1) % L.length], b: 0}; o.push({n, s, b, ch: BAR[s][b].map(c => c.n), v: BAR[s][b].map(c => [c.b, ...c.v]), ev: compose(mood, {s, b, k: i, then: t}, seed)}); } return o;
  }

  // ---------- the live side ----------
  const TICK = 150, AHEAD = .7, MAXV = 12, SAME = 3;         // music is written this far ahead (s) from a coarse timer (ms); most effects at once, and of one kind
  let ctx = null, K = null, P = null, held = false, paused = false, mood = null, fxOn = true, musOn = true, timer = 0, warm = 0, tried = 0, stuckAt = 0, stuckCt = -1, ready = false;
  const fxv = new Set(), lastAt = {}, IDLE = ['G', 'G', 'Em7', 'C69'];
  const hidden = () => !!(DOC && DOC.hidden), still = () => held || paused || hidden() || !(fxOn || musOn);
  const session = t => { try { if (W.navigator && navigator.audioSession) navigator.audioSession.type = t; } catch (_) {} };
  const safe = f => (...a) => { try { return f(...a); } catch (_) { V = null; } };
  const liveChord = t => P && P.chord(t) || null;
  function tick(){ if (P && !K.off && ctx.state === 'running') P.fill(ctx.currentTime, ctx.currentTime + AHEAD); if (P && !P.busy()){ clearInterval(timer); timer = 0; } }
  function band(tau){                                        // let the player know what is wanted, and keep its clock going while it has something to do
    const want = musOn && !K.off ? mood : null; if (!want && P.want) P.stop(tau || .22); P.want = want; if (want && ctx.state === 'running') P.live ? P.fill(ctx.currentTime, ctx.currentTime + AHEAD) : setTimeout(safe(tick), 25); if ((want || P.busy()) && !timer) timer = setInterval(safe(tick), TICK);
  }
  function warmUp(){                                         // the instruments, one at a time in the gaps, so that no tap waits for them. Needs no context
    if (warm) return; const all = every(); warm = 1; const one = safe(() => { if (!(fxOn || musOn) || hidden()){ setTimeout(one, 1500); return; } let id; while ((id = all.shift()) && (bufs[id] || raw[id])); if (id){ setTimeout(one, 30); wave(id); } }); setTimeout(one, 300);
  }
  function sync(){                                           // run or suspend, whichever is called for now
    if (!ctx) return; const g = K.master.gain, t = ctx.currentTime;
    if (!still()){
      if (K.off){ K.off = false; g.cancelScheduledValues(0); g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + .05); }
      if (ctx.state !== 'running'){ tried = ms(); quiet(ctx.resume()); }
      band();
    } else if (!K.off){
      K.off = true; g.cancelScheduledValues(0); g.setValueAtTime(0, t); P.clear(); P.want = null; for (const v of [...fxv]) free(v); clearInterval(timer); timer = 0; quiet(ctx.suspend());
    }
  }
  function unlock(){
    if (held || paused || hidden() || !(W.AudioContext || W.webkitAudioContext)) return;
    if (!ctx || ctx.state === 'closed'){
      session('ambient');                                    // mixes with the player's own music and obeys the silent switch
      ctx = new (W.AudioContext || W.webkitAudioContext)(); K = kit(ctx, false, true); P = player(K, Math.floor(Math.random() * 1e6)); fxv.clear(); clearInterval(timer); timer = 0;
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0);      // older iPhones want a sound inside the tap
      ctx.onstatechange = safe(() => { if (ctx.state === 'running') K.off ? quiet(ctx.suspend()) : band(); else if (!K.off && ctx.state !== 'closed') quiet(ctx.resume()); });      // a quick hold and release can finish out of order
    }
    const now = ms(), ct = ctx.currentTime;                  // after a phone call an iPhone can say "running" with its clock stopped
    if (ctx.state === 'running' && ct === stuckCt && now - stuckAt > 700 && !K.off) quiet(ctx.suspend().then(() => K.off ? 0 : ctx.resume()));
    if (ct !== stuckCt){ stuckCt = ct; stuckAt = now; }
    sync();
  }
  const effect = (K, name, t, o, home, chords) => { const idle = CH[any(IDLE)]; chordAt = x => chords && chords(x) || idle; return build(voice(K, t, {name, home, gain: LV[name][0], wet: LV[name][1]}), FX[name], o); };
  function play(name, o){
    if (!ctx || K.off || !fxOn || !own(FX, name)) return;
    if (ctx.state !== 'running' && ms() - tried > 600) return;                 // it wouldn't sound soon: drop it
    const t = ctx.currentTime + .004; if (t - (own(lastAt, name) ? lastAt[name] : -9) < (name === 'step' ? .045 : .03)) return; lastAt[name] = t;
    const same = [...fxv].filter(v => v.name === name); if (same.length >= SAME) cutoff(same[0]); if (fxv.size >= MAXV){ const a = [...fxv]; cutoff(a.find(v => !BIG[v.name]) || a[0]); }
    effect(K, name, t, o && typeof o === 'object' ? o : {}, fxv, liveChord);
    if (BIG[name]) for (const g of [K.mus.gain, K.musWet.gain]){ glide(g, .22, t, .08); g.setTargetAtTime(1, t + BIG[name], .8); }
  }
  function dry(){ const g = K.ret.gain, t = ctx.currentTime; glide(g, 0, t, .004); g.setTargetAtTime(1, t + 1.3, .25); }      // the echo of what was just switched off goes too
  function hold(v){ v = !!v; if (v === held) return; held = v; if (!v) session('ambient'); sync(); }
  function pause(v){ paused = !!v; sync(); }
  function on(v){ fxOn = !!v; if (ctx && !fxOn && fxv.size){ for (const x of [...fxv]) cutoff(x); dry(); for (const g of [K.mus.gain, K.musWet.gain]) glide(g, 1, ctx.currentTime, .2); } sync(); }
  function musicOn(v){ musOn = !!v; if (ctx && !K.off && !musOn && P.busy()){ band(.004); dry(); } sync(); }
  function music(m){ m = m || null; if (m && !own(MOOD, m)) return; mood = m; if (ctx && !K.off) band(); }
  function init(){
    if (ready || !DOC) return; ready = true; const go = safe(unlock), look = safe(sync), O = {capture: true, passive: true};
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) DOC.addEventListener(e, go, O); DOC.addEventListener('visibilitychange', look); W.addEventListener('pagehide', look); W.addEventListener('pageshow', look); if (W.AudioContext || W.webkitAudioContext) warmUp();
  }
  function render(what, seconds, o){                         // the same code path as the live side, into memory
    const OC = W.OfflineAudioContext || W.webkitOfflineAudioContext, r = 44100, n = Math.ceil(num(seconds, 2, .05, 900) * r), lead = .3, z = Math.round(lead * r), end = lead + n / r; o = o || {};      // the limiter needs a moment to settle
    const none = () => ({L: new Float32Array(n), R: new Float32Array(n), a: new Float32Array(n), peak: 0, log: []});
    try {
      const c = new OC(2, n + z, r), k = kit(c, o.raw), P = player(k, o.seed || 1), changes = []; P.keep = true; let mus = false;
      for (const p of String(what).split('+')) if (p.startsWith('music:')){ p.slice(6).split('>').forEach(x => { const [m, t] = x.split('@'); if (own(MOOD, m)){ mus = true; changes.push([+(t || 0) + lead, m]); } }); }
      const fill = t => { for (const [at, m] of changes) if (at <= t + 1e-6) P.want = m; P.fill(t, Math.min(end, t + AHEAD)); };
      if (mus){ P.want = changes[0][1]; P.fill(lead - .06, lead + AHEAD); if (c.suspend) for (let t = .5; t < end; t += .5) quiet(c.suspend(t).then(() => { try { fill(t); } finally { c.resume(); } })); else P.fill(lead, end); const g = k.master.gain; g.setValueAtTime(1, Math.max(lead, end - 1.4)); g.linearRampToValueAtTime(0, end - .02); }
      for (const p of String(what).split('+')) if (own(FX, p)) effect(k, p, lead, o, null, mus ? P.chord : null);
      return c.startRendering().then(b => { const x = b.getChannelData(0).slice(z), y = b.getChannelData(1).slice(z), a = new Float32Array(n); let pk = 0; for (let i = 0; i < n; i++){ a[i] = (x[i] + y[i]) / 2; pk = Math.max(pk, Math.abs(x[i]), Math.abs(y[i])); } return {L: x, R: y, a, peak: pk, log: P.log().map(e => ({t: e.t - lead, mood: e.mood, s: e.s, b: e.b, ch: e.ch.map(c => c.n), change: e.change}))}; }, none);
    } catch (_) { V = null; return Promise.resolve(none()); }
  }
  const nodes = s => { let n = 0; for (const v of s) n += v.n.length; return n; };
  const stats = () => ({state: ctx ? ctx.state : 'none', held, paused, mood, playing: P && P.live ? P.live.mood : null, at: P ? P.at() : '', bars: P ? P.bars : 0, fx: fxv.size, music: P ? P.count(s => s.size) : 0, nodes: nodes(fxv) + (P ? P.count(nodes) : 0), timer: !!timer, late});
  return {names, moods: Object.keys(MOOD), init: safe(init), unlock: safe(unlock), play: safe(play), music: safe(music), on: safe(on), musicOn: safe(musicOn), hold: safe(hold), pause: safe(pause),
    render, stats, score, bank: id => own(BANK, String(id).split('@')[0]) ? BANK[id.split('@')[0]].make(+id.split('@')[1]) : null, banks: every, tunes: {PHR, BAR, ORDER}, beat: BEAT};
})();
