import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const seed=readFileSync(new URL('../../scripts/seed-demo.ts',import.meta.url),'utf8');
test('seed target validated before dynamic database import',()=>{assert.ok(seed.indexOf('assertDemoTarget(process.env)')<seed.indexOf('import("../src/server/db/client")'));assert.doesNotMatch(seed,/import\s+["']dotenv/);});
test('seed uses one transaction with an empty-database guard and no destructive commands',()=>{assert.match(seed,/\$transaction\(async tx/);assert.match(seed,/LOCK TABLE "organization", "user"/);assert.match(seed,/tx\.organization\.count\(\)/);assert.doesNotMatch(seed,/deleteMany|\bTRUNCATE\b|\bDROP TABLE\b/);});
test('credential hashes and synthetic email addresses only; no fabricated file objects',()=>{assert.match(seed,/hashPassword\(password\)/);assert.match(seed,/providerId:"credential",password:hash/);assert.doesNotMatch(seed,/fileAttachment\.create|sendMail\(|signUpEmail\(/);});
