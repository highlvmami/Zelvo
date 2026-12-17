import { boot, onSettings, lang, $ } from './common';
import { slide } from '../shared/game2048';

// A4: snake and 2048, offline.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let mode: 'snake' | '2048' = 'snake';
const canvas = $<HTMLCanvasElement>('#c');
const c = canvas.getContext('2d')!;
const SIZE = 400;
const N = 20;

let snake: [number, number][] = [];
let dir: [number, number] = [1, 0];
let next: [number, number] = [1, 0];
let food: [number, number] = [0, 0];
let timer: ReturnType<typeof setInterval> | undefined;
let board: number[][] = [];
let score = 0;
let over = false;

const best = () => Number(localStorage.getItem('zelvo.best.' + mode) || 0);

function status(): void {
  if (score > best()) localStorage.setItem('zelvo.best.' + mode, String(score));
  $('#score').textContent = `${T('Puan', 'Score')}: ${score} · ${T('En iyi', 'Best')}: ${best()}${over ? ' · ' + T('Bitti! Yeniden için Boşluk', 'Game over! Space to restart') : ''}`;
}

function placeFood(): void {
  do food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)];
  while (snake.some(s => s[0] === food[0] && s[1] === food[1]));
}

function drawSnake(): void {
  const cell = SIZE / N;
  c.fillStyle = '#111827';
  c.fillRect(0, 0, SIZE, SIZE);
  c.fillStyle = '#f97316';
  c.fillRect(food[0] * cell + 2, food[1] * cell + 2, cell - 4, cell - 4);
  c.fillStyle = '#34d399';
  for (const [x, y] of snake) c.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
}

function step(): void {
  dir = next;
  const head: [number, number] = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
  if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || snake.some(s => s[0] === head[0] && s[1] === head[1])) {
    over = true;
    clearInterval(timer);
    return status();
  }
  snake.unshift(head);
  if (head[0] === food[0] && head[1] === food[1]) {
    score++;
    placeFood();
  } else snake.pop();
  drawSnake();
  status();
}

function add2048(): void {
  const free = board.flatMap((r, y) => r.map((v, x) => (v ? null : [x, y]))).filter(Boolean) as number[][];
  if (!free.length) return;
  const [x, y] = free[Math.floor(Math.random() * free.length)];
  board[y][x] = Math.random() < 0.9 ? 2 : 4;
}

function draw2048(): void {
  c.fillStyle = '#1f2937';
  c.fillRect(0, 0, SIZE, SIZE);
  board.forEach((r, y) => r.forEach((v, x) => {
    c.fillStyle = v ? `hsl(${(Math.log2(v) * 34) % 360} 65% 55%)` : '#374151';
    c.fillRect(x * 100 + 6, y * 100 + 6, 88, 88);
    if (!v) return;
    c.fillStyle = '#fff';
    c.font = `bold ${v > 999 ? 28 : 36}px Segoe UI`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(v), x * 100 + 50, y * 100 + 52);
  }));
}

/** Turns the board so that every direction becomes a slide to the left. */
function move(key: string): void {
  const flip = (b: number[][]) => b.map(r => [...r].reverse());
  const turn = (b: number[][]) => b[0].map((_, x) => b.map(r => r[x]));
  const vertical = key === 'ArrowUp' || key === 'ArrowDown';
  const reverse = key === 'ArrowRight' || key === 'ArrowDown';
  let b = vertical ? turn(board) : board;
  if (reverse) b = flip(b);
  let gained = 0;
  b = b.map(r => {
    const s = slide(r);
    gained += s.gained;
    return s.row;
  });
  if (reverse) b = flip(b);
  if (vertical) b = turn(b);
  if (JSON.stringify(b) === JSON.stringify(board)) return;
  board = b;
  score += gained;
  add2048();
  over = !board.some((r, y) => r.some((v, x) => !v || v === r[x + 1] || v === board[y + 1]?.[x]));
  draw2048();
  status();
}

function start(): void {
  clearInterval(timer);
  score = 0;
  over = false;
  if (mode === 'snake') {
    snake = [[5, 10], [4, 10], [3, 10]];
    dir = next = [1, 0];
    placeFood();
    drawSnake();
    timer = setInterval(step, 120);
  } else {
    board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    add2048();
    add2048();
    draw2048();
  }
  status();
}

addEventListener('keydown', e => {
  if (e.code === 'Space') {
    e.preventDefault();
    return start();
  }
  if (!e.key.startsWith('Arrow') || over) return;
  e.preventDefault();
  if (mode === '2048') return move(e.key);
  const d: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const v = d[e.key];
  if (v[0] !== -dir[0] || v[1] !== -dir[1]) next = v;
});
for (const id of ['snake', '2048'] as const) $('#g-' + id).addEventListener('click', e => {
  mode = id;
  (e.target as HTMLElement).blur();
  start();
});

function labels(): void {
  document.title = $('#h').textContent = T('Oyunlar', 'Games');
  $('#g-snake').textContent = T('Yılan', 'Snake');
  $('#hint').textContent = T('Ok tuşlarıyla oyna. Boşluk: yeniden başlat.', 'Play with the arrow keys. Space restarts.');
}
onSettings(labels);
(async () => {
  await boot();
  labels();
  mode = '2048';
  start();
})();
