// Bundles index.html + css/*.css + js/** into one self-contained dist/index.html
import { build, transform } from 'esbuild';
import fs from 'node:fs';

let html = fs.readFileSync('index.html', 'utf8');
const links = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)">\n?/g)];
const css = links.map((m) => fs.readFileSync(m[1], 'utf8')).join('\n');
const { code: minCss } = await transform(css, { loader: 'css', minify: true });
const { outputFiles } = await build({
  entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'iife', write: false,
});
const js = outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

for (const m of links) html = html.replace(m[0], '');
html = html.replace('</head>', () => `<style>${minCss}</style></head>`);
html = html.replace(/<script type="module" src="js\/main.js"><\/script>/, () => `<script>${js}</script>`);

// inline local images (assets/*) so dist/index.html stays one self-contained file
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif' };
html = html.replace(/src="(assets\/[^"]+)"/g, (m, p) => {
  const type = MIME[p.split('.').pop().toLowerCase()] || 'application/octet-stream';
  return `src="data:${type};base64,${fs.readFileSync(p).toString('base64')}"`;
});

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
// the Download CV buttons link to this file, so it must sit next to dist/index.html too
// project media referenced from the database by path (assets/projects/…) must sit next to dist/index.html
if (fs.existsSync('assets/projects')) fs.cpSync('assets/projects', 'dist/assets/projects', { recursive: true });
if (fs.existsSync('Nour_Sahlia_CV.pdf')) fs.copyFileSync('Nour_Sahlia_CV.pdf', 'dist/Nour_Sahlia_CV.pdf');
console.log(`dist/index.html — ${(html.length / 1024).toFixed(1)} KB`);
