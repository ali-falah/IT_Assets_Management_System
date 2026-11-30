import { environment } from '../../../environments/environment';

/** Resolve backend-relative private file paths against the active build's API base. */
export function resolveAssetImageUrl(url?: string | null): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const base = environment.apiUrl.replace(/\/+$/, '');
  return `${base}/${url.replace(/^\/+/, '')}`;
}
