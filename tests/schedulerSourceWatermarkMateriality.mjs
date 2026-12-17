import assert from "node:assert/strict";
import { createSchedulerSourceWatermarks, compareSchedulerSourceWatermarks } from "../src/tools/schedulerSourceWatermarkPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}
function snap(sources) {
  return createSchedulerSourceWatermarks({ subjectId: "biology", capturedAt: 1000, sources });
}
function changed(a, b) { return compareSchedulerSourceWatermarks(a, b).map((row) => row.store); }
function onlyTaskChange(a, b) {
  assert.deepEqual(changed(a, b), ["tasks"]);
  assert.equal(a.sources.find((x) => x.store === "tasks").recordCount,
    b.sources.find((x) => x.store === "tasks").recordCount);
}

export async function run() {
  check("presentation edits and update timestamps do not create source churn", () => {
    const before = snap({
      tasks: [{ id:"t", title:"Original", notes:"private", subjectId:"bio", subject:"Biology", done:false,
        createdAt:10, updatedAt:20, dueDate:"2026-12-20", importance:4, checklist:[] }],
      cards: [{ id:"c", front:"private prompt", back:"private answer", updatedAt:20, nextReview:500 }]
    });
    const after = snap({
      tasks: [{ id:"t", title:"Renamed", notes:"different private text", subjectId:"bio", subject:"Biology", done:false,
        createdAt:10, updatedAt:99, dueDate:"2026-12-20", importance:4, checklist:[] }],
      cards: [{ id:"c", front:"different prompt", back:"different answer", updatedAt:99, nextReview:500 }]
    });
    assert.deepEqual(changed(before, after), []);
  });

  check("open Todo deadline, learner importance and completion state remain material", () => {
    const task = { id:"t", subjectId:"bio", subject:"Biology", done:false, createdAt:10,
      dueDate:"2026-12-20", importance:3, checklist:[] };
    const before = snap({ tasks:[task] });
    onlyTaskChange(before, snap({ tasks:[{...task, dueDate:"2026-12-21"}] }));
    onlyTaskChange(before, snap({ tasks:[{...task, importance:5}] }));
    onlyTaskChange(before, snap({ tasks:[{...task, done:true}] }));
  });

  check("completed tasks retain subject-scoped effort evidence but ignore retired deadline fields", () => {
    const task = { id:"done", title:"Old title", subjectId:"bio", subject:"Biology", done:true,
      dueDate:"2026-12-18", importance:5, checklist:[{id:"child",done:true,effortGroupKey:"essay",
        workIntervals:[{id:"interval",status:"confirmed",confirmedDurationMs:600000}]}] };
    const before = snap({ tasks:[task] });
    const cosmetic = snap({ tasks:[{...task,title:"New title",dueDate:"2027-01-01",importance:1}] });
    assert.deepEqual(changed(before, cosmetic), []);
    const effort = snap({ tasks:[{...task,checklist:[{...task.checklist[0],
      workIntervals:[{id:"interval",status:"adjusted",confirmedDurationMs:720000}]}]}] });
    onlyTaskChange(before, effort);
    const scope = snap({ tasks:[{...task,subjectId:"chem",subject:"Chemistry"}] });
    onlyTaskChange(before, scope);
  });

  check("checklist progress and confirmed comparable history affect effort-estimate eligibility", () => {
    const current = { id:"open", subjectId:"bio", subject:"Biology", done:false, createdAt:10,
      dueDate:"2026-12-22", importance:2, checklist:[{id:"child",done:false,effortGroupKey:"essay",workIntervals:[]}] };
    const before = snap({ tasks:[current] });
    const started = snap({ tasks:[{...current,checklist:[{...current.checklist[0],
      workIntervals:[{id:"active",status:"active",confirmedDurationMs:null}]}]}] });
    onlyTaskChange(before, started);
    const sample = { id:"sample",subjectId:"bio",subject:"Biology",done:true,
      checklist:[{id:"sample-child",done:true,effortGroupKey:"essay",
        workIntervals:[{id:"confirmed",status:"confirmed",confirmedDurationMs:600000}]}] };
    assert.deepEqual(changed(before, snap({tasks:[current,sample]})), ["tasks"]);
    const changedSample = snap({tasks:[current,{...sample,checklist:[{...sample.checklist[0],
      workIntervals:[{id:"confirmed",status:"confirmed",confirmedDurationMs:900000}]}]}]});
    onlyTaskChange(snap({tasks:[current,sample]}), changedSample);
  });

  check("Todo suggestion responses track deferral/progress but ignore event and plan IDs", () => {
    const task = { id:"t",subjectId:"bio",done:false,dueDate:"2026-12-22",importance:2,checklist:[],
      schedulerSuggestionEvents:[{id:"event-a",type:"deferred",at:100,localDate:"2026-12-17",
        deferredUntil:"2026-12-19",completedChildIds:[],planId:"plan-a",policyVersion:1}] };
    const before = snap({tasks:[task]});
    const bookkeeping = snap({tasks:[{...task,schedulerSuggestionEvents:[{...task.schedulerSuggestionEvents[0],
      id:"event-b",planId:"plan-b"}]}]});
    assert.deepEqual(changed(before,bookkeeping),[]);
    onlyTaskChange(before,snap({tasks:[{...task,schedulerSuggestionEvents:[{...task.schedulerSuggestionEvents[0],
      deferredUntil:"2026-12-20"}]}]}));
    onlyTaskChange(before,snap({tasks:[{...task,schedulerSuggestionEvents:[{...task.schedulerSuggestionEvents[0],
      completedChildIds:["child-a"]}]}]}));
  });

  check("commitment recurrence/archive and occurrence-state changes are material, timestamps are not", () => {
    const row = { id:"c",title:"Read biology",subjectId:"bio",subject:"Biology",updatedAt:10,
      recurrence:{frequency:"weekly",weekdays:[1,3],startDate:"2026-12-01",endDate:""},
      completions:{"2026-12-17":{}} };
    const before = snap({commitments:[row]});
    assert.deepEqual(changed(before,snap({commitments:[{...row,title:"Rename",updatedAt:90}]})),[]);
    assert.deepEqual(changed(before,snap({commitments:[{...row,recurrence:{...row.recurrence,weekdays:[1,4]}}]})),["commitments"]);
    assert.deepEqual(changed(before,snap({commitments:[{...row,archivedAt:500}]})),["commitments"]);
    const done = snap({commitments:[{...row,completions:{"2026-12-17":{completedAt:100}}}]});
    assert.deepEqual(changed(before,done),["commitments"]);
    const refreshedDone = snap({commitments:[{...row,completions:{"2026-12-17":{completedAt:200}}}]});
    assert.deepEqual(changed(done,refreshedDone),[]);
    const skipped = snap({commitments:[{...row,completions:{"2026-12-17":{skipped:true,at:300}}}]});
    assert.deepEqual(changed(before,skipped),["commitments"]);
    assert.deepEqual(changed(done,before),["commitments"]);
  });

  check("generic update timestamps are ignored while actual review scheduling metadata remains visible", () => {
    const before = snap({cards:[{id:"c",updatedAt:10,nextReview:100,reviewCount:2}]});
    assert.deepEqual(changed(before,snap({cards:[{id:"c",updatedAt:20,nextReview:100,reviewCount:2}]})),[]);
    assert.deepEqual(changed(before,snap({cards:[{id:"c",updatedAt:20,nextReview:200,reviewCount:3}]})),["cards"]);
  });

  console.log("\\nScheduler source watermark materiality: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
