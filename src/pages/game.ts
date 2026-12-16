// G2: an original little offline game, "Yıldız Avcısı" (star catcher).
// Move the glowing orb with the mouse or arrow keys, catch falling stars and dodge the dark rocks.
interface Thing { x: number; y: number; r: number; v: number; star: boolean; spin: number }

export function startGame(canvas: HTMLCanvasElement, lang: 'tr' | 'en'): void {
  const c = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
  let player = { x: W / 2, y: H - 34, r: 14 };
  let things: Thing[] = [];
  let score = 0;
  let best = Number(localStorage.getItem('zelvo.game.best') || 0);
  let state: 'idle' | 'play' | 'over' = 'idle';
  let t = 0;
  let spawn = 0;
  let keys = { left: false, right: false };
  let last = performance.now();
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#5b5fef';

  const reset = () => {
    things = [];
    score = 0;
    t = 0;
    spawn = 0;
    player = { x: W / 2, y: H - 34, r: 14 };
    state = 'play';
  };

  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    player.x = Math.max(player.r, Math.min(W - player.r, ((e.clientX - r.left) / r.width) * W));
  });
  canvas.addEventListener('click', () => {
    if (state !== 'play') reset();
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') keys.left = true;
    if (e.key === 'ArrowRight') keys.right = true;
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') {
      e.preventDefault();
      reset();
    }
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft') keys.left = false;
    if (e.key === 'ArrowRight') keys.right = false;
  });

  const star = (x: number, y: number, r: number, rot: number) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
  };

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    c.clearRect(0, 0, W, H);
    if (state === 'play') {
      t += dt;
      const speed = 1 + t / 25;
      if (keys.left) player.x -= 320 * dt;
      if (keys.right) player.x += 320 * dt;
      player.x = Math.max(player.r, Math.min(W - player.r, player.x));
      spawn -= dt;
      if (spawn <= 0) {
        spawn = Math.max(0.25, 0.8 - t / 60);
        const isStar = Math.random() < 0.55;
        things.push({ x: 20 + Math.random() * (W - 40), y: -20, r: isStar ? 10 : 9 + Math.random() * 9, v: (110 + Math.random() * 90) * speed, star: isStar, spin: Math.random() * 6 });
      }
      for (const th of things) {
        th.y += th.v * dt;
        th.spin += dt * 2;
        const d = Math.hypot(th.x - player.x, th.y - player.y);
        if (d < th.r + player.r - 3) {
          if (th.star) {
            score++;
            th.y = H + 100;
          } else {
            state = 'over';
            if (score > best) {
              best = score;
              localStorage.setItem('zelvo.game.best', String(best));
            }
          }
        }
      }
      things = things.filter(th => th.y < H + 40);
    }
    // draw
    for (const th of things) {
      if (th.star) {
        c.fillStyle = '#f5b301';
        star(th.x, th.y, th.r, th.spin);
      } else {
        c.fillStyle = '#4b5563';
        c.beginPath();
        c.arc(th.x, th.y, th.r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#374151';
        c.beginPath();
        c.arc(th.x - th.r * 0.3, th.y - th.r * 0.2, th.r * 0.3, 0, Math.PI * 2);
        c.fill();
      }
    }
    const g = c.createRadialGradient(player.x, player.y, 2, player.x, player.y, player.r * 1.8);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, accent);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.beginPath();
    c.arc(player.x, player.y, player.r * 1.8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = getComputedStyle(document.body).color;
    c.font = '600 14px system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillText(T('Puan', 'Score') + ': ' + score, 12, 22);
    c.textAlign = 'right';
    c.fillText(T('En iyi', 'Best') + ': ' + best, W - 12, 22);
    if (state !== 'play') {
      c.textAlign = 'center';
      c.font = '700 20px system-ui, sans-serif';
      c.fillText(state === 'over' ? T('Oyun bitti!', 'Game over!') : T('Yıldız Avcısı', 'Star Catcher'), W / 2, H / 2 - 14);
      c.font = '14px system-ui, sans-serif';
      c.fillText(T('Yıldızları topla, kayalardan kaç. Başlamak için tıkla veya Boşluk.', 'Catch stars, dodge rocks. Click or press Space to start.'), W / 2, H / 2 + 14);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
