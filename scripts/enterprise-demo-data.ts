import type { Prisma } from "../src/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { assertEnterpriseCounts, contractorNames, enterpriseContractorEmail, materialPlan, projectExpenseCount, projectPlan, projectTaskCount, taskNames } from "./enterprise-demo-plan";

type Tx=Prisma.TransactionClient;
type DateAt=(days:number)=>Date;
type SeedContext={organizationId:string;owner:string;admin:string;finance:string;restrictedId:string;date:DateAt;hashes:string[]};

/** Called inside the same guarded transaction as the original small fixture. */
export async function expandEnterprise(tx:Tx,ctx:SeedContext){
  const {organizationId,owner,admin,finance,restrictedId,date,hashes}=ctx;
  if(hashes.length!==contractorNames.length) throw Error("Missing enterprise credential hashes");
  const audit=async(action:string,resourceType:string,resourceId:string)=>tx.auditEvent.create({data:{organizationId,actorMembershipId:owner,action,resourceType,resourceId,after:{synthetic:true,seed:"enterprise-v2"}}});
  const category=await tx.materialCategory.create({data:{organizationId,name:"Demo construction supplies"}});
  const materials=[] as {id:string}[];
  for(const [i,[name,unit]] of materialPlan.entries()){
    const row=await tx.material.create({data:{organizationId,categoryId:category.id,sku:`ENT-MAT-${String(i+1).padStart(3,"0")}`,name,unit}});materials.push(row);await audit("DEMO_MATERIAL_CREATED","MATERIAL",row.id);
  }
  const categories=[] as {id:string}[];
  for(const name of ["Demo labour","Demo equipment","Demo transport","Demo utilities"]) categories.push(await tx.expenseCategory.create({data:{organizationId,name}}));
  const sites=[] as {id:string;projectId:string}[];
  const activeSites=[] as {id:string;projectId:string}[];
  const activeTasks=[] as {id:string;projectId:string}[];
  const activeProjects=[] as string[];
  for(const label of ["A","B"]){const site=await tx.constructionSite.create({data:{organizationId,projectId:restrictedId,name:`Warehouse Site ${label}`,location:"Gazipur",status:"ACTIVE"}});sites.push(site);activeSites.push(site);await audit("DEMO_SITE_CREATED","SITE",site.id);}
  for(let j=0;j<3;j++) await tx.milestone.create({data:{organizationId,projectId:restrictedId,title:`Warehouse checkpoint ${j+1}`,dueDate:date(-12+j*3),status:"MISSED"}});
  for(const [i,[name,location,status]] of projectPlan.entries()){
    const completed=status==="COMPLETED",planned=status==="PLANNED",cancelled=status==="CANCELLED";
    const start=planned?10:-150; const end=completed?-15:planned?180:150;
    const project=await tx.project.create({data:{organizationId,name:`Demo ${name}`,code:`DEMO-${String(i+3).padStart(3,"0")}`,location,status,startDate:date(start),expectedEndDate:date(end),...(completed||cancelled?{actualEndDate:date(-20)}:{})}});
    const projectId=project.id;await audit("DEMO_PROJECT_CREATED","PROJECT",projectId);
    if(status==="ACTIVE")activeProjects.push(projectId);
    await tx.projectMember.create({data:{organizationId,projectId,membershipId:admin,joinedAt:date(-151)}});
    const projectSites=[] as {id:string;projectId:string}[];
    for(const label of ["A","B"]){
      const site=await tx.constructionSite.create({data:{organizationId,projectId,name:`${name} — Site ${label}`,location,status:completed||cancelled?"CLOSED":planned?"PLANNED":status==="ON_HOLD"?"ON_HOLD":"ACTIVE"}});
      projectSites.push(site);if(!planned&&!cancelled)sites.push(site);if(status==="ACTIVE")activeSites.push(site);await audit("DEMO_SITE_CREATED","SITE",site.id);
    }
    const taskIds=[] as string[];
    for(let j=0;j<projectTaskCount(i);j++){
      const taskStatus=completed?"COMPLETED":planned||cancelled?"TODO":(["COMPLETED","IN_PROGRESS","REVIEW","TODO"] as const)[j%4];
      const startsOn=date(planned?12+j:-100+j*3),dueOn=date(completed?-25+j%4:planned?40+j:cancelled?-30:j%4===1?-2:25+j);
      const progress=taskStatus==="COMPLETED"?100:taskStatus==="IN_PROGRESS"?45:taskStatus==="REVIEW"?90:0;
      const task=await tx.task.create({data:{organizationId,projectId,siteId:projectSites[j%2].id,title:taskNames[j],status:taskStatus,progressPercent:progress,priority:j%5===0?"HIGH":"MEDIUM",startsOn,dueOn,createdAt:date(planned?0:-110),createdByMembershipId:owner,...(taskStatus==="COMPLETED"?{completedAt:date(completed?-30:-15)}:{})}});
      taskIds.push(task.id);await audit("DEMO_TASK_CREATED","TASK",task.id);
      if(status==="ACTIVE")activeTasks.push(task);
      if(taskStatus!=="TODO"){
        const history=[{organizationId,taskId:task.id,fromStatus:"TODO" as const,toStatus:"IN_PROGRESS" as const,actorMembershipId:admin,changedAt:startsOn}];
        await tx.taskStatusHistory.createMany({data:history});
        if(taskStatus!=="IN_PROGRESS")await tx.taskStatusHistory.create({data:{organizationId,taskId:task.id,fromStatus:"IN_PROGRESS",toStatus:"REVIEW",actorMembershipId:admin,changedAt:date(completed?-31:-16)}});
        if(taskStatus==="COMPLETED")await tx.taskStatusHistory.create({data:{organizationId,taskId:task.id,fromStatus:"REVIEW",toStatus:"COMPLETED",actorMembershipId:owner,changedAt:date(completed?-30:-15)}});
      }
    }
    // Only use completed prerequisites or TODO successors. No cycles, no blocked active tasks.
    const edges=[[0,1],[4,5],[8,9],[1,3]];
    for(const [pred,succ] of edges.slice(0,i===9?3:4))await tx.taskDependency.create({data:{organizationId,projectId,predecessorTaskId:taskIds[pred],successorTaskId:taskIds[succ]}});
    for(let j=0;j<3;j++){
      const achieved=completed||(!planned&&!cancelled&&j===0);
      await tx.milestone.create({data:{organizationId,projectId,title:["Groundwork","Structural inspection","Handover"][j],dueDate:date(completed?-25+j:planned?40+j*30:cancelled?-25:20+j*30),status:achieved?"ACHIEVED":cancelled?"CANCELLED":"PLANNED",...(achieved?{achievedAt:date(completed?-30:-10)}:{})}});
    }
    const approved=i===0?"50000.00":"750000.00";
    await tx.projectBudget.create({data:{organizationId,projectId,initialAmount:approved,approvedAmount:approved}});
    const expenseBase={organizationId,projectId,recordedByMembershipId:admin};
    let originalId:string|undefined;
    for(let j=0;j<projectExpenseCount(i);j++){
      // Each project includes a recorded correction pair. Planned/cancelled projects
      // have preconstruction costs; the financial date is historical, not future.
      const expenseDate=date(-140+i*7+j*2),postedAt=date(-139+i*7+j*2);
      const base={...expenseBase,categoryId:categories[j%categories.length].id,title:`Demo ${["Labour certificate","Equipment rental","Transport invoice","Utility work","Survey fee","Material handling"][j]}`,amount:`${18000+i*3000+j*2500}.00`,expenseDate,createdAt:expenseDate};
      const draft=await tx.expense.create({data:{...base,...(j===1&&originalId?{replacementOfId:originalId,title:"Demo corrected labour certificate"}:{})}});
      if(j!==projectExpenseCount(i)-1){
        await tx.expense.update({where:{id:draft.id},data:{status:"POSTED",postedAt}});
        if(j===0){await tx.expense.update({where:{id:draft.id},data:{status:"VOIDED",voidedAt:date(-138+i*7),voidedByMembershipId:finance,voidReason:"Synthetic invoice correction"}});originalId=draft.id;}
      }
      await audit("DEMO_EXPENSE_CREATED","EXPENSE",draft.id);
    }
  }
  for(const [i,name] of contractorNames.entries()){
    const active=i<20;
    const company=await tx.contractorCompany.create({data:{organizationId,name:`Demo ${name}`,status:active?"ACTIVE":i<22?"SUSPENDED":"INACTIVE",notes:"Synthetic demonstration company"}});
    const user=await tx.user.create({data:{name:`Demo Contractor ${i+2}`,email:enterpriseContractorEmail(i),emailVerified:true}});
    await tx.account.create({data:{userId:user.id,accountId:user.id,providerId:"credential",password:hashes[i]}});
    const member=await tx.member.create({data:{organizationId,userId:user.id,role:"member"}});
    await tx.contractorUser.create({data:{organizationId,contractorId:company.id,membershipId:member.id}});
    if(active){
      const projectId=activeProjects[i%activeProjects.length];
      await tx.projectMember.create({data:{organizationId,projectId,membershipId:member.id,joinedAt:date(-110)}});
      await tx.projectContractorAssignment.create({data:{organizationId,projectId,contractorId:company.id,assignedByMembershipId:owner,assignedAt:date(-110)}});
      await tx.operationalRoleAssignment.create({data:{organizationId,projectId,membershipId:member.id,grantedByMembershipId:owner,role:"CONTRACTOR",scope:"PROJECT"}});
      const eligible=activeTasks.filter(t=>t.projectId===projectId);const task=eligible[Math.floor(i/activeProjects.length)%eligible.length];
      await tx.taskAssignment.create({data:{organizationId,projectId,taskId:task.id,membershipId:member.id,assignedAt:date(-109)}});
    }
    await audit("DEMO_CONTRACTOR_CREATED","CONTRACTOR",company.id);
  }
  // 118 new inventory rows; exactly 80 receive two receipts, the rest one.
  for(let i=0;i<118;i++){
    const site=sites[i%sites.length],material=materials[i%materials.length];
    const quantity=i%5===0?12:100+i,split=i<80?Math.floor(quantity/2):quantity;
    const inventory=await tx.siteInventory.create({data:{organizationId,siteId:site.id,materialId:material.id,onHand:String(quantity),reorderLevel:"20"}});
    for(const q of i<80?[split,quantity-split]:[quantity])await tx.stockMovement.create({data:{organizationId,inventoryId:inventory.id,type:"RECEIPT",quantityDelta:String(q),idempotencyKey:randomUUID(),reason:"Synthetic stock receipt",performedByMembershipId:admin}});
    await audit("DEMO_INVENTORY_CREATED","INVENTORY",inventory.id);
  }
  for(let i=0;i<29;i++){
    const site=activeSites[i%activeSites.length];
    // Select a material actually stocked at the target site.
    const stock=await tx.siteInventory.findFirstOrThrow({where:{organizationId,siteId:site.id},orderBy:{materialId:"asc"}});
    const request=await tx.materialRequest.create({data:{organizationId,projectId:site.projectId,siteId:site.id,requestedByMembershipId:admin,reason:`Synthetic replenishment request ${i+1}`}});
    await tx.materialRequestItem.create({data:{organizationId,requestId:request.id,materialId:stock.materialId,quantityRequested:"8"}});
    await audit("DEMO_REQUEST_CREATED","MATERIAL_REQUEST",request.id);
  }
  for(let i=0;i<58;i++){
    const site=activeSites[i%activeSites.length];
    const report=await tx.dailyProgressReport.create({data:{organizationId,projectId:site.projectId,siteId:site.id,reportedByMembershipId:admin,workDate:date(-Math.floor(i/activeSites.length)),observedProgress:30+i%50,workDescription:"Synthetic site progress and quality inspection",...(i%7===0?{delayReason:"Demo material delivery delay"}:{})}});
    await audit("DEMO_REPORT_CREATED","REPORT",report.id);
  }
  for(let i=0;i<46;i++)await tx.notification.create({data:{organizationId,recipientMembershipId:i%2===0?owner:admin,type:"SYSTEM",title:`Demo workspace update ${i+1}`,body:"Synthetic demonstration message",...(i%3===0?{readAt:date(0)}:{})}});
  await audit("DEMO_ENTERPRISE_SEED_CREATED","ORGANIZATION",organizationId);
}

export async function verifyEnterprise(tx:Tx,organizationId:string){
  const where={organizationId};
  const counts={projects:await tx.project.count({where}),tasks:await tx.task.count({where}),contractors:await tx.contractorCompany.count({where}),expenses:await tx.expense.count({where}),materials:await tx.material.count({where}),sites:await tx.constructionSite.count({where}),milestones:await tx.milestone.count({where}),inventory:await tx.siteInventory.count({where}),movements:await tx.stockMovement.count({where}),requests:await tx.materialRequest.count({where}),reports:await tx.dailyProgressReport.count({where}),dependencies:await tx.taskDependency.count({where}),notifications:await tx.notification.count({where}),contractorUsers:await tx.contractorUser.count({where})};
  assertEnterpriseCounts(counts);
  if(await tx.user.count()!==32||await tx.account.count()!==32||await tx.organization.count()!==2||await tx.project.count()!==13||await tx.task.count()!==121||await tx.fileAttachment.count()!==0)throw Error("Enterprise identity or foreign-tenant fixture mismatch");
  const mismatches=await tx.$queryRaw<{count:bigint}[]>`SELECT COUNT(*) AS count FROM "SiteInventory" i LEFT JOIN (SELECT "inventoryId", "organizationId", SUM("quantityDelta") AS total FROM "StockMovement" GROUP BY "inventoryId", "organizationId") m ON m."inventoryId"=i.id AND m."organizationId"=i."organizationId" WHERE i."organizationId"=${organizationId} AND i."onHand"<>COALESCE(m.total,0)`;
  if(mismatches[0]?.count!==0n)throw Error("Enterprise inventory reconciliation failed");
  if(await tx.expense.count({where:{...where,replacementOfId:{not:null}}})!==10)throw Error("Enterprise correction fixture mismatch");
  const auditRecords=await tx.auditEvent.count({where});if(auditRecords<300)throw Error("Enterprise audit fixture mismatch");
  return {...counts,auditRecords,users:32};
}
