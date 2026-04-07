import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createDecipheriv, pbkdf2Sync } from 'node:crypto';
import { API_KEY_HEADER, createUmamiApiClient } from '../src/index.js';
import { buildUrl, getQueryString } from '../src/internal/url.js';
import { createSecureToken, hash } from '../src/internal/crypto.js';

type Captured = {
  url: string;
  init: RequestInit | undefined;
};

const realFetch = globalThis.fetch;
let captured: Captured[] = [];
let nextResponse: () => Response = () =>
  new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

beforeEach(() => {
  captured = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(input), init });
    return nextResponse();
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  nextResponse = () =>
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
});

describe('url helpers', () => {
  test('getQueryString skips undefined and null', () => {
    expect(getQueryString({ a: 1, b: undefined, c: null, d: 'x' })).toBe('a=1&d=x');
  });

  test('buildUrl appends only when there are params', () => {
    expect(buildUrl('http://x/y')).toBe('http://x/y');
    expect(buildUrl('http://x/y', { a: 1 })).toBe('http://x/y?a=1');
  });

  test('buildUrl encodes values', () => {
    expect(buildUrl('http://x/y', { q: 'hello world' })).toBe('http://x/y?q=hello%20world');
  });
});

describe('crypto', () => {
  test('hash is stable sha512 hex', () => {
    expect(hash('foo')).toBe(
      'f7fbba6e0636f890e56fbbf3283e524c6fa3204ae298382d624741d0dc6638326e282c41be5e4254d8820772c5518a2c5a8c0c7f7eda19594a7eb539453e1ed7',
    );
    expect(hash('a', 'b', 'c')).toBe(hash('abc'));
  });

  // Locks down the byte layout that the Umami server (via `next-basics`)
  // expects: base64(salt[64] || iv[16] || tag[16] || ciphertext), with the key
  // derived via PBKDF2-SHA512(secret, salt, 10_000, 32). If this round-trip
  // breaks, the server cannot decrypt our Bearer tokens.
  test('createSecureToken is byte-compatible with next-basics layout', () => {
    const secret = 'topsecret';
    const hashedSecret = hash(secret);
    const payload = { userId: 'user-1' };
    const token = createSecureToken(payload, hashedSecret);

    const buf = Buffer.from(token, 'base64');
    const salt = buf.subarray(0, 64);
    const iv = buf.subarray(64, 80);
    const tag = buf.subarray(80, 96);
    const ciphertext = buf.subarray(96);

    const key = pbkdf2Sync(hashedSecret, salt, 10_000, 32, 'sha512');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const jwt = decipher.update(ciphertext, undefined, 'utf8') + decipher.final('utf8');

    const [, payloadB64, signatureB64] = jwt.split('.');
    expect(payloadB64).toBeDefined();
    expect(signatureB64).toBeDefined();
    const claims = JSON.parse(Buffer.from(payloadB64!, 'base64url').toString('utf8'));
    expect(claims.userId).toBe('user-1');
    expect(typeof claims.iat).toBe('number');
  });
});

describe('createUmamiApiClient', () => {
  test('GET attaches api key header and builds query string', async () => {
    const client = createUmamiApiClient({
      apiEndpoint: 'https://example.com/api',
      apiKey: 'secret-key',
    });

    const res = await client.getWebsites({ page: 2, pageSize: 10 });

    expect(res.ok).toBe(true);
    expect(captured).toHaveLength(1);
    const call = captured[0]!;
    expect(call.url).toBe('https://example.com/api/websites?page=2&pageSize=10');
    expect(call.init?.method).toBe('GET');
    const headers = call.init?.headers as Record<string, string>;
    expect(headers[API_KEY_HEADER]).toBe('secret-key');
    expect(headers['Accept']).toBe('application/json');
  });

  test('POST sends JSON body', async () => {
    const client = createUmamiApiClient({
      apiEndpoint: 'https://example.com/api',
      apiKey: 'k',
    });

    await client.createWebsite({ name: 'site', domain: 'site.com' });

    const call = captured[0]!;
    expect(call.url).toBe('https://example.com/api/websites');
    expect(call.init?.method).toBe('POST');
    expect(call.init?.body).toBe(JSON.stringify({ name: 'site', domain: 'site.com' }));
  });

  test('DELETE works with path params', async () => {
    const client = createUmamiApiClient({ apiEndpoint: 'https://x', apiKey: 'k' });
    await client.deleteWebsite('abc-123');
    const call = captured[0]!;
    expect(call.url).toBe('https://x/websites/abc-123');
    expect(call.init?.method).toBe('DELETE');
  });

  test('userId option produces a Bearer authorization header', async () => {
    const client = createUmamiApiClient({
      apiEndpoint: 'https://x',
      secret: 'topsecret',
      userId: 'user-1',
    });
    await client.getMe();
    const call = captured[0]!;
    const headers = call.init?.headers as Record<string, string>;
    expect(headers['authorization']).toMatch(/^Bearer .+/);
  });

  test('non-2xx responses surface as ok:false with error text', async () => {
    nextResponse = () => new Response('boom', { status: 500 });
    const client = createUmamiApiClient({ apiEndpoint: 'https://x', apiKey: 'k' });
    const res = await client.getWebsites();
    expect(res.ok).toBe(false);
    expect(res.status).toBe(500);
    expect(res.error).toBe('boom');
  });

  test('setApiEndpoint and setApiKey update closure state', async () => {
    const client = createUmamiApiClient();
    client.setApiEndpoint('https://later.example/api');
    client.setApiKey('rotated');
    await client.heartbeat();
    const call = captured[0]!;
    expect(call.url).toBe('https://later.example/api/heartbeat');
    const headers = call.init?.headers as Record<string, string>;
    expect(headers[API_KEY_HEADER]).toBe('rotated');
  });

  test('lazy auth: setSecret + setAuthToken produce a Bearer header on next call', async () => {
    const client = createUmamiApiClient({ apiEndpoint: 'https://x' });
    client.setSecret('topsecret');
    client.setAuthToken({ userId: 'user-2' });
    await client.getMe();
    const call = captured[0]!;
    const headers = call.init?.headers as Record<string, string>;
    expect(headers['authorization']).toMatch(/^Bearer .+/);
  });

  test('concurrent requests share one Bearer (no race window)', async () => {
    const client = createUmamiApiClient({
      apiEndpoint: 'https://x',
      secret: 'topsecret',
      userId: 'user-3',
    });
    await Promise.all([client.getMe(), client.getMe(), client.getMe()]);
    expect(captured).toHaveLength(3);
    const auths = captured.map(c => (c.init?.headers as Record<string, string>)['authorization']);
    for (const a of auths) expect(a).toMatch(/^Bearer .+/);
    // All concurrent calls must share the same cached token, otherwise we
    // either burned crypto cycles or worse, raced and dropped a header.
    expect(new Set(auths).size).toBe(1);
  });

  test('throws a clear error when secret is set but userId is missing', async () => {
    const client = createUmamiApiClient({ apiEndpoint: 'https://x', secret: 's' });
    await expect(client.getMe()).rejects.toThrow(/cannot build Bearer token/);
  });

  test('throws a clear error when userId is set but secret is missing', async () => {
    const client = createUmamiApiClient({ apiEndpoint: 'https://x', userId: 'u' });
    await expect(client.getMe()).rejects.toThrow(/cannot build Bearer token/);
  });

  test('setApiEndPoint alias matches setApiEndpoint for upstream parity', async () => {
    const client = createUmamiApiClient({ apiKey: 'k' });
    client.setApiEndPoint('https://aliased.example/api');
    await client.heartbeat();
    expect(captured[0]!.url).toBe('https://aliased.example/api/heartbeat');
  });

  test('failed bearer computation is evicted so the next call can retry', async () => {
    // Simulate a transient crypto failure by replacing `loadCrypto` indirectly:
    // we use a subclass-like wrapper that forces resolveBearer to throw once.
    // The cleanest way to trigger computeBearer failure is to pass an invalid
    // pendingAuthData that JSON.stringify cannot serialize, e.g. a BigInt or
    // circular reference. We use a circular reference here.
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const client = createUmamiApiClient({ apiEndpoint: 'https://x', secret: 's' });
    client.setAuthToken(circular);
    await expect(client.getMe()).rejects.toThrow();
    // Swap to a valid auth token — if the rejected promise were still cached,
    // the second call would also throw. It must not.
    client.setAuthToken({ userId: 'user-after-retry' });
    await client.getMe();
    const headers = captured[captured.length - 1]!.init?.headers as Record<string, string>;
    expect(headers['authorization']).toMatch(/^Bearer .+/);
  });

  test('caller-supplied headers override closure auth', async () => {
    const client = createUmamiApiClient({
      apiEndpoint: 'https://x',
      secret: 'topsecret',
      userId: 'user-1',
      apiKey: 'closure-key',
    });
    await client.get('me', undefined, {
      authorization: 'Bearer caller-token',
      [API_KEY_HEADER]: 'caller-key',
    });
    const headers = captured[0]!.init?.headers as Record<string, string>;
    expect(headers['authorization']).toBe('Bearer caller-token');
    expect(headers[API_KEY_HEADER]).toBe('caller-key');
  });
});

describe('browser crypto stub', () => {
  test('all exports throw a clear error', async () => {
    const stub = await import('../src/internal/crypto.browser.js');
    expect(() => stub.hash('x')).toThrow(/not available in browser builds/);
    expect(() => stub.createToken({}, 's')).toThrow(/not available in browser builds/);
    expect(() => stub.encrypt('v', 's')).toThrow(/not available in browser builds/);
    expect(() => stub.createSecureToken({}, 's')).toThrow(/not available in browser builds/);
  });
});
