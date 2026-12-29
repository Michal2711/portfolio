/**
 * Copies dist/ to dist-portable/ with relative addresses, so the site also
 * works from a subfolder. Run after `npm run build`.
 */
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const TARGET = 'dist-portable';
rmSync(TARGET, { recursive: true, force: true });
cpSync('dist', TARGET, { recursive: true });

for (const name of readdirSync(TARGET, { recursive: true })) {
  if (!/\.(html|css|js)$/.test(name)) continue;
  const file = join(TARGET, name);
  const up = relative(dirname(file), TARGET);
  const root = up ? `${up}/` : './';
  let text = readFileSync(file, 'utf8');
  if (name.endsWith('.html')) text = text.replace(/((?:href|src|-url)=")\/(?!\/)/g, `$1${root}`);
  if (name.endsWith('.css')) text = text.replace(/url\((["']?)\/assets\//g, 'url($1./');
  if (name.endsWith('.js')) {
    text = text.replace(/(["'`])\/assets\/([\w.-]+)\1/g, 'new URL("./$2",import.meta.url).href');
    // Files that the bundler loads ahead of time.
    if (name.includes('preload-helper')) {
      const prefix = 'return`/`+e';
      if (!text.includes(prefix)) throw new Error('The bundler changed its preload helper.');
      text = text.replace(prefix, 'return new URL("../"+e,import.meta.url).href');
    }
  }
  writeFileSync(file, text);
}
