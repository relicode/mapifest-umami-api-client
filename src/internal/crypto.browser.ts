/**
 * Browser-build replacement for `./crypto.ts`. The Node implementation depends
 * on `node:crypto` and `Buffer`, neither of which exists in the browser. The
 * client only loads this module when an auth token must be computed (i.e. the
 * caller passed `secret`/`userId` or called `setSecret`/`setAuthToken`).
 *
 * Browser consumers should authenticate via `apiKey` instead, which never
 * touches this module at all.
 */

const browserUnsupported = (name: string): never => {
  throw new Error(
    `mapifest-umami-api-client: ${name}() is not available in browser builds. ` +
      'Use apiKey authentication, or import the package from a Node environment.',
  );
};

export const hash = (..._args: string[]): string => browserUnsupported('hash');

export const createToken = (
  _payload: Record<string, unknown>,
  _secret: string,
): string => browserUnsupported('createToken');

export const encrypt = (_value: string, _secret: string): string =>
  browserUnsupported('encrypt');

export const createSecureToken = (
  _payload: Record<string, unknown>,
  _secret: string,
): string => browserUnsupported('createSecureToken');
