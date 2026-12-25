let ctx;
export let on = false;
export function toggle() {
  on = !on;
  if (on) (ctx ||= new AudioContext()).resume();
  return on;
}
function tone(freq, gain, len) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len);
}
export const tick = () => on && tone(2600, 0.025, 0.03);
export const clink = (p = 1) => on && [2093, 3170, 4710, 6240].forEach((f, i) => tone(f * p, 0.07 / (i + 1), 0.9 - i * 0.15));
export const thud = () => on && [210, 330].forEach((f) => tone(f, 0.12, 0.18));
