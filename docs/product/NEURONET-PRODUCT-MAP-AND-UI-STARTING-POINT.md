# NeuroNet — product map and UI starting point

**Purpose:** show what the user is building before implementation starts. This is the product-level map: tool responsibilities, visible screens and how information moves between tools. It is intentionally shorter than the source audits.

## 1. The product in one view

NeuroNet is a personal external-memory and coordination system for learning and life. Its purpose is to offload the remembering, organising, monitoring, deciding and coordinating that would otherwise occupy the user's head. Topics are the central learning workspace within that wider system. Tools have clear ownership; the Scheduler coordinates work but does not own everybody else's data.

## The product principle: cognitive offloading

NeuroNet exists to take the ongoing mental burden of remembering, organising, monitoring, deciding and coordinating off the user. Topics are an important part of this, but they are not the whole product and must never become the lens through which every other need is reduced.

The app should act as a dependable external system for the user's real life:

- **Remember:** retain captured thoughts, tasks, commitments, learning material, decisions, progress and unresolved follow-ups so the user does not have to keep them active in working memory.
- **Organise:** connect related information, give every record a clear home, and make it retrievable without the user remembering which tool or location contains it.
- **Monitor:** notice what is due, neglected, unfinished, changing, blocked, at risk or awaiting a response. Distinguish known facts from estimates and unknowns.
- **Decide and coordinate:** turn the current state, constraints, priorities and consequences into a sensible finite next action and a realistic plan. Reconsider that plan when circumstances or evidence change.
- **Capture with low friction:** let the user offload something immediately, even when they do not yet know how it should be categorised. Triage and clarification should be supported by the system rather than demanded at the moment of capture.
- **Explain and defer to the user:** show why something is being surfaced, scheduled, delayed or left alone; allow correction, override and protected personal time. Automation must not silently take authority away from the user.

This applies across learning, homework, tasks, projects, recurring responsibilities, appointments, time, personal goals, progress, notes, mistakes and follow-ups. The Scheduler is one coordinating part of this system; Topics is one learning workspace within it.

**Acceptance test for every feature:** does it remove a real remembering, tracking, organising, deciding or coordinating burden from the user? If not, identify the concrete user outcome it serves. Do not add a feature merely because it is technically interesting.

The aim is not to automate the user's life indiscriminately. It is to make the user's mental workspace less cluttered, preserve their agency, and reliably surface what matters when it matters.


```
                         NEURONET
                            |
       +--------------------+--------------------+
       |                    |                    |
    LEARN                 PLAN                REVIEW
       |                    |                    |
  Memory              Scheduler              Tracker
  Exam Questions      Tasks                  Error Log
  Topics              Commitments
       |
  Analysis / Mindmap
       |
  Journal / Timer / Scraper / Sync (supporting tools)
```

**Primary daily loop:** capture or receive work → organise it under Topics/tasks → Scheduler chooses a finite next action and places it in the real day → user does it → the owning tool records evidence → Scheduler replans from that evidence.

## 2. The tool set to build and retain

This is the proposed product surface, not a claim that every screen already exists in this form.

| Tool | What the user does there | Main screen / UI shape | Owns | Integrates with |
|---|---|---|---|---|
| **Home / Today** (shell landing, not a separate domain tool) | See the next useful action, today's timeline and important changes. Jump into work. | Compact dashboard: next action, day timeline, overdue/urgent items, quick capture. Avoid duplicate analytics. | No learning/task records; read-only summary. | Scheduler, Tasks, Memory, Exam Questions. |
| **Scheduler** | Plan the whole day/week, accept or move work, start a session, respond to disruption. | Timeline-first control room: fixed events and protected time; work blocks; breaks; movable free time; unallocated time. Side panel explains “why this, why now”. | Plans, placements, session lifecycle, availability and planning decisions only. | Reads finite work from Memory, Exam Questions, Tasks and Commitments; sends session launch to source tool; consumes outcomes and replans. |
| **Memory** | Create/import cards, practise recall, grade the result and review history. | Deck/Topic browser → finite review queue → focused prompt/answer card → three grade actions → compact progress/history. | Cards, decks, review state and Memory evidence. | Topics; Scheduler receives due/repair candidates and reads evidence; Error Log links to mistakes; Tracker does not reinterpret grades as marks. |
| **Exam Questions** | Capture questions and mark schemes, attempt them, self-mark and correct marks. | Question bank with filters → focused attempt view → mark-scheme/parts marking panel → attempt history. | Question versions, attempts, marks, marking corrections and application evidence. | Topics; Scheduler receives finite practice/repair candidates; Tracker reads analytics; Error Log links to mistakes. |
| **Topics** (central learning workspace) | Revisit the whole curriculum in one place; see what has been covered, what is neglected, what needs attention and launch the next useful activity. | One Topics workspace: subject/Topic navigation plus a Topic home showing linked Memory cards, Exam Questions, custom tests, relevant analysis/material, revision history, neglected areas, recent results and next actions. Open a linked item in its owning tool and return to the same Topic context. | Canonical subject-owned Topics and self-reported revision events. | Memory, Exam Questions, custom tests and Analysis link back to Topics; Scheduler uses Topic context to balance work; Tracker displays Topic analytics. |
| **Tasks** | Capture homework, chores, projects and one-off actions; break work into checkable steps; record completion/confirmed effort. | Inbox/open tasks → task detail with due date, importance, checklist and effort estimate; recurring commitments managed in a distinct section. | Tasks, checklists, confirmed effort and recurring Commitment records. | Scheduler allocates timed work and occurrences; Home surfaces due items; Timer may assist but only confirmed linked time becomes effort evidence. |
| **Tracker** | Review past-paper results and see what exam practice actually covers or where marks are lost. | Results overview → paper sitting/detail; question analytics by subject/Topic with coverage, attempts and marks. | Past-paper sittings/results and grade-boundary configuration. Question analytics are read-only. | Reads Exam Questions/attempts/corrections and Topics; no mutation of their records. |
| **Error Log** | Review mistakes, edit personal explanations/categories and reopen the source question/card. | Chronological/filterable mistake list → detail/edit panel → open original source. | Learner-authored mistake notes/categories, linked to source evidence. | Receives optional entries from Memory and Exam Questions; Scheduler may use unresolved repair demand only when the source workflow explicitly creates it. |
| **Analysis** | Build structured analysis from source material, quotes and cues. | Source/library list → analysis editor with linked excerpts, quotes and cues. | Analysis records and source links. | Mindmap visualises links; Memory may review eligible linked material; Journal remains separate personal reflection. |
| **Mindmap** | Explore and manually connect ideas/material. | Canvas with searchable nodes, clear labels and a details panel. | User-created visual associations only. | Displays Analysis/Quote/Cue material; links are context, never assumed prerequisites or mastery evidence. |
| **Journal** | Write personal dated entries and search past writing. | Date-ordered entry list + distraction-free editor + search. | Journal content and attachments. | Optional context only; does not silently create tasks or learning evidence. |
| **Timer** | Run a stopwatch, countdown or focus interval while working. | Small dockable timer with clear start/pause/finish controls and recent sessions. | Timer sessions/aggregate history. | Can be linked manually to a Task or Learning Session; unlinked aggregates are not used as task-effort evidence. |
| **Scraper / grade boundaries** | Retrieve and import official grade-boundary data. | Source/board selector, preview, confirm import, provenance and last-updated status. | Imported boundary datasets and provenance. | Tracker consumes the imported data; no role in learning priority or Scheduler decisions. |
| **Sync & data** | See account/sync status, resolve conflicts, export or restore data. | Simple status, pending changes, conflicts and backup/export actions. | Sync transport state and backup operations, not domain decisions. | Transports canonical records owned by other tools; local-first use remains possible. |

## 3. What the key screens should look like

These are low-fidelity layout contracts, not pixel-perfect visual designs. The goal is to settle screen hierarchy and user actions before styling.

### Home / Today

```
+--------------------------------------------------------------+
| NeuroNet     Home   Scheduler   Learn   Tasks   Review   ... |
+--------------------------------------------------------------+
| NEXT ACTION                                                   |
| Biology — retrieve 6 selected cards          [Start] [Change] |
| Why now: due evidence + upcoming assessment                  |
+--------------------------------------------------------------+
| TODAY                                                        |
| 09:00  Fixed commitment                                      |
| 10:00  Work: Biology retrieval                               |
| 10:25  Break                                                 |
| 10:35  Homework: Chemistry questions                         |
| 11:20  Meal / protected time                                 |
| 12:00  Unallocated / free                                    |
+--------------------------------------------------------------+
| NEEDS ATTENTION                 QUICK CAPTURE                 |
| Chemistry homework due Thu     [Add task...]                 |
| 2 questions awaiting marking   [Add learning material...]    |
+--------------------------------------------------------------+
```

Home is a doorway, not another planner. The Scheduler owns the timeline; Home shows a useful summary and links into it.

### Scheduler

```
+--------------------------------------------------------------+
| SCHEDULER     Today | 7 days | Later        [Replan] [Settings]|
+-------------------------------+------------------------------+
| DAY TIMELINE                  | SELECTED BLOCK                |
| 08:00 Fixed commitment        | Biology retrieval             |
| 09:00 Protected / meal        | 6 cards · ~20 min (estimate)  |
| 09:30 Biology retrieval       | Source: Memory / Biology      |
| 09:50 Break                   | Why now: due + safe to do now |
| 10:00 Chemistry homework     | Done means: grade all 6 cards|
| 10:45 Free period (movable)   | [Start] [Move] [Defer]        |
| 11:30 Exam practice           |                              |
| 12:10 Unallocated             |                              |
+-------------------------------+------------------------------+
| PLAN NOTES: what changed, constraints, overload/shortfall     |
+--------------------------------------------------------------+
```

The timeline is the primary interface. Every interval has one category and owner. Work blocks open the owning tool; the Scheduler never duplicates the card/question/task itself.

### Memory

```
+--------------------------------------------------------------+
| MEMORY       Decks | Topics | Due | History        [Add cards]|
+----------------------+---------------------------------------+
| Biology              | PROMPT                                 |
|  - Cell biology      | Explain the role of the sodium-potassium|
|  - Transport         | pump.                                  |
| Chemistry            |                                       |
|  - Bonding           | [Reveal answer]                        |
|                      |                                       |
|                      | After reveal: [Easy] [Kinda] [Didn't know]|
+----------------------+---------------------------------------+
| Queue: 6 selected · progress 2/6 · [Finish finite queue]      |
+--------------------------------------------------------------+
```

One item at a time, no competing review modes on the main path. Grade actions appear only after reveal. Finite queue with a clear stopping point.

### Exam Questions

```
+--------------------------------------------------------------+
| EXAM QUESTIONS    Bank | Practice | Attempts       [Add]      |
+----------------------+---------------------------------------+
| Filters              | QUESTION                                |
| Subject: Biology     | Describe how the process works...       |
| Topic: Transport     |                                         |
| Board: AQA           | Your answer / working                   |
| Marks: 4             |                                         |
| Status: Unattempted  | [Submit attempt]                       |
+----------------------+---------------------------------------+
| MARKING PANEL                                                |
| Original mark scheme | Part marks | Lost-mark reason | Notes  |
| Awarded: __ / 4      | [Save marking] [Correct previous mark] |
+--------------------------------------------------------------+
| Attempt history: date · score · time · content version       |
+--------------------------------------------------------------+
```

Attempting and marking are distinct stages. Original scheme remains visible and authoritative; the learner enters marks. Corrections append history.

### Tasks

```
+--------------------------------------------------------------+
| TASKS       Inbox | Open | Recurring | Completed     [Add]    |
+----------------------+---------------------------------------+
| OPEN TASKS           | TASK DETAIL                            |
| Chemistry homework  | Due: Thursday · Importance: High       |
| Biology project      | Estimate: unknown / editable           |
| Room responsibility  | Checklist                              |
|                      | [ ] Complete questions 1–4             |
|                      | [ ] Check answers                      |
|                      | [Start work] [Mark complete]           |
+----------------------+---------------------------------------+
| Recurring commitments are shown separately with next date    |
+--------------------------------------------------------------+
```

Tasks own completion and recurrence. Scheduler owns timed placement. A task is not considered completed because a timer ran.

### Topics

```
+--------------------------------------------------------------+
| TOPICS       Subject: Biology                  [Add Topic]    |
+----------------------+---------------------------------------+
| Topic list           | TRANSPORT ACROSS MEMBRANES             |
| Cell structure       | Priority: High · Weak area: Yes        |
| Transport            |                                       |
| DNA and RNA          | Linked Memory cards: 12                |
| Exchange             | Linked Exam questions: 8               |
|                      | Last revisited: date · neglected items  |
|                      | Custom test: [Generate test]             |
|                      | Next actions: retrieve · practise · repair|
|                      | Revision history and recent results     |
|                      | Evidence: Memory / Exam shown separately|
+----------------------+---------------------------------------+
```

Topics are the central learning workspace and shared curriculum index, not another flashcard system or mastery score. It joins the learner's view of material and evidence without taking ownership away from Memory, Exam Questions or other source tools.

## 4. Integration and ownership rules

```
                         SCHEDULER
              (plans time; owns plan/session)
                 /       |        \
                v        v         v
             MEMORY   EXAM Qs    TASKS
                \        |         /
                 \       v        /
                    EVIDENCE
                        |
          +-------------+-------------+
          |             |             |
        TOPICS        TRACKER       ERROR LOG
      (identity)    (read-only)    (learner notes)

 ANALYSIS <----> MINDMAP       JOURNAL (private context)
 TIMER (linked effort only)    SCRAPER -> TRACKER
 SYNC transports records; it does not decide what they mean.
```

Rules:
1. Each fact has one owner. Scheduler stores a reference to a source item, not a second copy of it.
2. Scheduler asks source tools for finite candidate actions and sends users back to the source tool to do the work.
3. The source tool records the outcome. Scheduler consumes that evidence and replans.
4. Tracker is read-only over Exam Question attempts. Error Log is learner-editable and links back to the source.
5. Topics provide shared curricular identity; they do not merge unlike evidence into a fake universal mastery score.
6. Optional context tools do not become mandatory dependencies.
7. Sync moves canonical records and handles conflicts; it never becomes a second owner.

## 5. Build order — the visible product, not the code architecture

1. **Choose the baseline and protect data.** Do not merge either large experimental PR wholesale.
2. **Make the shell and navigation legible.** Establish the final tool names and entry points.
3. **Simplify Memory.** It is the first complete learning workflow and evidence producer.
4. **Simplify Exam Questions.** Complete capture → attempt → mark → history.
5. **Make Topics visible and coherent.** A shared subject/Topic index linking both learning tools.
6. **Simplify Tasks and recurring commitments.**
7. **Keep Tracker and Error Log as consumers of canonical evidence.**
8. **Decide the fate of specialist tools** without forcing them into the Scheduler.
9. **Replace Scheduler with the whole-life timeline and allocator**, integrating the stable source interfaces incrementally.
10. **Polish Home, migration, backup and sync** after the core workflows work together.

## 6. Explicitly not building

- A separate Learning Targets hierarchy or prerequisite engine.
- A universal mastery score combining Memory grades, exam marks and self-reported revision.
- A second copy of Tasks, Cards or Questions inside Scheduler.
- A dashboard for every tool or metrics that do not change a decision.
- An automatic AI mark-scheme scorer.
- A complex predictor or policy framework without demonstrated practical benefit.
- A Home screen that competes with Scheduler as the source of truth.
- A requirement to read the audit documents before using the app.

**The product is defined by these user workflows and screen responsibilities. Implementation should make this map real with the smallest code that preserves the behaviour.**
