import {
  createCipheriv,
  createHash,
  createHmac,
  pbkdf2Sync,
  randomBytes,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const KEY_LENGTH = 32;
const PBKDF2_ITERATIONS = 10_000;
const PBKDF2_DIGEST = 'sha512';

const HASH_ALGO = 'sha512';

export const hash = (...args: string[]): string =>
  createHash(HASH_ALGO).update(args.join('')).digest('hex');

const base64UrlEncode = (input: Buffer | string): string => {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
};

/**
 * Sign a payload as a JWT (HS256). Matches `jsonwebtoken.sign(payload, secret)`
 * including the automatic `iat` claim.
 */
export const createToken = (payload: Record<string, unknown>, secret: string): string => {
  const header = { alg: 'HS256', typ: 'JWT' };
  const fullPayload = { iat: Math.floor(Date.now() / 1000), ...payload };

  const headerEncoded = base64UrlEncode(JSON.stringify(header));
  const payloadEncoded = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${headerEncoded}.${payloadEncoded}`;

  const signature = createHmac('sha256', secret).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(signature)}`;
};

const getKey = (password: string, salt: Buffer): Buffer =>
  pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LENGTH, PBKDF2_DIGEST);

/**
 * AES-256-GCM encrypt with PBKDF2-derived key. Output layout matches
 * `next-basics`: base64(salt || iv || tag || ciphertext).
 */
export const encrypt = (value: string, secret: string): string => {
  const iv = randomBytes(IV_LENGTH);
  const salt = randomBytes(SALT_LENGTH);
  const key = getKey(secret, salt);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return Buffer.concat([salt, iv, tag, encrypted]).toString('base64');
};

/**
 * Create a secure auth token compatible with the Umami server: a JWT signed
 * with the hashed secret, then AES-GCM encrypted with the same secret.
 */
export const createSecureToken = (payload: Record<string, unknown>, secret: string): string =>
  encrypt(createToken(payload, secret), secret);
