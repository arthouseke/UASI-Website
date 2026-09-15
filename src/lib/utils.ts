export { cn } from "cn"
/**
 * RFC-4122 v4 UUID that works in every browser context.
 * `crypto.randomUUID()` is secure-context-only (HTTPS or localhost); on plain
 * HTTP to a LAN IP or a tunnel it is `undefined`, and calling it throws
 * "crypto.randomUUID is not a function". Fall back to `crypto.getRandomValues`
 * (available in insecure contexts too), then a Math.random v4-shape last.
 */
export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    try {
      const b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    } catch { /* fall back to the Math.random shape */ }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

