import { cp, rm } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const serve = process.argv.includes('--serve');
await rm('dist', { recursive: true, force: true });
await cp('public', 'dist', { recursive: true });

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
