// L4, K13: short sounds synthesised on the spot, so there are no audio files to ship.
let ctx: AudioContext | null = null;

export type Sound = 'start' | 'done' | 'open' | 'close' | 'click';
const TUNES: Record<Sound, number[]> = { start: [523.25, 659.25, 783.99], done: [659.25, 987.77], open: [587.33, 880], close: [880, 587.33], click: [740] };
// Wave shape, gap between notes, length of a note, loudness against the sine, pitch.
const PACKS: Record<string, { wave: OscillatorType; gap: number; len: number; level: number; pitch: number }> = {
  soft: { wave: 'sine', gap: 0.09, len: 0.4, level: 1, pitch: 1 },
  retro: { wave: 'square', gap: 0.06, len: 0.09, level: 0.35, pitch: 1 },
  wood: { wave: 'triangle', gap: 0.07, len: 0.07, level: 1.4, pitch: 0.5 },
  glass: { wave: 'sine', gap: 0.07, len: 0.7, level: 0.8, pitch: 2 },
};

/** `volume` is 0 to 100; 50 is the level the first versions used. */
export function play(name: Sound, pack = 'soft', volume = 50): void {
  const p = PACKS[pack] ?? PACKS.soft;
  ctx ??= new AudioContext();
  const t0 = ctx.currentTime + 0.01;
  const short = name === 'start' || name === 'done' ? 1 : name === 'click' ? 0.25 : 0.5;
  const peak = Math.max(0.0002, 0.09 * p.level * (volume / 50) * (name === 'click' ? 0.5 : 1));
  TUNES[name].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = t0 + i * p.gap;
    const len = Math.max(0.05, p.len * short);
    osc.type = p.wave;
    osc.frequency.value = freq * p.pitch;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + len + 0.05);
  });
}
