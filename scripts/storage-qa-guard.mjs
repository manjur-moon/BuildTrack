export const qaBucket = 'buildtrack-storage-qa';
export function assertStorageQa(env) {
  if (env.NODE_ENV === 'production' || env.BUILDTRACK_STORAGE_QA !== 'yes') throw Error('Explicit local storage QA opt-in required.');
  if (env.MEDIA_S3_BUCKET !== qaBucket) throw Error('Only buildtrack-storage-qa bucket is permitted.');
  let u;
  try { u = new URL(env.MEDIA_S3_ENDPOINT ?? ''); } catch { throw Error('Explicit Supabase S3 endpoint required.'); }
  if (u.protocol !== 'https:' || !/^[a-z0-9]{10,64}\.storage\.supabase\.co$/.test(u.hostname) || u.port || u.username || u.password || u.search || u.hash || u.pathname !== '/storage/v1/s3') throw Error('Use the direct HTTPS Supabase storage endpoint ending in /storage/v1/s3.');
  if (!/^[a-z]{2}-[a-z]+-\d+$/.test(env.MEDIA_S3_REGION ?? '') || env.MEDIA_S3_FORCE_PATH_STYLE !== 'true' || !env.MEDIA_S3_ACCESS_KEY_ID?.trim() || !env.MEDIA_S3_SECRET_ACCESS_KEY?.trim()) throw Error('Explicit S3 region, path style and credentials required.');
  return u;
}
export function assertStorageQaDatabase(env) {
  assertStorageQa(env);
  let u;
  try { u = new URL(env.DATABASE_URL ?? ''); } catch { throw Error('Explicit local storage QA database URL required.'); }
  if (!['postgres:', 'postgresql:'].includes(u.protocol) || !['localhost','127.0.0.1'].includes(u.hostname) || u.port !== '5433' || u.pathname !== '/buildtrack_storage_qa' || u.hash || [...u.searchParams].some(([k,v])=>k!=='schema'||v!=='public') || u.searchParams.getAll('schema').length>1) throw Error('Only local port 5433 /buildtrack_storage_qa is permitted.');
  return u;
}
