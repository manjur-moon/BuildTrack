import { describe,expect,it } from "vitest";
import { assertDemoTarget,assertDemoPassword,demoRoles,demoEmail } from "../../scripts/demo-seed-guard";
const ok={DATABASE_URL:"postgresql://local:pw@localhost:5433/buildtrack_demo?schema=public",BUILDTRACK_DEMO_SEED:"yes",NODE_ENV:"development"};
describe("local demo seeding guards",()=>{
  it("allows the dedicated local database only",()=>{expect(assertDemoTarget(ok).pathname).toBe("/buildtrack_demo");expect(assertDemoTarget({...ok,DATABASE_URL:ok.DATABASE_URL.replace("localhost","127.0.0.1")}).hostname).toBe("127.0.0.1");});
  it.each(["postgresql://u:p@x.neon.tech:5433/buildtrack_demo","postgresql://u:p@localhost:5433/buildtrack_dev","postgresql://u:p@localhost:5433/buildtrack_auth_test","postgresql://u:p@localhost:5432/buildtrack_demo","postgresql://u:p@localhost:5433/buildtrack_demo?host=remote","postgresql://u:p@localhost:5433/buildtrack_demo?schema=other","postgresql://u:p@localhost:5433/buildtrack_demo?schema=public&schema=public",""])("rejects unsafe target %s",DATABASE_URL=>{expect(()=>assertDemoTarget({...ok,DATABASE_URL})).toThrow();});
  it("requires explicit opt in and rejects production",()=>{expect(()=>assertDemoTarget({...ok,BUILDTRACK_DEMO_SEED:"no"})).toThrow();expect(()=>assertDemoTarget({...ok,NODE_ENV:"production"})).toThrow();});
  it("requires an operator password and distinct synthetic emails",()=>{expect(()=>assertDemoPassword(undefined)).toThrow();expect(()=>assertDemoPassword("short")).toThrow();expect(()=>assertDemoPassword("a".repeat(129))).toThrow();expect(()=>assertDemoPassword("a".repeat(16))).not.toThrow();expect(new Set(demoRoles.map(demoEmail)).size).toBe(8);});
});
