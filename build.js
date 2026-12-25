import { cp, rm } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const serve = process.argv.includes('--serve');
await rm('dist', { recursive: true, force: true });
await cp('public', 'dist', { recursive: true });
for (const f of ['league-spartan/files/league-spartan-latin-700-normal', 'league-spartan/files/league-spartan-latin-ext-700-normal', 'inter/files/inter-latin-500-normal', 'inter/files/inter-latin-ext-500-normal']) {
  await cp(`node_modules/@fontsource/${f}.woff2`, `dist/fonts/${f.split('/').pop()}.woff2`);
}

const options = {
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: !serve,
  sourcemap: serve,
  format: 'iife',
  target: 'es2021',
  define: { DEV: String(serve) },
  outfile: 'dist/main.js',
};

if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: 'dist', port: 5188 });
  console.log(`http://localhost:${port}`);
} else {
  await esbuild.build(options);
  console.log('Built to dist/');
}
