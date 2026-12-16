// L4: short sounds synthesised on the spot, so there are no audio files to ship.
let ctx: AudioContext | null = null;

const TUNES = { start: [523.25, 659.25, 783.99], done: [659.25, 987.77] };

export function play(name: keyof typeof TUNES): void {
  ctx ??= new AudioContext();
  const t0 = ctx.currentTime + 0.02;
  TUNES[name].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = t0 + i * 0.09;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.09, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.45);
  });
}
