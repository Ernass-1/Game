import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['web/app.ts'], bundle: true, format: 'iife', minify: true, write: false, charset: 'utf8' });
mkdirSync('dist', { recursive: true });
const html = readFileSync('web/index.html', 'utf8');
writeFileSync('dist/preview.html', html.replace('<!--SCRIPT-->', () => `<script>${r.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`));

// The desktop app loads the script from its own file, which its security policy requires.
mkdirSync('dist/app', { recursive: true });
writeFileSync('dist/app/app.js', r.outputFiles[0].text);
writeFileSync('dist/app/index.html', html.replace('<!--SCRIPT-->', '<script src="app.js"></script>'));
