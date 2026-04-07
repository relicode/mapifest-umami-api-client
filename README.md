# mapifest-umami-api-client

A lean, dependency-free reimplementation of [`@umami/api-client`](https://github.com/umami-software/api-client).
Built for Bun, but also ships Node ESM/CJS and a separate Browser ESM bundle.

## Why

The upstream `@umami/api-client` depends on `next-basics`, which transitively
pulls in a vulnerable version of Next.js. This package keeps the same public
method surface but has **zero runtime dependencies** — only Bun built-ins,
`node:crypto`, and the Web Platform `fetch`.

## Install

```bash
bun add mapifest-umami-api-client
# or
npm install mapifest-umami-api-client
```

## Usage

```ts
import { createUmamiApiClient } from 'mapifest-umami-api-client';

// API key auth (works in Node and the browser, never loads node:crypto)
const client = createUmamiApiClient({
  apiEndpoint: 'https://umami.example.com/api',
  apiKey: process.env.UMAMI_API_KEY,
});

const websites = await client.getWebsites();

// Secret + userId auth (Node only — uses HMAC + AES-GCM)
const authed = createUmamiApiClient({
  apiEndpoint: 'https://umami.example.com/api',
  secret: process.env.UMAMI_API_CLIENT_SECRET,
  userId: process.env.UMAMI_API_CLIENT_USER_ID,
});
```

`getClient()` is a convenience factory that defaults from environment
variables: `UMAMI_API_CLIENT_USER_ID`, `UMAMI_API_CLIENT_SECRET`,
`UMAMI_API_CLIENT_ENDPOINT`, `UMAMI_API_KEY`.

## Browser builds

The browser bundle (`dist/index.browser.js`, selected via the `browser`
condition in `package.json#exports`) substitutes a throw-on-use stub for the
crypto module, so importing it does not pull in `node:crypto` or `Buffer`.
Browser consumers must authenticate with `apiKey`.

## Differences from upstream

- `executeRoute` (the route-table dispatcher) is intentionally not implemented.
- `ApiResponse<T>` is properly generic (upstream's was non-generic but used as
  if it were).
- `setApiEndPoint` is exposed as an alias of `setApiEndpoint` for drop-in
  compatibility with the upstream casing.

## Scripts

```bash
bun test            # run the test suite
bun run typecheck   # tsc --noEmit
bun run build       # produce dist/ bundles + .d.ts
```
