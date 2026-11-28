import { assertSubmissionTarget } from "./submission-guard.mjs";
import { assertDemoTarget } from "./demo-seed-guard";

// Read-only, with dedicated local or submission target validation. Unlike the initial seed check, this tolerates normal
// demo usage and validates minimum counts within the main organization alone.
async function main() {
  const args=process.argv.slice(2);
  if (args.length>1 || args.some(a=>a!=="--submission")) throw Error("Unexpected verification argument");
  const submission=args.includes("--submission");
  if(submission) assertSubmissionTarget(process.env);
  else assertDemoTarget(process.env, "enterprise");
  const { prisma } = await import("../src/server/db/client");
  try {
    const result = await prisma.$transaction(async tx => {
      const org = await tx.organization.findUniqueOrThrow({where:{slug:"buildtrack-demo"},select:{id:true}});
      const where = { organizationId:org.id };
      const counts = {
        projects:await tx.project.count({where:{...where,archivedAt:null}}),
        tasks:await tx.task.count({where:{...where,archivedAt:null,project:{is:{archivedAt:null}}}}),
        contractors:await tx.contractorCompany.count({where}),
        expenses:await tx.expense.count({where}),
        materials:await tx.material.count({where:{...where,archivedAt:null}}),
      };
      const differences=await tx.$queryRaw<{count:bigint}[]>`SELECT COUNT(*) AS count FROM "SiteInventory" i LEFT JOIN (SELECT "inventoryId", "organizationId", SUM("quantityDelta") AS total FROM "StockMovement" GROUP BY "inventoryId", "organizationId") m ON m."inventoryId"=i.id AND m."organizationId"=i."organizationId" WHERE i."organizationId"=${org.id} AND i."onHand"<>COALESCE(m.total,0)`;
      const legacyPdfs = await tx.fileAttachment.count({where:{...where,mimeType:"application/pdf",status:"READY",deletedAt:null,NOT:{objectKey:{endsWith:".scanned-v1.pdf"}}}});
      return {counts, inventoryMismatches:Number(differences[0]?.count??-1n), legacyPdfs};
    }, {isolationLevel:"RepeatableRead",timeout:60000});
    const minima={projects:10,tasks:100,contractors:20,expenses:50,materials:30};
    for (const name of Object.keys(minima) as (keyof typeof minima)[]) console.log(`${name}: ${result.counts[name]}/${minima[name]} ${result.counts[name]>=minima[name]?"PASS":"FAIL"}`);
    console.log(`Inventory balance mismatches: ${result.inventoryMismatches}`);
    console.log(`Legacy PDFs awaiting security review: ${result.legacyPdfs}`);
    if(Object.keys(minima).some(name=>result.counts[name as keyof typeof minima]<minima[name as keyof typeof minima])||result.inventoryMismatches!==0||result.legacyPdfs!==0) throw Error("Data acceptance failed. No data was changed.");
    console.log(`${submission?"SUBMISSION":"LOCAL"} RELEASE DATA CHECK PASSED — no records modified.`);
  } finally {await prisma.$disconnect();}
}
main().catch(()=>{console.error("Release data check failed. Verify the isolated enterprise database and printed counts; no data was modified.");process.exitCode=1;});
