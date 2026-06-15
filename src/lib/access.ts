// Control de acceso por passphrase única (single-user).
//
// No se guarda la passphrase en la cookie: se firma un token con HMAC-SHA256
// usando la passphrase como clave, con expiración embebida. El middleware (Edge)
// y las rutas verifican el token con Web Crypto, que funciona en ambos runtimes.
//
// Si ACCESS_PASSPHRASE no está seteada, el gate queda deshabilitado (dev local
// sin fricción), igual que el resto de integraciones del proyecto.

export const ACCESS_COOKIE = 'nc_access';
export const ACCESS_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

function getSecret(): string | undefined {
  const secret = process.env.ACCESS_PASSPHRASE;
  return secret && secret.length > 0 ? secret : undefined;
}

export function isAccessConfigured(): boolean {
  return !!getSecret();
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(key: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return toBase64Url(signature);
}

// Comparación de tiempo constante para evitar timing attacks.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

export function verifyPassphrase(input: string): boolean {
  const secret = getSecret();
  if (!secret || typeof input !== 'string') return false;
  return safeEqual(input, secret);
}

export async function createSessionToken(ttlMs: number = ACCESS_TTL_MS): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error('ACCESS_PASSPHRASE not configured');
  const exp = String(Date.now() + ttlMs);
  const signature = await hmac(secret, exp);
  return `${exp}.${signature}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<boolean> {
  const secret = getSecret();
  if (!secret || !token) return false;
  const dot = token.indexOf('.');
  if (dot < 0) return false;
  const exp = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!/^\d+$/.test(exp)) return false;
  const expected = await hmac(secret, exp);
  if (!safeEqual(signature, expected)) return false;
  return Number(exp) > Date.now();
}
