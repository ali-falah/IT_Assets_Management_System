export interface OfflineRequestInput {
  url: string;
  method: string;
  body?: unknown;
}

const MODIFYING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SENSITIVE_KEYS = new Set([
  'password',
  'passwd',
  'newpassword',
  'currentpassword',
  'oldpassword',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'secret'
]);

function containsSensitiveData(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsSensitiveData);
  if (!value || typeof value !== 'object') return false;

  return Object.entries(value).some(([key, nestedValue]) => {
    const normalizedKey = key.toLowerCase().replace(/[^a-z]/g, '');
    return SENSITIVE_KEYS.has(normalizedKey) || containsSensitiveData(nestedValue);
  });
}

function isFormDataOrFile(body: unknown): boolean {
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  return typeof Blob !== 'undefined' && body instanceof Blob;
}

/** Auth, uploads and requests carrying credentials must never enter the offline queue. */
export function canQueueOfflineRequest(request: OfflineRequestInput): boolean {
  if (!MODIFYING_METHODS.has(request.method.toUpperCase())) return false;

  const path = request.url.split(/[?#]/, 1)[0].toLowerCase();
  if (/\/auth\/(login|register|logout)(?:\/|$)/.test(path)) return false;
  if (/\/files\/upload(?:\/|$)/.test(path)) return false;
  if (/[?&](?:password|passwd|token|access_token|refresh_token|authorization)=/i.test(request.url)) return false;
  if (isFormDataOrFile(request.body) || containsSensitiveData(request.body)) return false;

  return true;
}
