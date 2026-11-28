import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const seed=readFileSync(new URL('../../scripts/seed-demo.ts',import.meta.url),'utf8');
const expansion=readFileSync(new URL('../../scripts/enterprise-demo-data.ts',import.meta.url),'utf8');
test('enterprise opt-in checks target before importing database and expands inside existing transaction',()=>{assert.ok(seed.indexOf('assertDemoTarget(process.env, "enterprise")')<seed.indexOf('import("../src/server/db/client")'));assert.ok(seed.indexOf('await expandEnterprise(tx,')>seed.indexOf('$transaction(async tx'));assert.ok(seed.indexOf('await verifyEnterprise(tx,organizationId)')<seed.indexOf('Demo seed committed'));});
test('enterprise verification counts only main organization and reconciles stock',()=>{assert.match(expansion,/const where=\{organizationId\}/);assert.match(expansion,/contractorCompany\.count\(\{where\}\)/);assert.match(expansion,/assertEnterpriseCounts\(counts\)/);assert.match(expansion,/SUM\("quantityDelta"\)/);assert.match(expansion,/replacementOfId:\{not:null\}/);});
test('seed does not delete or fake storage and uses real credential hashes',()=>{assert.doesNotMatch(expansion,/deleteMany|\bTRUNCATE\b|\bDROP TABLE\b|fileAttachment\.create|sendMail\(/);assert.match(expansion,/providerId:"credential",password:hashes\[i\]/);});
