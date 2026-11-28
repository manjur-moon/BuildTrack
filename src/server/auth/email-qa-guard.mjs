/** Local-only real email QA. No secrets are returned or printed. */
export const emailQaOrigin = 'http://127.0.0.1:3300';
export function assertEmailQa(env) {
  if (env.BUILDTRACK_EMAIL_QA !== 'yes' || env.NODE_ENV === 'production') throw Error('Explicit non-production email QA opt-in required.');
  let db;
  try { db = new URL(env.DATABASE_URL ?? ''); } catch { throw Error('Explicit email QA database URL required.'); }
  if (!['postgres:', 'postgresql:'].includes(db.protocol) || !['localhost','127.0.0.1'].includes(db.hostname) || db.port !== '5433' || db.pathname !== '/buildtrack_email_qa' || db.hash || [...db.searchParams].some(([k,v])=>k!=='schema'||v!=='public') || db.searchParams.getAll('schema').length>1) throw Error('Only local port 5433 /buildtrack_email_qa is permitted.');
  const inbox = (env.BUILDTRACK_EMAIL_QA_INBOX ?? '').trim().toLowerCase();
  const run = env.BUILDTRACK_EMAIL_QA_RUN ?? '';
  const gmail = /^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/;
  if (!gmail.test(inbox) || !/^btqa-[a-z0-9]{8,20}$/.test(run)) throw Error('Specify your own base Gmail inbox and a unique btqa run ID.');
  const sender = env.SMTP_USER ?? '';
  if (!gmail.test(sender) || env.SMTP_FROM !== sender || env.SMTP_HOST !== 'smtp.gmail.com' || env.SMTP_PORT !== '587' || env.SMTP_SECURE !== 'false' || !/^[a-zA-Z0-9]{16}$/.test(env.SMTP_PASSWORD ?? '')) throw Error('Explicit Gmail SMTP sender, matching From, port 587 and app password required.');
  if (env.BETTER_AUTH_URL !== emailQaOrigin || env.BUILDTRACK_BOOTSTRAP_ENABLED !== 'no') throw Error('Email QA requires isolated origin and bootstrap disabled.');
  const base = inbox.split('@')[0];
  const recipient = `${base}+${run}@gmail.com`;
  const expiredRecipient = `${base}+${run}-expired@gmail.com`;
  return { recipient, expiredRecipient };
}
export function assertEmailQaDelivery(env, to, link) {
  const { recipient, expiredRecipient } = assertEmailQa(env);
  if (![recipient, expiredRecipient].includes(to.trim().toLowerCase())) throw Error('Recipient is not allowlisted for email QA.');
  let url;
  try { url = new URL(link); } catch { throw Error('Invalid QA email link.'); }
  if (url.origin !== emailQaOrigin || url.username || url.password) throw Error('Only the isolated QA application may appear in email links.');
}
