import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Portable preview for testing from disk. Keep unpublished installers next to
// this output, outside public/ and the deployed Vite distribution.
const folder = resolve(process.argv[2] ?? 'dist-ssr/download-preview');
const bundle = await build({
  configFile: false,
  plugins: [react()],
  mode: 'portable',
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  publicDir: false,
  build: {
    write: false,
    lib: { name: 'BlackmamerPreview', entry: 'src/download/main.tsx', formats: ['iife'] },
  },
});
const output = [bundle].flat().flatMap((build) => build.output);
const script = output.find((chunk) => chunk.type === 'chunk');
const style = output.find((asset) => asset.fileName.endsWith('.css'));
if (!script || !style) throw Error('Missing preview script or styles');
const license = await readFile('public/download-assets/OFL.txt', 'utf8');
const html = (await readFile('download/index.html', 'utf8'))
  .replace('</head>', () => '<style>' + style.source + '</style>\n<!-- ' + license + ' -->\n</head>')
  .replace(
    /<script type="module".*?<\/script>/,
    () => '<script>' + script.code.replace(/<\/script/gi, '<\\/script') + '</script>',
  );
await mkdir(folder, { recursive: true });
await writeFile(resolve(folder, 'Blackmamer-Download.html'), html);
