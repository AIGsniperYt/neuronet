# P5 — Tasks, homework and commitments

**Deliverable:** `docs/audit/pr24/reports/P5-tasks-commitments.md`

## Mission
Audit task and commitment models as sources of real obligations, workload and learning evidence.

## Primary source paths
- `src/tools/tasksModel.js`
- `src/tools/tasksTool.js`
- `src/tools/taskChecklistModel.js`
- `src/tools/taskEffortPolicy.js`
- `src/tools/taskSuggestionResponseModel.js`
- `src/tools/commitmentWorkloadPolicy.js`
- `src/tools/todoEssentialWorkloadPolicy.js`
- `src/tools/schedulerTodoFinishPolicy.js`
- Relevant Scheduler/Topic evidence call sites and tests.
- `tools/tasks.html`.

## Questions
1. What is the canonical distinction between a Task/Todo, recurring obligation and fixed Commitment?
2. How do checklist items, work intervals, estimates, deadlines, importance and completion state work?
3. Which task events affect Topic maintenance or Scheduler workload? Are they correctly attributed?
4. How are estimates learned from comparable completed work? When does the system abstain?
5. What are suggestion-response records, and do they solve a demonstrated problem or add speculative history?
6. What is persisted and synced? What happens when tasks are edited, deleted, completed or reopened?
7. Compare with current main and owner requirements. Identify useful details absent from main.

## Explicit cautions
- Do not turn Tasks into a second Scheduler or a generic project-management system.
- Distinguish learner-confirmed facts from inferred estimates.
- Avoid suggestion-history machinery unless its user value is demonstrated.

Use the common report template.
