import { randomUUID, randomBytes } from "node:crypto";
import { assertDemoTarget, assertDemoPassword, demoEmail, demoRoles, type DemoRole } from "./demo-seed-guard";
import { assertSubmissionTarget, submissionPasswords } from "./submission-guard.mjs";
import { expandEnterprise, verifyEnterprise } from "./enterprise-demo-data";
import { contractorNames } from "./enterprise-demo-plan";
import { dhakaDate } from "../src/server/milestones/rules";

/** No dotenv import: the DB URL must be intentionally supplied by the operator. */
async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !["--enterprise", "--submission", "--verify"].includes(arg)) || new Set(args).size !== args.length) throw new Error("Unknown or duplicate seed arguments");
  const submission = args.includes("--submission");
  if (submission && args.includes("--enterprise")) throw new Error("Choose one seed mode");
  const enterprise = submission || args.includes("--enterprise");
  const verifyOnly = args.includes("--verify");
  if (submission) assertSubmissionTarget(process.env);
  else if (enterprise) assertDemoTarget(process.env, "enterprise");
  else assertDemoTarget(process.env);
  const { prisma } = await import("../src/server/db/client");
  try {
    if (!verifyOnly) {
      const { hashPassword } = await import("better-auth/crypto");
      const hashes = new Map<DemoRole,string>();
      const enterpriseHashes:string[]=[];
      if (submission) {
        const passwords = submissionPasswords(process.env, demoRoles);
        for (const [i,role] of demoRoles.entries()) hashes.set(role, await hashPassword(passwords[i]));
        // Extra contractor identities remain usable as assignment fixtures, but
        // their high-entropy credentials are not printed or shared.
        for (let i=0;i<contractorNames.length;i++) enterpriseHashes.push(await hashPassword(randomBytes(32).toString("base64url")));
      } else {
        const password = process.env.BUILDTRACK_DEMO_PASSWORD;
        assertDemoPassword(password);
        // Separate salts for each local QA account.
        for (const role of demoRoles) hashes.set(role, await hashPassword(password));
        if(enterprise) for(let i=0;i<contractorNames.length;i++) enterpriseHashes.push(await hashPassword(password));
      }
      const now = new Date();
      const anchor = new Date(`${dhakaDate(now)}T00:00:00.000Z`);
      const date = (days:number) => new Date(anchor.getTime() + days * 86_400_000);
      await prisma.$transaction(async tx => {
        // Serialize seed invocations and reject any existing identity or tenant.
        await tx.$executeRaw`LOCK TABLE "organization", "user" IN SHARE ROW EXCLUSIVE MODE`;
        if (await tx.organization.count() || await tx.user.count() || await tx.verification.count()) throw new Error("Demo database must be empty. Nothing overwritten; use --verify for the initial snapshot.");
        const a = await tx.organization.create({data:{name:"BuildTrack Demo Construction",slug:"buildtrack-demo"}});
        const b = await tx.organization.create({data:{name:"Independent Demo Tenant",slug:"buildtrack-demo-outside"}});
        for (const org of [a,b]) await tx.organizationSettings.create({data:{organizationId:org.id}});
        const members = new Map<DemoRole,string>();
        for (const role of demoRoles) {
          const user = await tx.user.create({data:{name:`Demo ${role}`,email:demoEmail(role),emailVerified:true}});
          const hash = hashes.get(role); if (!hash) throw new Error("Missing generated hash");
          await tx.account.create({data:{userId:user.id,accountId:user.id,providerId:"credential",password:hash}});
          const member = await tx.member.create({data:{organizationId:role === "outside" ? b.id : a.id,userId:user.id,role:role === "owner" || role === "outside" ? "owner" : "member"}});
          members.set(role,member.id);
        }
        function member(role:DemoRole) { const id=members.get(role); if (!id) throw new Error("Missing member"); return id; }
        const organizationId=a.id, owner=member("owner"), manager=member("manager"), engineer=member("engineer"), finance=member("finance"), contractor=member("contractor");
        const project=await tx.project.create({data:{organizationId,name:"Demo Residential Tower",code:"DEMO-001",location:"Dhaka",startDate:date(-60),expectedEndDate:date(120),status:"ACTIVE",managerMembershipId:manager}});
        const restricted=await tx.project.create({data:{organizationId,name:"Demo Restricted Warehouse",code:"DEMO-002",location:"Gazipur",startDate:date(-90),expectedEndDate:date(-5),status:"ACTIVE"}});
        const foreign=await tx.project.create({data:{organizationId:b.id,name:"Foreign Tenant Project",code:"DEMO-001",location:"Chattogram",startDate:date(-30),expectedEndDate:date(90),status:"ACTIVE"}});
        const projectId=project.id;
        const site=await tx.constructionSite.create({data:{organizationId,projectId,name:"Tower Site A",location:"Dhaka",status:"ACTIVE"}});
        const otherSite=await tx.constructionSite.create({data:{organizationId,projectId,name:"Tower Site B",location:"Dhaka",status:"ACTIVE"}});
        const siteId=site.id;
        for (const membershipId of [manager,engineer,contractor]) await tx.projectMember.create({data:{organizationId,projectId,membershipId}});
        await tx.siteAssignment.create({data:{organizationId,projectId,siteId,membershipId:engineer}});
        await tx.operationalRoleAssignment.createMany({data:[
          {organizationId,membershipId:member("admin"),grantedByMembershipId:owner,role:"ADMIN",scope:"ORGANIZATION"},
          {organizationId,membershipId:finance,grantedByMembershipId:owner,role:"FINANCE_MANAGER",scope:"ORGANIZATION"},
          {organizationId,membershipId:manager,grantedByMembershipId:owner,role:"PROJECT_MANAGER",scope:"PROJECT",projectId},
          {organizationId,membershipId:engineer,grantedByMembershipId:owner,role:"SITE_ENGINEER",scope:"SITE",projectId,siteId},
          {organizationId,membershipId:contractor,grantedByMembershipId:owner,role:"CONTRACTOR",scope:"PROJECT",projectId},
        ]});
        const company=await tx.contractorCompany.create({data:{organizationId,name:"Demo Structural Works",status:"ACTIVE"}});
        await tx.contractorUser.create({data:{organizationId,contractorId:company.id,membershipId:contractor}});
        await tx.projectContractorAssignment.create({data:{organizationId,projectId,contractorId:company.id,assignedByMembershipId:owner}});
        const base={organizationId,projectId,siteId,createdByMembershipId:owner,createdAt:date(-45)};
        const completed=await tx.task.create({data:{...base,title:"Site surveying",status:"COMPLETED",progressPercent:100,startsOn:date(-40),dueOn:date(-25),completedAt:date(-27)}});
        const active=await tx.task.create({data:{...base,title:"Foundation reinforcement",status:"IN_PROGRESS",priority:"HIGH",progressPercent:50,startsOn:date(-14),dueOn:date(-2)}});
        const review=await tx.task.create({data:{...base,title:"Inspect foundation formwork",status:"REVIEW",progressPercent:90,startsOn:date(-7),dueOn:date(3)}});
        const blocked=await tx.task.create({data:{...base,title:"Concrete pour",status:"TODO",priority:"CRITICAL",startsOn:date(4),dueOn:date(10)}});
        const todo=await tx.task.create({data:{...base,title:"Prepare safety checklist",status:"TODO",dueOn:date(5)}});
        await tx.task.create({data:{...base,siteId:otherSite.id,title:"Site B electrical inspection",dueOn:date(10)}});
        await tx.task.create({data:{organizationId,projectId:restricted.id,title:"Warehouse private task",dueOn:date(-4),createdByMembershipId:owner}});
        await tx.task.create({data:{organizationId:b.id,projectId:foreign.id,title:"Foreign tenant private task",dueOn:date(10),createdByMembershipId:member("outside")}});
        await tx.taskDependency.create({data:{organizationId,projectId,predecessorTaskId:active.id,successorTaskId:blocked.id}});
        for (const [taskId,membershipId] of [[completed.id,engineer],[active.id,contractor],[review.id,engineer],[blocked.id,contractor],[todo.id,engineer]]) await tx.taskAssignment.create({data:{organizationId,projectId,taskId,membershipId}});
        await tx.taskStatusHistory.createMany({data:[
          {organizationId,taskId:completed.id,fromStatus:"TODO",toStatus:"IN_PROGRESS",actorMembershipId:engineer,changedAt:date(-40)},
          {organizationId,taskId:completed.id,fromStatus:"IN_PROGRESS",toStatus:"REVIEW",actorMembershipId:engineer,changedAt:date(-28)},
          {organizationId,taskId:completed.id,fromStatus:"REVIEW",toStatus:"COMPLETED",actorMembershipId:manager,changedAt:date(-27)},
          {organizationId,taskId:active.id,fromStatus:"TODO",toStatus:"IN_PROGRESS",actorMembershipId:contractor,changedAt:date(-14)},
          {organizationId,taskId:review.id,fromStatus:"TODO",toStatus:"IN_PROGRESS",actorMembershipId:engineer,changedAt:date(-7)},
          {organizationId,taskId:review.id,fromStatus:"IN_PROGRESS",toStatus:"REVIEW",actorMembershipId:engineer,changedAt:date(-1)},
        ]});
        await tx.milestone.createMany({data:[
          {organizationId,projectId,title:"Survey complete",dueDate:date(-25),achievedAt:date(-27),status:"ACHIEVED"},
          {organizationId,projectId,title:"Foundation ready",dueDate:date(14),status:"PLANNED"},
          {organizationId,projectId,title:"Utility clearance",dueDate:date(-3),status:"PLANNED"},
        ]});
        const budget=await tx.projectBudget.create({data:{organizationId,projectId,initialAmount:"500000.00",approvedAmount:"550000.00"}});
        await tx.budgetRevision.create({data:{organizationId,budgetId:budget.id,revisionNumber:1,previousAmount:"500000.00",newAmount:"550000.00",reason:"Demo scope extension",approvedByMembershipId:finance}});
        const category=await tx.expenseCategory.create({data:{organizationId,name:"Materials"}});
        const expenseBase={organizationId,projectId,categoryId:category.id,recordedByMembershipId:manager};
        const posted=await tx.expense.create({data:{...expenseBase,title:"Demo cement invoice",amount:"125000.00",expenseDate:date(-5),status:"POSTED",postedAt:date(-4)}});
        await tx.expense.create({data:{...expenseBase,title:"Demo pending steel invoice",amount:"75000.00",expenseDate:date(0)}});
        const materialCategory=await tx.materialCategory.create({data:{organizationId,name:"Structural materials"}});
        const cement=await tx.material.create({data:{organizationId,categoryId:materialCategory.id,name:"Portland cement",sku:"DEMO-CEM",unit:"BAG"}});
        const steel=await tx.material.create({data:{organizationId,categoryId:materialCategory.id,name:"Reinforcing steel",sku:"DEMO-STEEL",unit:"KILOGRAM"}});
        for (const [materialId,qty,threshold] of [[cement.id,"12","20"],[steel.id,"250","50"]]) {
          const inventory=await tx.siteInventory.create({data:{organizationId,siteId,materialId,onHand:qty,reorderLevel:threshold}});
          await tx.stockMovement.create({data:{organizationId,inventoryId:inventory.id,type:"RECEIPT",quantityDelta:qty,idempotencyKey:randomUUID(),reason:"Synthetic opening stock",performedByMembershipId:engineer}});
        }
        const request=await tx.materialRequest.create({data:{organizationId,projectId,siteId,requestedByMembershipId:engineer,reason:"Demo foundation material request"}});
        await tx.materialRequestItem.create({data:{organizationId,requestId:request.id,materialId:cement.id,quantityRequested:"8"}});
        await tx.dailyProgressReport.create({data:{organizationId,projectId,siteId,taskId:active.id,reportedByMembershipId:contractor,workDate:date(0),observedProgress:55,workDescription:"Synthetic foundation progress observation",delayReason:"Demo delivery delay"}});
        await tx.dailyProgressReport.create({data:{organizationId,projectId,siteId,taskId:review.id,reportedByMembershipId:engineer,workDate:date(0),observedProgress:90,workDescription:"Synthetic formwork inspection"}});
        for(const recipientMembershipId of [owner,manager,engineer,contractor]) await tx.notification.create({data:{organizationId,recipientMembershipId,type:"TASK_OVERDUE",title:"Demo overdue work",body:"Synthetic alert"}});
        await tx.auditEvent.createMany({data:[
          {organizationId,actorMembershipId:owner,action:"DEMO_SEED_CREATED",resourceType:"ORGANIZATION",resourceId:a.id,after:{version:1,anchor:dhakaDate(now),synthetic:true}},
          {organizationId,actorMembershipId:finance,action:"DEMO_SEED_EXPENSE_POSTED",resourceType:"EXPENSE",resourceId:posted.id,after:{synthetic:true,amount:"125000.00"}},
          {organizationId:b.id,actorMembershipId:member("outside"),action:"DEMO_SEED_CREATED",resourceType:"ORGANIZATION",resourceId:b.id,after:{version:1,synthetic:true}},
        ]});
        if(enterprise){
          await expandEnterprise(tx,{organizationId,owner,admin:member("admin"),finance,restrictedId:restricted.id,date,hashes:enterpriseHashes});
          await verifyEnterprise(tx,organizationId);
        }
      }, {timeout:submission?600000:enterprise?180000:60000,maxWait:10000});
      console.log("Demo seed committed. No emails or storage objects created.");
    }
    // Read-only verification of the initial fixture, not a reset or upsert.
    const a=await prisma.organization.findUnique({where:{slug:"buildtrack-demo"}});
    const b=await prisma.organization.findUnique({where:{slug:"buildtrack-demo-outside"}});
    if (!a||!b) throw new Error("Demo organizations not found");
    const org=a.id;
    if(enterprise){
      const counts=await prisma.$transaction(tx=>verifyEnterprise(tx,org),{timeout:60000});
      console.log("ENTERPRISE DEMO SNAPSHOT VERIFIED",counts);
      for(const role of demoRoles) console.log(`${role}: ${demoEmail(role)}`);
      console.log("Additional contractor accounts: contractor-02 through contractor-25 @buildtrack.example.test");
      return;
    }
    const counts={organizations:await prisma.organization.count(),users:await prisma.user.count(),accounts:await prisma.account.count(),members:await prisma.member.count(),grants:await prisma.operationalRoleAssignment.count({where:{organizationId:org}}),projects:await prisma.project.count(),sites:await prisma.constructionSite.count(),tasks:await prisma.task.count(),milestones:await prisma.milestone.count(),expenses:await prisma.expense.count(),materials:await prisma.material.count(),requests:await prisma.materialRequest.count(),reports:await prisma.dailyProgressReport.count(),attachments:await prisma.fileAttachment.count()};
    const expected={organizations:2,users:8,accounts:8,members:8,grants:5,projects:3,sites:2,tasks:8,milestones:3,expenses:2,materials:2,requests:1,reports:2,attachments:0};
    for(const key of Object.keys(expected) as (keyof typeof expected)[]) if(counts[key]!==expected[key]) throw new Error(`Initial snapshot mismatch: ${key}`);
    const budget=await prisma.projectBudget.findFirstOrThrow({where:{organizationId:org}});
    const posted=await prisma.expense.aggregate({where:{organizationId:org,status:"POSTED"},_sum:{amount:true}});
    if(budget.approvedAmount.toFixed(2)!=="550000.00"||posted._sum.amount?.toFixed(2)!=="125000.00") throw new Error("Financial seed totals mismatch");
    console.log("DEMO SNAPSHOT VERIFIED", counts);
    for(const role of demoRoles) console.log(`${role}: ${demoEmail(role)}`);
  } finally { await prisma.$disconnect(); }
}
main().catch(error=>{console.error(process.argv.includes("--submission") ? "Submission seed failed. Check target, migrations, distinct passwords and connectivity; use --submission --verify to check whether a commit occurred. Never reset automatically." : error instanceof Error ? error.message : "Demo seed failed");process.exitCode=1;});
