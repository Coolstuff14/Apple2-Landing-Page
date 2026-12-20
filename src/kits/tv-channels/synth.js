// Small WebAudio voices shared by the channels' generated soundtracks.
// `A` is the audio kit a channel receives from tv.js: { ctx, out (this channel's bus), noise (AudioBuffer of white noise) }.
// Every voice is a few short-lived nodes scheduled at time `t`; nothing here runs unless a channel's tick() calls it.

export const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** One oscillator note. o: { attack, hold (flat top instead of a decay), to (glide target Hz), glide (s), detune, dest } */
export function tone(A, type, f, t, dur, peak, o) {
  const ctx = A.ctx, g = ctx.createGain(), osc = ctx.createOscillator(), a = (o && o.attack) || 0.006;
  osc.type = type; osc.frequency.setValueAtTime(f, t);
  if (o && o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
  if (o && o.detune) osc.detune.value = o.detune;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
  if (o && o.hold) { g.gain.setValueAtTime(peak, t + Math.max(a, dur - 0.06)); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
  else g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  osc.connect(g); g.connect((o && o.dest) || A.out); osc.start(t); osc.stop(t + dur + 0.03);
  return osc;
}
/** A burst of filtered noise. o: { type, f, q, to (filter sweep target), attack, dest } */
export function hit(A, t, dur, peak, o) {
  const ctx = A.ctx, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = A.noise; flt.type = (o && o.type) || 'highpass'; flt.frequency.setValueAtTime((o && o.f) || 6000, t); flt.Q.value = (o && o.q) || 0.7;
  if (o && o.to) flt.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const a = (o && o.attack) || 0.002;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  src.connect(flt); flt.connect(g); g.connect((o && o.dest) || A.out); src.start(t, (t * 7.31) % 1.5, dur + 0.03);
}
export function kick(A, t, vol = 0.5, f0 = 150, f1 = 46) { tone(A, 'sine', f0, t, 0.28, vol, { to: f1, glide: 0.10, attack: 0.002 }); }
export function snare(A, t, vol = 0.25) { hit(A, t, 0.16, vol, { type: 'bandpass', f: 1900, q: 0.8 }); tone(A, 'triangle', 190, t, 0.09, vol * 0.5, { to: 140 }); }
export function hat(A, t, vol = 0.08, open = false) { hit(A, t, open ? 0.16 : 0.04, vol, { f: 7800 }); }
/** Soft electric-piano note: a sine with a quieter octave and a bell-like partial that dies quickly. */
export function epiano(A, midi, t, dur, vol) {
  const f = hz(midi);
  tone(A, 'sine', f, t, dur, vol); tone(A, 'sine', f * 2, t, dur * 0.6, vol * 0.28); tone(A, 'sine', f * 4.01, t, 0.12, vol * 0.12);
}
/** Mallet / xylophone pluck. */
export function mallet(A, midi, t, vol, dur = 0.35) { const f = hz(midi); tone(A, 'sine', f, t, dur, vol, { attack: 0.002 }); tone(A, 'sine', f * 3.98, t, 0.07, vol * 0.3, { attack: 0.002 }); }
/** Plucked bass through a closing low-pass. */
export function bass(A, midi, t, dur, vol, type = 'triangle') {
  const ctx = A.ctx, flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(900, t); flt.frequency.exponentialRampToValueAtTime(220, t + dur); flt.connect(A.out);
  tone(A, type, hz(midi), t, dur, vol, { dest: flt, attack: 0.008 });
}
/** A held chord pad: detuned saws through a low-pass, slow attack and release. */
export function pad(A, notes, t, dur, vol, cutoff = 900) {
  const ctx = A.ctx, flt = ctx.createBiquadFilter(), g = ctx.createGain(); flt.type = 'lowpass'; flt.frequency.value = cutoff; flt.connect(g); g.connect(A.out);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  for (let i = 0; i < notes.length; i++) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(notes[i]); o.detune.value = i % 2 ? 7 : -7; o.connect(flt); o.start(t); o.stop(t + dur + 0.03);
  }
}
