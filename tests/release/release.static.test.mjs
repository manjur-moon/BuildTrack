import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const read = p=>readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);}
test('all cookie-authenticated custom mutation routes explicitly check origin',()=>{
  const root=new URL('../../src/app/api/v1/',import.meta.url);
  const files=walk(fileURLToPath(root)).filter(f=>f.endsWith('route.ts'));
  for(const file of files){
    const s=readFileSync(file,'utf8');
    if(file.endsWith(join('auth','register','route.ts')))continue; // unauthenticated proof-based registration
    if(/export async function (POST|PATCH|PUT|DELETE)\(/.test(s)) assert.match(s,/assertSameOrigin\(request\)/,file);
  }
});
test('invites target explicit active organization and owner membership',()=>{
  const s=read('src/app/api/v1/auth/invitations/route.ts');
  assert.match(s,/session.session.activeOrganizationId/);
  assert.match(s,/where: \{ organizationId, userId: session.user.id, disabledAt: null, role: "owner" \}/);
});
test('PDF publication requires scanner verdict and old PDF downloads are blocked',()=>{
  const s=read('src/server/media/storage.ts');
  assert.ok(s.indexOf('await scanPdf(input)')<s.indexOf('Body: input, ContentType: mimeType'));
  assert.match(s,/verdict !== "clean"/);
  assert.match(s,/mimeType === "application\/pdf" && !isScannedPdfKey\(key\)/);
  assert.match(read('src/server/expense-documents/service.ts'),/pdfScannerConfigured\(\)/);
});
test('permanent storage compatibility and reset session revocation configured',()=>{
  const s=read('src/server/media/storage.ts');
  assert.match(s,/requestChecksumCalculation: "WHEN_REQUIRED"/);
  assert.match(s,/responseChecksumValidation: "WHEN_REQUIRED"/);
  assert.match(read('src/server/auth/auth.ts'),/revokeSessionsOnPasswordReset: true/);
});
test('bounded JSON reader and defensive headers are present',()=>{
  const s=read('src/server/api/validation.ts');
  assert.match(s,/size \+= value.byteLength/);assert.match(s,/reader.cancel\(/);assert.doesNotMatch(s,/await request.text\(/);
  const h=read('next.config.ts');for(const v of ['nosniff','DENY','no-referrer','frame-ancestors','/reset-password','no-store'])assert.ok(h.includes(v),v);
});
