#!/usr/bin/env bun
import { rm } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import type { BunPlugin } from 'bun';

// All paths are anchored to the package root (where this script lives) so the
// build produces identical output regardless of the cwd it was invoked from.
const packageRoot = import.meta.dir;
const srcEntry = resolve(packageRoot, 'src/index.ts');
const distDir = resolve(packageRoot, 'dist');
const cryptoBrowserStub = resolve(packageRoot, 'src/internal/crypto.browser.ts');

// Swap the Node crypto module for the throw-on-use browser stub during the
// browser build. The match is permissive so it works whether bun hands the
// plugin the original specifier ('./internal/crypto.js') or the resolved
// absolute path.
const cryptoBrowserAlias: BunPlugin = {
  name: 'crypto-browser-alias',
  setup(build) {
    build.onResolve({ filter: /(^|\/)internal\/crypto(\.js|\.ts)?$/ }, () => ({
      path: cryptoBrowserStub,
    }));
  },
};

const buildOrThrow = async (label: string, config: Parameters<typeof Bun.build>[0]) => {
  const result = await Bun.build(config);
  if (!result.success) {
    console.error(`✗ ${label} failed`);
    for (const log of result.logs) console.error(log);
    throw new Error(`build step "${label}" failed`);
  }
  const totalBytes = result.outputs.reduce((sum, o) => sum + o.size, 0);
  const files = result.outputs.map(o => relative(packageRoot, o.path)).join(', ');
  console.log(`✓ ${label} (${(totalBytes / 1024).toFixed(2)} KB) → ${files}`);
};

try {
  await rm(distDir, { recursive: true, force: true });

  await buildOrThrow('node esm', {
    entrypoints: [srcEntry],
    outdir: distDir,
    naming: 'index.js',
    target: 'node',
    format: 'esm',
    minify: true,
  });

  await buildOrThrow('node cjs', {
    entrypoints: [srcEntry],
    outdir: distDir,
    naming: 'index.cjs',
    target: 'node',
    format: 'cjs',
    minify: true,
  });

  await buildOrThrow('browser esm', {
    entrypoints: [srcEntry],
    outdir: distDir,
    naming: 'index.browser.js',
    target: 'browser',
    format: 'esm',
    minify: true,
    plugins: [cryptoBrowserAlias],
  });
} catch (err) {
  // Any partial build failure should wipe dist so we never ship a half-built
  // set of artifacts (e.g. a fresh esm but a stale cjs from a prior run).
  await rm(distDir, { recursive: true, force: true }).catch(() => {});
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

// Type declarations are emitted separately by tsc — kicked off from the
// `build` npm script after this file finishes.
console.log('✓ bundles complete');
