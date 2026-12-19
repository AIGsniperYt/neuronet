import { onboardingStorageKey, defaultStarterToolIds, normalizeToolSelection, shouldOfferOnboarding } from "../src/onboarding.js";
let passed=0,failed=0;const check=(name,ok)=>{if(ok){passed++;console.log("ok   "+name);}else{failed++;console.log("FAIL "+name);}};
export async function run(){
  check("onboarding state is scoped to each database",onboardingStorageKey("neuronet-account-123")!==onboardingStorageKey("neuronet"));
  check("database name is safely encoded",onboardingStorageKey("account/a").includes("account%2Fa"));
  check("starter set uses available core tools",JSON.stringify(defaultStarterToolIds({tasks:{},memory:{},exam:{},scheduler:{},timer:{}}))===JSON.stringify(["tasks","memory","exam","scheduler"]));
  check("missing starter tools are omitted",JSON.stringify(defaultStarterToolIds({memory:{},timer:{}}))===JSON.stringify(["memory"]));
  check("selection removes unknown and duplicate tools",JSON.stringify(normalizeToolSelection(["memory","bad","memory","tasks"],{memory:{},tasks:{}}))===JSON.stringify(["memory","tasks"]));
  check("malformed selection is harmless",normalizeToolSelection("memory",{memory:{}}).length===0);
  check("an intentionally empty tool selection remains empty",normalizeToolSelection([],{tasks:{},memory:{}}).length===0);
  check("fresh empty workspace is offered onboarding",shouldOfferOnboarding({hasData:false,pinnedCount:0}));
  check("workspace with records skips first-use onboarding",!shouldOfferOnboarding({hasData:true,pinnedCount:0}));
  check("workspace with existing pins is not interrupted",!shouldOfferOnboarding({hasData:false,pinnedCount:2}));
  check("completed onboarding does not reopen automatically",!shouldOfferOnboarding({status:"completed"}));
  check("deliberately skipped onboarding stays dismissed",!shouldOfferOnboarding({status:"skipped"}));
  check("in-progress onboarding can resume on an empty workspace",shouldOfferOnboarding({status:"in-progress"}));
  return {passed,failed};
}
