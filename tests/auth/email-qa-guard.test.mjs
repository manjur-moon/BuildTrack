import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertEmailQa, assertEmailQaDelivery, emailQaOrigin } from '../../src/server/auth/email-qa-guard.mjs';
const good={NODE_ENV:'development',BUILDTRACK_EMAIL_QA:'yes',DATABASE_URL:'postgresql://qa:pass@localhost:5433/buildtrack_email_qa',BUILDTRACK_EMAIL_QA_INBOX:'qa.test@gmail.com',BUILDTRACK_EMAIL_QA_RUN:'btqa-12345678',SMTP_USER:'sender@gmail.com',SMTP_FROM:'sender@gmail.com',SMTP_HOST:'smtp.gmail.com',SMTP_PORT:'587',SMTP_SECURE:'false',SMTP_PASSWORD:'abcdefghijklmnop',BETTER_AUTH_URL:emailQaOrigin,BUILDTRACK_BOOTSTRAP_ENABLED:'no'};
test('only two run-specific aliases and isolated origin are permitted',()=>{
 const {recipient,expiredRecipient}=assertEmailQa(good);
 assert.equal(recipient,'qa.test+btqa-12345678@gmail.com');
 assert.equal(expiredRecipient,'qa.test+btqa-12345678-expired@gmail.com');
 for(const to of [recipient,expiredRecipient]) assert.doesNotThrow(()=>assertEmailQaDelivery(good,to,emailQaOrigin+'/login'));
 for(const to of ['qa.test@gmail.com','outside@gmail.com',recipient+',outside@gmail.com','owner@buildtrack.example.test']) assert.throws(()=>assertEmailQaDelivery(good,to,emailQaOrigin+'/login'));
 for(const url of ['https://example.com/login','http://127.0.0.1:3000/login','http://x@127.0.0.1:3300/login']) assert.throws(()=>assertEmailQaDelivery(good,recipient,url));
});
test('rejects production, wrong or routed DB and absent opt-in',()=>{
 for(const change of [{NODE_ENV:'production'},{BUILDTRACK_EMAIL_QA:'no'},{DATABASE_URL:'postgres://u:p@neon.tech:5433/buildtrack_email_qa'},{DATABASE_URL:'postgres://u:p@localhost:5433/buildtrack_dev'},{DATABASE_URL:good.DATABASE_URL+'?host=remote'},{DATABASE_URL:good.DATABASE_URL+'?schema=public&schema=public'},{BUILDTRACK_BOOTSTRAP_ENABLED:'yes'}]) assert.throws(()=>assertEmailQa({...good,...change}));
});
test('rejects unexpected sender, malformed aliases and unsafe SMTP',()=>{
 for(const change of [{SMTP_HOST:'smtp.example.org'},{SMTP_PORT:'25'},{SMTP_SECURE:'true'},{SMTP_FROM:'other@gmail.com'},{SMTP_PASSWORD:'short'},{BUILDTRACK_EMAIL_QA_INBOX:'a@gmail.com,b@gmail.com'},{BUILDTRACK_EMAIL_QA_INBOX:'a+alias@gmail.com'},{BUILDTRACK_EMAIL_QA_RUN:'bad'}]) assert.throws(()=>assertEmailQa({...good,...change}));
});
