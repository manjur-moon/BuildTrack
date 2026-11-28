/** Local QA only. Never use the deployed or shared integration database. */
export const demoDatabaseName = "buildtrack_demo";
export const enterpriseDatabaseName = "buildtrack_enterprise_demo";
export const demoRoles = ["owner", "admin", "manager", "engineer", "finance", "contractor", "member", "outside"] as const;
export type DemoRole = typeof demoRoles[number];
export function demoEmail(role: DemoRole) { return `${role}@buildtrack.example.test`; }
export function assertDemoTarget(env: NodeJS.ProcessEnv, mode: "small" | "enterprise" = "small") {
  const databaseName = mode === "enterprise" ? enterpriseDatabaseName : demoDatabaseName;
  if (env.NODE_ENV === "production" || env.BUILDTRACK_DEMO_SEED !== "yes") throw new Error("Demo seed disabled: explicitly opt in locally.");
  let url: URL;
  try { url = new URL(env.DATABASE_URL ?? ""); } catch { throw new Error("Explicit local demo DATABASE_URL required."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== "5433" || url.pathname !== `/${databaseName}` || url.hash) throw new Error(`Only local port 5433 /${databaseName} is permitted.`);
  // No libpq connection-routing overrides, alternate schema or duplicate options.
  if ([...url.searchParams].some(([k,v]) => k !== "schema" || v !== "public") || url.searchParams.getAll("schema").length > 1) throw new Error("Only optional schema=public is permitted.");
  return url;
}
export function assertDemoPassword(password: string | undefined): asserts password is string {
  if (!password || password.length < 16 || password.length > 128) throw new Error("Supply a unique local-only demo password (16–128 characters).");
}
