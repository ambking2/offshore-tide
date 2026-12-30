import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const shell = fs.readFileSync(path.join(dir, 'shell.html'), 'utf8');
const jsDir = path.join(dir, 'js');
const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
const parts = files.map(f => `\n// ===== ${f} =====\n` + fs.readFileSync(path.join(jsDir, f), 'utf8'));
const js = "(function(){\n" + parts.join('\n') + "\n})();\n";
const out = shell.replace('/*__JS__*/', () => js);
const target = process.argv[2] || process.env.OFFSHORE_OUT || path.join(dir, '..', 'offshore-tide.html');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out, 'utf8');
fs.writeFileSync(path.join(dir, 'bundle.js'), js, 'utf8');
console.log('Built', target, (out.length / 1024).toFixed(1) + ' KB;', files.length, 'JS parts;', js.split('\n').length, 'JS lines');
