interface JwtPayload {
  exp?: unknown;
  role?: unknown;
  sub?: unknown;
  email?: unknown;
  [key: string]: unknown;
}

/** Decode a JWT payload without verifying its signature (the API remains authoritative). */
export function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some(part => !part)) return null;

    const base64Url = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64Url.padEnd(Math.ceil(base64Url.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded));
    return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : null;
  } catch {
    return null;
  }
}

/** A usable session token must be a well-formed JWT with a future expiry. */
export function isValidJwt(token: string | null | undefined): token is string {
  if (!token) return false;
  const payload = decodeJwtPayload(token);
  return typeof payload?.exp === 'number'
    && Number.isFinite(payload.exp)
    && payload.exp * 1000 > Date.now();
}

export function clearStoredAuth(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}
