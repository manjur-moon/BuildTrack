import { assertEmailQa, emailQaOrigin } from '../src/server/auth/email-qa-guard.mjs';
import { randomBytes } from 'node:crypto';
async function main() {
  const { recipient } = assertEmailQa(process.env);
  // Never inherit a live auth signing secret; this smoke email has no token.
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString('base64url');
  const { sendAuthEmail } = await import('../src/server/auth/email');
  await sendAuthEmail(recipient, `BuildTrack QA SMTP probe ${process.env.BUILDTRACK_EMAIL_QA_RUN}`, `${emailQaOrigin}/login`);
  console.log('PASS Gmail accepted SMTP message over required TLS. Confirm actual inbox delivery manually.');
}
main().catch((error: unknown)=>{
  const e = error as {code?:unknown;responseCode?:unknown};
  const code = typeof e?.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : 'CHECK_CONFIGURATION';
  const status = typeof e?.responseCode === 'number' ? e.responseCode : undefined;
  console.error('SMTP QA FAILED', { code, status });
  process.exitCode=1;
});
