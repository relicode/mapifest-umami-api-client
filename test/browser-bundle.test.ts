import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';

const distDir = resolve(import.meta.dir, '..', 'dist');
const browserBundle = resolve(distDir, 'index.browser.js');
const nodeEsmBundle = resolve(distDir, 'index.js');

const skipUnlessBuilt = (path: string): string | null => {
  if (!existsSync(path)) {
    console.warn(`[skip] ${path} not built yet — run \`bun run build\` first.`);
    return null;
  }
  return readFileSync(path, 'utf8');
};

describe('browser bundle artifact', () => {
  test('contains no node:crypto, Buffer, or pbkdf2 references', () => {
    const bundle = skipUnlessBuilt(browserBundle);
    if (bundle === null) return;

    expect(bundle).not.toContain('node:crypto');
    expect(bundle).not.toContain('pbkdf2');
    expect(bundle).not.toContain('createCipheriv');
    expect(bundle).not.toContain('createHmac');
    // The crypto.ts source uses Buffer.from / Buffer.concat. The browser stub
    // does not.
    expect(bundle).not.toContain('Buffer.from');
    expect(bundle).not.toContain('Buffer.concat');
  });

  test('contains the crypto-stub error string (proves substitution happened)', () => {
    const bundle = skipUnlessBuilt(browserBundle);
    if (bundle === null) return;

    expect(bundle).toContain('not available in browser builds');
  });
});

describe('node esm bundle artifact', () => {
  test('still imports node:crypto for full auth support', () => {
    const bundle = skipUnlessBuilt(nodeEsmBundle);
    if (bundle === null) return;

    expect(bundle).toContain('node:crypto');
    expect(bundle).not.toContain('not available in browser builds');
  });
});
