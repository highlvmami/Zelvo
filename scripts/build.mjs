// Bundles main, preload, browser UI and internal pages with esbuild.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const watch = process.argv.includes('--watch');
const prod = process.argv.includes('--prod') || process.env.NODE_ENV === 'production';
fs.rmSync('dist', { recursive: true, force: true });

const common = { loader: { '.txt': 'text' }, bundle: true, sourcemap: !prod, minify: prod, logLevel: 'warning', target: 'es2023' };

await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js', platform: 'node', format: 'cjs', external: ['electron', 'electron-updater'] });
await build({ ...common, entryPoints: { ui: 'src/preload/ui.ts', internal: 'src/preload/internal.ts', gate: 'src/preload/gate.ts' }, outdir: 'dist/preload', platform: 'node', format: 'cjs', external: ['electron'] });
await build({ ...common, entryPoints: ['src/ui/ui.ts'], outfile: 'dist/ui/ui.js', platform: 'browser', format: 'iife' });

const pages = fs.readdirSync('src/pages').filter(f => f.endsWith(".ts") && !f.endsWith(".d.ts") && f !== 'common.ts' && f !== 'game.ts');
await build({ ...common, entryPoints: Object.fromEntries(pages.map(p => [path.basename(p, '.ts'), `src/pages/${p}`])), outdir: 'dist/pages', platform: 'browser', format: 'iife' });

for (const [from, to] of [['src/ui', 'dist/ui'], ['src/pages', 'dist/pages']]) {
  for (const f of fs.readdirSync(from)) if (/\.(html|css)$/.test(f)) fs.copyFileSync(path.join(from, f), path.join(to, f));
}
console.log('build ok' + (prod ? ' (production)' : ''));
