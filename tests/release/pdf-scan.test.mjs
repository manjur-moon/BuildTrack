import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pdfScannerConfigured, scanPdf, isScannedPdfKey } from '../../src/server/expense-documents/pdf-scan.mjs';
const env = { BUILDTRACK_PDF_SCANNER_URL: 'https://scanner.example.test/scan', BUILDTRACK_PDF_SCANNER_TOKEN: 'x'.repeat(32) };
const bytes = Buffer.from('%PDF-1.4\nsynthetic\n%%EOF\n');
const sha256 = createHash('sha256').update(bytes).digest('hex');
const response = (verdict, digest = sha256) => Response.json({ verdict, sha256: digest });
test('scanner configuration requires HTTPS and explicit secret; rejects URL credentials, query and fragment', () => {
  assert.equal(pdfScannerConfigured(env), true);
  for (const url of ['', 'http://scanner.example.test/scan', 'https://a:b@scanner.example.test/scan', 'https://scanner.example.test/scan?key=secret', 'https://scanner.example.test/scan#token']) assert.equal(pdfScannerConfigured({...env,BUILDTRACK_PDF_SCANNER_URL:url}),false);
  assert.equal(pdfScannerConfigured({...env,BUILDTRACK_PDF_SCANNER_TOKEN:'short'}),false);
});
test('missing scanner or over-limit input never makes network request', async () => {
  let requests = 0;
  const transport = async () => { requests++; return response('clean'); };
  assert.equal(await scanPdf(bytes,{},transport),'unavailable');
  assert.equal(await scanPdf(Buffer.alloc(8*1024*1024+1),env,transport),'unavailable');
  assert.equal(requests,0);
});
test('clean verdict binds the exact bytes, bearer and digest; disables redirects', async () => {
  const result = await scanPdf(bytes,env,async (url,opts) => {
    assert.equal(url,env.BUILDTRACK_PDF_SCANNER_URL);
    assert.equal(opts.headers.authorization,`Bearer ${env.BUILDTRACK_PDF_SCANNER_TOKEN}`);
    assert.equal(opts.headers['x-content-sha256'],sha256);
    assert.equal(opts.headers['content-type'],'application/pdf');
    assert.equal(opts.redirect,'error');
    assert.deepEqual(Buffer.from(opts.body),bytes);
    return response('clean');
  });
  assert.equal(result,'clean');
});
test('infected and unscannable are blocked; wrong digest is unavailable', async () => {
  for (const verdict of ['infected','unscannable']) assert.equal(await scanPdf(bytes,env,async()=>response(verdict)),'blocked');
  assert.equal(await scanPdf(bytes,env,async()=>response('clean','0'.repeat(64))),'unavailable');
  assert.equal(await scanPdf(bytes,env,async()=>response('unknown')),'unavailable');
});
test('transport error, HTTP error, malformed JSON and oversized reply fail closed', async () => {
  for (const transport of [async()=>{throw Error('network');},async()=>new Response('error',{status:503}),async()=>new Response('{',{headers:{'content-type':'application/json'}}),async()=>Response.json({verdict:'clean',sha256,pad:'x'.repeat(4096)})]) assert.equal(await scanPdf(bytes,env,transport),'unavailable');
});
test('legacy PDF keys do not qualify for downloads',()=>{
  assert.equal(isScannedPdfKey('expense-documents/a/b/c.pdf'),false);
  assert.equal(isScannedPdfKey('expense-documents/a/b/c.scanned-v1.pdf'),true);
});
