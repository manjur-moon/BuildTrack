import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { assertStorageQa, qaBucket } from './storage-qa-guard.mjs';

// A small, valid synthetic PDF; no external or personal documents.
function pdfFixture() {
  let text = '%PDF-1.4\n';
  const stream = 'BT /F1 16 Tf 40 100 Td (BuildTrack QA - synthetic invoice) Tj ET\n';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 180] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`];
  const offsets = [0];
  for (const [i, object] of objects.entries()) { offsets.push(Buffer.byteLength(text)); text += `${i+1} 0 obj\n${object}\nendobj\n`; }
  const xref = Buffer.byteLength(text);
  text += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(text);
}
let stage = 'guard';
async function main() {
  const endpoint = assertStorageQa(process.env);
  // Import the real application functions only after checking the target.
  const storage = await import('../src/server/media/storage');
  const { pdfScannerConfigured } = await import('../src/server/expense-documents/pdf-scan.mjs');
  const { default: sharp } = await import('sharp');
  const run = randomUUID();
  const prefix = `qa-probe/${run}/`;
  const keys = new Set<string>();
  const key = (name:string) => { const value=prefix+name; keys.add(value); return value; };
  const fetchSafe = (url:string, init:RequestInit={}) => fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(20000)});
  async function put(k:string, bytes:Buffer, mime:'image/png'|'application/pdf') {
    const {uploadUrl,uploadHeaders,expiresInSeconds}=await storage.presignStagingUpload(k,mime);
    assert.equal(expiresInSeconds,120);
    const res=await fetchSafe(uploadUrl,{method:'PUT',headers:uploadHeaders,body:new Uint8Array(bytes)});
    assert.ok(res.ok,`Presigned PUT HTTP ${res.status}`);
    await res.body?.cancel();
  }
  async function rejected(url:string) {
    const res=await fetchSafe(url);
    await res.body?.cancel();
    assert.ok([400,401,403,404].includes(res.status),`Expected access rejection; HTTP ${res.status}`);
  }
  async function invalid(fn:()=>Promise<unknown>) {
    await assert.rejects(fn,(error:unknown)=>typeof error==='object'&&error!==null&&'status' in error&&error.status===422,'Expected application validation HTTP 422');
  }
  try {
    stage='generate fixtures';
    const png=await sharp({create:{width:64,height:48,channels:3,background:'#236458'}}).png().toBuffer();
    const pdf=pdfFixture();
    await mkdir('.buildtrack-storage-qa',{recursive:true});
    await writeFile('.buildtrack-storage-qa/qa-photo.png',png);
    await writeFile('.buildtrack-storage-qa/qa-invoice.pdf',pdf);
    console.log(`QA probe ${run}`);
    stage='image upload and normalization';
    const imageStaging=key('photo.pending'), imageFinal=key('photo.webp');
    await put(imageStaging,png,'image/png');
    const image=await storage.sanitizeAndPublish(imageStaging,imageFinal,'image/png',png.length);
    const imageUrl=await storage.signedPrivateView(imageFinal);
    const imgRes=await fetchSafe(imageUrl);
    assert.ok(imgRes.ok,`Signed image GET HTTP ${imgRes.status}`);
    assert.match(imgRes.headers.get('content-type')??'',/^image\/webp(?:;|$)/i);
    const imageBytes=Buffer.from(await imgRes.arrayBuffer());
    assert.equal(imageBytes.length,image.bytes);
    const meta=await sharp(imageBytes).metadata();
    assert.equal(meta.format,'webp'); assert.equal(meta.width,64); assert.equal(meta.height,48); assert.equal(meta.exif,undefined);
    console.log('PASS image upload, WebP normalization and signed viewing');
    stage='PDF upload and signed download';
    const pdfStaging=key('invoice.pending'), pdfFinal=key('invoice.scanned-v1.pdf');
    await put(pdfStaging,pdf,'application/pdf');
    let privateUrl=imageUrl, privateKey=imageFinal;
    if (pdfScannerConfigured()) {
      const doc=await storage.publishExpenseDocument(pdfStaging,pdfFinal,'application/pdf',pdf.length);
      assert.equal(doc.mimeType,'application/pdf'); assert.equal(doc.bytes,pdf.length);
      const pdfUrl=await storage.signedExpenseDownload(pdfFinal,'application/pdf');
      const pdfRes=await fetchSafe(pdfUrl);
      assert.ok(pdfRes.ok,`Signed PDF GET HTTP ${pdfRes.status}`);
      assert.match(pdfRes.headers.get('content-type')??'',/^application\/pdf(?:;|$)/i);
      assert.match(pdfRes.headers.get('content-disposition')??'',/^attachment(?:;|$)/i);
      assert.deepEqual(Buffer.from(await pdfRes.arrayBuffer()),pdf);
      privateUrl=pdfUrl; privateKey=pdfFinal;
      console.log('PASS scanned PDF upload, download disposition and exact byte equality');
    } else {
      await assert.rejects(()=>storage.publishExpenseDocument(pdfStaging,pdfFinal,'application/pdf',pdf.length),{status:503});
      console.log('PASS PDF fails closed without configured scanner (positive PDF scanning NOT verified)');
    }
    await assert.rejects(()=>storage.signedExpenseDownload(key('legacy.pdf'),'application/pdf'),{status:503});
    stage='private access';
    const unsigned=new URL(privateUrl); unsigned.search='';
    await rejected(unsigned.href);
    const tampered=new URL(privateUrl); const signature=tampered.searchParams.get('X-Amz-Signature'); assert.ok(signature);
    tampered.searchParams.set('X-Amz-Signature',(signature[0]==='0'?'1':'0')+signature.slice(1));
    await rejected(tampered.href);
    // Check the public REST URL as well as the S3 endpoint. A bucket accidentally
    // configured public may serve the object via REST despite rejecting unsigned S3.
    const publicUrl=new URL(`/storage/v1/object/public/${qaBucket}/${privateKey}`,endpoint.origin.replace('.storage.supabase.co','.supabase.co'));
    await rejected(publicUrl.href);
    console.log('PASS unsigned, tampered and public REST requests rejected');
    stage='invalid content';
    const bad=Buffer.from('synthetic invalid content');
    const badImage=key('invalid-image.pending'), badPdf=key('invalid-pdf.pending');
    await put(badImage,bad,'image/png'); await invalid(()=>storage.sanitizeAndPublish(badImage,key('invalid.webp'),'image/png',bad.length));
    await put(badPdf,bad,'application/pdf'); await invalid(()=>storage.publishExpenseDocument(badPdf,key('invalid.pdf'),'application/pdf',bad.length));
    await invalid(()=>storage.publishExpenseDocument(pdfStaging,key('wrong-size.pdf'),'application/pdf',pdf.length+1));
    console.log('PASS invalid image, invalid PDF and incorrect declared size rejected');
    stage='signed URL expiration';
    const expiring=privateKey===pdfFinal?await storage.signedExpenseDownload(pdfFinal,'application/pdf'):await storage.signedPrivateView(imageFinal);
    assert.equal(new URL(expiring).searchParams.get('X-Amz-Expires'),'60');
    console.log('Checking actual signed URL expiration (65 seconds)...');
    await sleep(65000); await rejected(expiring);
    console.log('PASS expired signed download rejected');
  } finally {
    let failed=0;
    for (const k of keys) { try { await storage.deleteStoredObject(k); } catch { failed++; } }
    if (failed) { console.error(`Cleanup incomplete: inspect ${qaBucket}/${prefix} (${failed} keys).`); process.exitCode=1; }
    else console.log('PASS probe object cleanup (only this run’s keys)');
  }
  if (!process.exitCode) console.log('STORAGE PROBE PASSED — browser and RBAC verification still required.');
}
main().catch(error=>{
  // Never print SDK requests, signed URLs, credentials or raw exceptions.
  const name=error instanceof Error?error.name:'Error';
  const safeName=/^[A-Za-z0-9_]{1,64}$/.test(name)?name:'Error';
  const message=error instanceof Error&&/^((Presigned PUT|Signed image GET|Signed PDF GET) HTTP \d+|Expected access rejection; HTTP \d+)$/.test(error.message)?` (${error.message})`:'';
  console.error(`STORAGE PROBE FAILED at ${stage}: ${safeName}${message}`);
  process.exitCode=1;
});
