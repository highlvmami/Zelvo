// Generates app icons, installer icon and light/dark logo variants from the selected logo.
// Usage: node scripts/icons.mjs [logo-name]   (default read from assets/logo/selected.txt)
import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import fs from 'node:fs';

const selected = process.argv[2] || fs.readFileSync('assets/logo/selected.txt', 'utf8').trim();
const src = `assets/logo/zelvo-${selected}.svg`;
const svg = fs.readFileSync(src, 'utf8');
fs.writeFileSync('assets/logo/zelvo.svg', svg);
fs.writeFileSync('assets/logo/selected.txt', selected + '\n');

fs.mkdirSync('build/icons', { recursive: true });
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
for (const s of sizes) await sharp(src, { density: 384 }).resize(s, s).png().toFile(`build/icons/${s}x${s}.png`);
fs.copyFileSync('build/icons/512x512.png', 'build/icon.png');
fs.copyFileSync('build/icons/256x256.png', 'assets/logo/zelvo-256.png');
fs.copyFileSync('build/icons/64x64.png', 'assets/logo/zelvo-64.png');

const icoSizes = [16, 24, 32, 48, 64, 128, 256].map(s => `build/icons/${s}x${s}.png`);
fs.writeFileSync('build/icon.ico', await pngToIco(icoSizes));

// Installer icon: logo with a small download badge
const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const installer = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${inner}
<circle cx="200" cy="200" r="48" fill="#0F172A" stroke="#FFFFFF" stroke-width="8"/>
<path d="M200 176 V216 M182 200 L200 218 L218 200" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
fs.writeFileSync('build/installer.svg', installer);
const instPngs = [];
for (const s of [16, 32, 48, 256]) { const f = `build/icons/installer-${s}.png`; await sharp(Buffer.from(installer), { density: 384 }).resize(s, s).png().toFile(f); instPngs.push(f); }
fs.writeFileSync('build/installer.ico', await pngToIco(instPngs));

// Wordmark variants for light and dark backgrounds
for (const [name, color] of [['light', '#0F172A'], ['dark', '#F8FAFC']]) {
  const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 256" width="760" height="256">
<g>${inner}</g>
<text x="290" y="170" font-family="Segoe UI, Inter, Arial, sans-serif" font-weight="700" font-size="140" letter-spacing="-4" fill="${color}">Zelvo</text></svg>`;
  fs.writeFileSync(`assets/logo/zelvo-wordmark-${name}.svg`, mark);
  await sharp(Buffer.from(mark), { density: 192 }).png().toFile(`assets/logo/zelvo-wordmark-${name}.png`);
}
console.log('icons generated from', src);
