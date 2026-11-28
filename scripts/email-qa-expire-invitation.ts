import { assertEmailQa } from '../src/server/auth/email-qa-guard.mjs';
async function main() {
  const { expiredRecipient } = assertEmailQa(process.env);
  const { prisma } = await import('../src/server/db/client');
  try {
    await prisma.$transaction(async tx=>{
      const org = await tx.organization.findUnique({where:{slug:'buildtrack-demo'},select:{id:true}});
      if (!org) throw Error('QA organization missing');
      const user = await tx.user.findUnique({where:{email:expiredRecipient},select:{id:true}});
      if (user) throw Error('Expiry test must use an unregistered QA alias');
      const invitations = await tx.invitation.findMany({where:{organizationId:org.id,email:expiredRecipient,status:'pending',expiresAt:{gt:new Date()}},select:{id:true}});
      if (invitations.length!==1) throw Error('Exactly one fresh pending QA invitation required');
      const id = invitations[0].id;
      const expired = new Date(Date.now()-60000);
      const proof = await tx.verification.updateMany({where:{identifier:`buildtrack:registration:${id}`,expiresAt:{gt:new Date()}},data:{expiresAt:expired}});
      if (proof.count!==1) throw Error('Expected one unexpired registration proof');
      // Expire only the proof; the invitation remains pending. This tests the proof check independently.
    });
    console.log('PASS QA registration proof expired. Submit the original invitation link; registration must fail.');
  } finally { await prisma.$disconnect(); }
}
main().catch(()=>{console.error('Expiry fixture failed. Verify the fresh expired-recipient invitation and QA target. No partial update committed.');process.exitCode=1;});
