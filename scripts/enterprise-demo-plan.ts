/** Deterministic local demonstration plan; no DB or secret dependencies. */
export const enterpriseMinimum = {projects:10,tasks:100,contractors:20,expenses:50,materials:30} as const;
export const enterpriseTarget = {projects:12,tasks:120,contractors:25,expenses:60,materials:40,sites:24,milestones:36,inventory:120,movements:200,requests:30,reports:60,dependencies:40,notifications:50,contractorUsers:25} as const;
export const projectPlan = [
  ["Metro Commercial Plaza","Dhaka","ACTIVE"], ["Riverfront Apartments","Narayanganj","ACTIVE"],
  ["North Logistics Hub","Gazipur","ACTIVE"], ["Regional Medical Centre","Sylhet","ACTIVE"],
  ["Coastal Distribution Centre","Chattogram","ACTIVE"], ["University Science Block","Rajshahi","ON_HOLD"],
  ["Community Sports Complex","Khulna","PLANNED"], ["Industrial Workshop","Cumilla","COMPLETED"],
  ["Municipal Office Annex","Barishal","COMPLETED"], ["Proposed Retail Pavilion","Rangpur","CANCELLED"],
] as const;
export const materialPlan = [
  ["Fine sand","CUBIC_METRE"],["Coarse aggregate","CUBIC_METRE"],["Brick chips","CUBIC_METRE"],["Clay bricks","PIECE"],
  ["Concrete blocks","PIECE"],["Binding wire","KILOGRAM"],["Formwork plywood","SQUARE_METRE"],["Timber battens","METRE"],
  ["Scaffold pipes","METRE"],["Scaffold clamps","PIECE"],["Anchor bolts","BOX"],["Waterproof membrane","SQUARE_METRE"],
  ["PVC conduit","METRE"],["Electrical cable","METRE"],["Switch boxes","PIECE"],["Distribution boards","PIECE"],
  ["PPR water pipe","METRE"],["Drainage pipe","METRE"],["Pipe fittings","BOX"],["Gate valves","PIECE"],
  ["Ceramic tiles","SQUARE_METRE"],["Tile adhesive","BAG"],["Grout","BAG"],["Gypsum boards","SQUARE_METRE"],
  ["Metal studs","METRE"],["Joint compound","BAG"],["Primer","LITRE"],["Interior paint","LITRE"],
  ["Exterior paint","LITRE"],["Sealant cartridges","PIECE"],["Safety helmets","PIECE"],["Safety gloves","BOX"],
  ["Reflective vests","PIECE"],["Safety harnesses","PIECE"],["Welding electrodes","KILOGRAM"],["Cutting discs","BOX"],
  ["Expansion joints","METRE"],["Insulation panels","SQUARE_METRE"],
] as const;
export const taskNames=["Survey and layout","Excavation inspection","Foundation steel fixing","Concrete placement","Curing inspection","Column reinforcement","Formwork check","Masonry works","Utility rough-in","Quality inspection","Safety review","Handover documentation"] as const;
export const contractorNames=["Civil Foundations","Precision Formwork","Steel Fabrication","Concrete Services","Masonry Team","Electrical Systems","Plumbing Services","Fire Protection","Waterproofing","Roofing Works","Facade Systems","Floor Finishes","Interior Fitout","Painting Services","HVAC Installation","Lift Installation","Road Works","Drainage Works","Landscape Services","Testing Laboratory","Temporary Works","Equipment Services","Site Logistics","Finishing Crew"] as const;
export function enterpriseContractorEmail(index:number){return `contractor-${String(index+2).padStart(2,"0")}@buildtrack.example.test`;}
export function projectTaskCount(index:number){return index<3?12:11;}
export function projectExpenseCount(index:number){return index<8?6:5;}
export function assertEnterpriseCounts(counts:Record<keyof typeof enterpriseTarget,number>){
  for(const key of Object.keys(enterpriseTarget) as (keyof typeof enterpriseTarget)[]) if(counts[key]!==enterpriseTarget[key]) throw new Error(`Enterprise snapshot mismatch: ${key}: expected ${enterpriseTarget[key]}, received ${counts[key]}`);
}
