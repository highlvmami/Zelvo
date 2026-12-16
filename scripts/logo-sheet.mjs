// Renders the logo concepts side by side into docs/logo-concepts.png
import sharp from 'sharp';
import fs from 'node:fs';
const names = ['1-ribbon', '2-orbit', '3-fold', '4-prism', '5-path'];
const tiles = await Promise.all(names.map(n => sharp(`assets/logo/zelvo-${n}.svg`).resize(220, 220).png().toBuffer()));
const W = 60 + names.length * 260, H = 330;
const labels = names.map((n, i) => `<text x="${60 + i * 260 + 110}" y="300" font-family="Segoe UI, Arial" font-size="22" text-anchor="middle" fill="#334">${n}</text>`).join('');
const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#F5F6FA"/>${labels}</svg>`);
await sharp(base).composite(tiles.map((t, i) => ({ input: t, left: 60 + i * 260, top: 40 }))).png().toFile('docs/logo-concepts.png');
fs.writeFileSync('docs/.keep', '');
console.log('ok');
