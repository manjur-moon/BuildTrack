import { createHash } from 'node:crypto';

// Private, operator-controlled HTTPS scanner. Never submit invoices to public
// malware-sharing services. No configured scanner means no PDF publication.
function configuration(env) {
  try {
    const url = new URL(env.BUILDTRACK_PDF_SCANNER_URL ?? '');
    const token = env.BUILDTRACK_PDF_SCANNER_TOKEN ?? '';
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        !/^[A-Za-z0-9._~-]{32,512}$/.test(token)) return null;
    return { url: url.href, token };
  } catch { return null; }
}
export function pdfScannerConfigured(env = process.env) { return configuration(env) !== null; }
export function isScannedPdfKey(key) { return /\.scanned-v1\.pdf$/.test(key); }

/** @returns {Promise<'clean'|'blocked'|'unavailable'>} */
export async function scanPdf(bytes, env = process.env, request = fetch) {
  const cfg = configuration(env);
  if (!cfg || !bytes.byteLength || bytes.byteLength > 8 * 1024 * 1024) return 'unavailable';
  const digest = createHash('sha256').update(bytes).digest('hex');
  try {
    const response = await request(cfg.url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000),
      headers: { authorization: `Bearer ${cfg.token}`, 'content-type': 'application/pdf', 'x-content-sha256': digest },
      body: new Uint8Array(bytes),
    });
    if (!response.ok || !response.body || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel(); return 'unavailable';
    }
    // Limit provider response size as well as input size.
    const reader = response.body.getReader();
    const chunks = []; let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { await reader.cancel(); return 'unavailable'; }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock(); }
    const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!result || result.sha256 !== digest) return 'unavailable';
    if (result.verdict === 'clean') return 'clean';
    if (result.verdict === 'infected' || result.verdict === 'unscannable') return 'blocked';
    return 'unavailable';
  } catch { return 'unavailable'; }
}
