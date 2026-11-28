import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertSubmissionTarget, submissionPasswords } from '../../scripts/submission-guard.mjs';
const host='ep-test-a1.c-5.ap-southeast-1.aws.neon.tech';
const valid={BUILDTRACK_SUBMISSION_SEED:'yes',BUILDTRACK_SUBMISSION_HOST:host,DATABASE_URL:`postgresql://test:fake@${host}/buildtrack_submission?sslmode=verify-full`};
test('accepts a specifically selected direct Neon database with strict TLS',()=>assert.equal(assertSubmissionTarget(valid).pathname,'/buildtrack_submission'));
test('rejects existing database, local, wrong host, pooled endpoint, TLS downgrade or routing options',()=>{
  for(const url of [valid.DATABASE_URL.replace('buildtrack_submission','neondb'),valid.DATABASE_URL.replace(host,'localhost'),valid.DATABASE_URL.replace(host,'ep-other.c-5.ap-southeast-1.aws.neon.tech'),valid.DATABASE_URL.replace('ep-test-a1','ep-test-a1-pooler'),valid.DATABASE_URL.replace('verify-full','require'),valid.DATABASE_URL+'&host=localhost',valid.DATABASE_URL+'&sslmode=verify-full',valid.DATABASE_URL.replace('/buildtrack_submission','/other')])assert.throws(()=>assertSubmissionTarget({...valid,DATABASE_URL:url}));
  const pool=host.replace('ep-test-a1','ep-test-a1-pooler');assert.throws(()=>assertSubmissionTarget({...valid,BUILDTRACK_SUBMISSION_HOST:pool,DATABASE_URL:valid.DATABASE_URL.replace(host,pool)}));
});
test('requires opt-in, non-production and no ambient routing/TLS overrides',()=>{
  for(const env of [{BUILDTRACK_SUBMISSION_SEED:'no'},{NODE_ENV:'production'},{BUILDTRACK_SUBMISSION_HOST:''},{PGHOST:'localhost'},{NODE_TLS_REJECT_UNAUTHORIZED:'0'}])assert.throws(()=>assertSubmissionTarget({...valid,...env}));
});
test('requires distinct long passwords for every evaluator role',()=>{
  const roles=['owner','admin'];const passwords={BUILDTRACK_SUBMISSION_PASSWORD_OWNER:'A'.repeat(24),BUILDTRACK_SUBMISSION_PASSWORD_ADMIN:'B'.repeat(24)};
  assert.deepEqual(submissionPasswords(passwords,roles),['A'.repeat(24),'B'.repeat(24)]);
  for(const extra of [{BUILDTRACK_SUBMISSION_PASSWORD_ADMIN:'short'},{BUILDTRACK_SUBMISSION_PASSWORD_ADMIN:'A'.repeat(24)},{BUILDTRACK_DEMO_PASSWORD:'A'.repeat(24)}])assert.throws(()=>submissionPasswords({...passwords,...extra},roles));
  assert.throws(()=>submissionPasswords({},roles));
});
test('submission mode guards before importing database and retains local mode plus transaction checks',()=>{
  const seed=readFileSync(new URL('../../scripts/seed-demo.ts',import.meta.url),'utf8');
  assert.ok(seed.indexOf('assertSubmissionTarget(process.env)')<seed.indexOf('import("../src/server/db/client")'));
  assert.match(seed,/else if \(enterprise\) assertDemoTarget\(process.env, "enterprise"\)/);
  assert.match(seed,/submissionPasswords\(process.env, demoRoles\)/);assert.match(seed,/randomBytes\(32\)/);
  assert.match(seed,/LOCK TABLE "organization", "user"/);assert.match(seed,/tx.organization.count\(\)/);assert.match(seed,/await verifyEnterprise\(tx,organizationId\)/);
  assert.doesNotMatch(seed,/deleteMany|\bTRUNCATE\b|\bDROP TABLE\b/);
});
