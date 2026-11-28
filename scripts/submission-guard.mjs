/** Only an explicitly selected, dedicated synthetic Neon database may be seeded. */
export const submissionDatabase = 'buildtrack_submission';
/** @param {NodeJS.ProcessEnv} env */
export function assertSubmissionTarget(env) {
  if (env.NODE_ENV === 'production' || env.BUILDTRACK_SUBMISSION_SEED !== 'yes') throw Error('Explicit non-production submission opt-in required.');
  let url;
  try { url = new URL(env.DATABASE_URL ?? ''); } catch { throw Error('Explicit submission database URL required.'); }
  const host = env.BUILDTRACK_SUBMISSION_HOST;
  if (!host || !/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)+\.neon\.tech$/.test(host) || host.split('.')[0].includes('-pooler') || url.hostname !== host) throw Error('Use the explicitly confirmed direct Neon endpoint.');
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || (url.port && url.port !== '5432') || url.pathname !== '/' + submissionDatabase || url.hash || !url.username || !url.password) throw Error('Only the dedicated submission database with credentials is permitted.');
  if (url.searchParams.getAll('sslmode').length !== 1 || url.searchParams.get('sslmode') !== 'verify-full' || [...url.searchParams].some(([k])=>k!=='sslmode')) throw Error('Require sslmode=verify-full and no other URL options.');
  // Prevent ambient libpq/pg settings from changing connection routing or TLS.
  for (const key of ['PGHOST','PGHOSTADDR','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSERVICE','PGSERVICEFILE','PGSSLMODE','PGSSLROOTCERT','PGSSLCERT','PGSSLKEY','PGOPTIONS','NODE_TLS_REJECT_UNAUTHORIZED']) if (env[key]) throw Error('Clear conflicting connection environment: '+key);
  return url;
}
/** @param {NodeJS.ProcessEnv} env @param {readonly string[]} roles */
export function submissionPasswords(env, roles) {
  const values = roles.map(role => {
    const value = env['BUILDTRACK_SUBMISSION_PASSWORD_'+role.toUpperCase()];
    if (!value || value.length < 24 || value.length > 128 || value.trim() !== value) throw Error('Supply a unique 24–128 character password for '+role+'.');
    if (value === env.BUILDTRACK_DEMO_PASSWORD) throw Error('Do not reuse the local demo password.');
    return value;
  });
  if (new Set(values).size !== values.length) throw Error('Submission role passwords must differ.');
  return values;
}
