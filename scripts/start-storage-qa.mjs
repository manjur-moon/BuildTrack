import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { assertStorageQaDatabase } from './storage-qa-guard.mjs';
assertStorageQaDatabase(process.env);
const env={...process.env,NODE_ENV:'development',BETTER_AUTH_URL:'http://127.0.0.1:3200',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url'),BUILDTRACK_BOOTSTRAP_ENABLED:'no',SMTP_HOST:'127.0.0.1',SMTP_PORT:'1',SMTP_SECURE:'false',SMTP_USER:'',SMTP_PASSWORD:'',SMTP_FROM:'BuildTrack QA <qa@example.test>'};
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3200'],{stdio:'inherit',env});
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>child.kill(signal));
child.on('error',()=>{console.error('Storage QA server failed to start.');process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
