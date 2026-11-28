import { afterAll,beforeAll,describe,expect,it } from "vitest";
import { config } from "dotenv";
import { assertDemoTarget,assertDemoPassword,demoEmail,demoRoles,type DemoRole } from "../../scripts/demo-seed-guard";
const enabled=process.env.RUN_DEMO_INTEGRATION==="1";
const password=process.env.BUILDTRACK_DEMO_PASSWORD;
if(enabled){
  assertDemoTarget(process.env);
  assertDemoPassword(password);
  if(config({path:".env",override:false}).error)throw Error("Missing local .env");
  assertDemoTarget(process.env);
  if(!["http://localhost:3000","http://127.0.0.1:3000"].includes(process.env.BETTER_AUTH_URL??""))throw Error("Use local Better Auth origin only");
  if(process.env.BUILDTRACK_BOOTSTRAP_ENABLED==="yes")throw Error("Disable owner bootstrap first");
}
describe.skipIf(!enabled)("Step 13E.3A — seeded credentials and actual role scopes",()=>{
  let db:typeof import("@/server/db/client")["prisma"];
  let auth:typeof import("@/server/auth/auth")["auth"];
  let resolve:typeof import("@/server/rbac/context")["resolveAuthorizationContext"];
  let tasks:typeof import("@/server/construction/tasks"), projects:typeof import("@/server/construction/projects"), analytics:typeof import("@/server/dashboard/analytics");
  let mainOrg:string,otherOrg:string,mainProject:string,restrictedProject:string,foreignProject:string;
  beforeAll(async()=>{
    ({prisma:db}=await import("@/server/db/client"));({auth}=await import("@/server/auth/auth"));({resolveAuthorizationContext:resolve}=await import("@/server/rbac/context"));
    tasks=await import("@/server/construction/tasks");projects=await import("@/server/construction/projects");analytics=await import("@/server/dashboard/analytics");
    mainOrg=(await db.organization.findUniqueOrThrow({where:{slug:"buildtrack-demo"}})).id;
    otherOrg=(await db.organization.findUniqueOrThrow({where:{slug:"buildtrack-demo-outside"}})).id;
    mainProject=(await db.project.findUniqueOrThrow({where:{organizationId_code:{organizationId:mainOrg,code:"DEMO-001"}}})).id;
    restrictedProject=(await db.project.findUniqueOrThrow({where:{organizationId_code:{organizationId:mainOrg,code:"DEMO-002"}}})).id;
    foreignProject=(await db.project.findUniqueOrThrow({where:{organizationId_code:{organizationId:otherOrg,code:"DEMO-001"}}})).id;
  },60000);
  afterAll(async()=>{if(db)await db.$disconnect();});
  const expectedTasks:Record<DemoRole,number>={owner:7,admin:7,manager:6,engineer:5,finance:0,contractor:2,member:0,outside:1};
  // Each synthetic user represents a separate client. These TEST-NET-1 addresses
  // exist only in locally constructed Request objects, never in production traffic.
  // Keep Better Auth's real rate limiter enabled for this integration suite.
  const call=(role:DemoRole,path:string,body:object,cookie?:string)=>auth.handler(new Request(`${process.env.BETTER_AUTH_URL}/api/auth${path}`,{method:"POST",headers:{"content-type":"application/json",origin:process.env.BETTER_AUTH_URL!,"x-forwarded-for":`192.0.2.${10+demoRoles.indexOf(role)}`,...(cookie?{cookie}:{})},body:JSON.stringify(body)}));
  it.each(demoRoles)("authenticates %s and checks server-derived task, tenant and finance scope",async role=>{
    const response=await call(role,"/sign-in/email",{email:demoEmail(role),password});
    expect(response.status).toBe(200);
    const cookie=response.headers.getSetCookie().map(v=>v.split(";",1)[0]).join("; ");
    expect(Boolean(cookie)).toBe(true);
    const organizationId=role==="outside"?otherOrg:mainOrg;
    try {
      const active=await call(role,"/organization/set-active",{organizationId},cookie);expect(active.status).toBe(200);
      const updated=active.headers.getSetCookie().map(v=>v.split(";",1)[0]);
      const jar=new Map<string,string>(cookie.split("; ").map(v=>[v.slice(0,v.indexOf("=")),v]));
      for(const v of updated)jar.set(v.slice(0,v.indexOf("=")),v);
      const actor=await resolve(new Headers({cookie:[...jar.values()].join("; ")}));
      expect(actor?.organizationId).toBe(organizationId);if(!actor)throw Error("Missing current RBAC context");
      const rows=await tasks.listTasks(actor,{q:"",mine:false,page:1,limit:20,sortBy:"dueOn",order:"asc"});
      expect(rows.items).toHaveLength(expectedTasks[role]);
      await expect(projects.getProject(actor,role==="outside"?mainProject:foreignProject)).rejects.toMatchObject({status:404});
      if(role==="contractor"){
        const summary=await projects.getProject(actor,mainProject);expect(summary.visibility).toBe("summary");expect(summary).not.toHaveProperty("description");
        await expect(projects.getProject(actor,restrictedProject)).rejects.toMatchObject({status:404});
      }
      const dashboard=await analytics.loadDashboardAnalytics(actor);
      if(["contractor","engineer","member"].includes(role))expect(dashboard.finance).toBeNull();
      if(["owner","admin","manager","finance"].includes(role))expect(dashboard.finance).not.toBeNull();
    } finally {await call(role,"/sign-out",{},cookie);}
  },60000);
});
