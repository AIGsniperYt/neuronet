# NeuroNet product direction: usability, onboarding, system messages and behavioural loops

**Status:** Onboarding, the first contextual system-message slice and the Scheduler control-room UX are consolidated into one UX workstream and one pull request. The unified branch adds a bounded in-app guidance surface, message controls, an evidence-based Scheduler topic prompt, and the Scheduler overview/disclosure improvements. Broader trigger coverage, tool-by-tool contextual tutorials and the wider everyday-usability audit remain outstanding.

**Unified UX branch:** `ux/scheduler-control-room-overhaul` · **PR:** [#80](https://github.com/AIGsniperYt/neuronet/pull/80)

## Why this work exists

NeuroNet has accumulated substantial functionality and capable tools, but that creates a new risk: feature overhead. A user should not need to understand the internals of every tool to benefit from the system. This is especially important because the developer himself currently feels overwhelmed by the number of unfamiliar screens, their responsibilities and the workflows connecting them.

Usability is therefore a first-class engineering workstream, not a final coat of polish. It proceeds as one coherent UX workstream, independently from the core learning-system implementation, so it can improve navigation, comprehension and interaction without destabilising the learning loop. Onboarding, contextual guidance and tool usability are sub-areas of this single UX stream, not separate parallel UX PRs.

The developer intends to use NeuroNet seriously and provide live feedback from real use. A dedicated UX/onboarding work session should walk through the application, explain what each screen and capability does, show how workflows fit together, and identify confusion or friction. Improvements should then be designed and implemented from observed use rather than speculative redesign.

### A teaching approach informed by game development

The author's game-development background has also informed the way this problem is being approached. Game tutorials and onboarding have to teach players complicated systems without requiring them to understand every mechanic at once. They do this by breaking unfamiliar systems into small, comprehensible pieces; introducing ideas when they become relevant; letting people learn by doing; and building understanding through manageable steps.

That is a useful design influence for NeuroNet: it is a large and interconnected product, so trying to explain the whole system upfront would be overwhelming. Teach the essential concepts in context, let the learner experiment safely, and allow deeper understanding to develop through use. This is an instructional/design influence, not a request to turn NeuroNet into a game, add artificial progression, or lock capabilities behind tutorial stages.

## UX capability A: onboarding and everyday usability

### Goals

- Make the application understandable and approachable to a brand-new user, as well as to a returning or experienced user.
- Help a new user make the workspace feel like their own, discover useful tools and learn the core workflows without being overwhelmed.
- Explain each major tool/screen: its purpose, inputs, outputs, important states, and when to use it.
- Explain end-to-end workflows and how tools hand work or evidence to one another.
- Reduce cognitive load, unnecessary decisions, duplicated concepts and navigation friction.
- Make the next useful action clear without forcing the user to understand the internal architecture.
- Provide contextual help and sensible defaults where they remove genuine confusion.
- Preserve advanced capability without exposing every control at once or making experienced use cumbersome.

### First-use experience

Onboarding should feel like a thoughtful introduction to a substantial toolset, not a compulsory setup wizard or a feature-unlock sequence. It should combine workspace customisation, guided discovery, learning-by-doing and contextual help.

A possible first-use journey:

1. **Set up a useful starting workspace.** Introduce the existing appearance controls and let the user choose a theme/palette and other relevant presentation preferences. Reuse the existing Appearance and preference mechanisms rather than building parallel settings.
2. **Choose a useful starting workspace.** Let the user select a small set of tools that match their immediate needs and pin them using the existing pinned-tools mechanism. Explain that the full application remains available; these choices establish a comfortable starting point, not permanent restrictions.
3. **Learn through a short guided tour.** Explain what the chosen tools are for, how to perform their basic actions, and how they fit into familiar learning activities. Prefer small, practical explanations at the point of use over a large block of documentation.
4. **Try a realistic demo workspace.** Offer a safely isolated example environment with realistic sample content. The user should be able to inspect, edit and practise with it without risking contamination of their real workspace. They should be able to discard/reset it completely, leave it, or return to it and replay the experience later.
5. **Move into the real workspace.** Make it clear when the user is working with sample data versus their own information. Keep help and tours available for later revisiting.

The guided path must remain optional. Users can skip it, leave at any point, or explore independently. No tool or capability should be artificially gated behind completing onboarding. The demo environment must be genuinely isolated (for example, a separate demo namespace/profile), not merely ordinary sample records mixed into a live account with a promise that they can be cleaned up later.

Persist onboarding progress, dismissal/revisit preferences and workspace choices appropriately. Reuse existing theme, appearance and pinned-tool preferences wherever possible; do not duplicate mechanisms that already exist. Device-local choices should remain deliberately consistent with the existing preference/sync model.

### Everyday usability for established users

The same workstream must improve the experience after onboarding. NeuroNet should remain powerful as its feature set grows, without turning every page, form, menu or workflow into a dense control panel.

- Group controls by the user's task and the current context.
- Remove duplicate actions and unnecessary steps where possible.
- Keep routine, high-frequency actions direct and easy to reach.
- Surface specialist operations when their context makes them relevant, while preserving efficient and persistent access for people who use them often.
- Do not hide every specialist action behind one giant generic **Advanced** menu. Progressive disclosure should organise capability, not make it harder to reach.
- Establish shared interaction conventions so newly integrated features do not each invent their own navigation, help, menu and form patterns.
- Check layouts and interactions for accessibility and practical use across desktop, tablet and mobile.

The principle is to change the exposure and organisation of complexity, not remove capability to make a screen look simple.


### Initial implementation status

The onboarding foundation is implemented in the application and is retained in the current learning-loop integration base:

- A first-use setup flow composes the existing Appearance/theme and pinned-tool preference systems rather than introducing duplicate settings.
- The starter-tool chooser groups capabilities by purpose (study/practise, plan/organise, explore/connect); the complete set remains accessible through a searchable **Browse all tools** surface, with direct open and pin/unpin actions. An empty pinned set is valid.
- The setup teaches a plain-language model of how capturing work, retrieval practice, full-question practice and planning can connect. Each step includes a concrete first action and a direct route into the relevant tool. This is an optional mental model, not a prescribed sequence. The catalogue lists only tools that are actually available in the application. Topic-first revision and assessment mapping are handled through Topics and the existing Memory, Exam Questions and Scheduler workflows; legacy records remain internal compatibility data where needed.
- A disposable example workspace is implemented as a separate IndexedDB database, with explicit no-sync guards at both the database outbox and sync API boundaries. It persists separately when the user leaves, can be resumed later, reset explicitly, or deleted permanently from Workspace settings.
- Setup state is keyed by the active local database, so separate guest/account workspaces can complete setup independently.
- The flow is offered automatically only for an empty workspace with no pinned tools, after account activation selects the correct database. It can also be reopened explicitly from the profile menu.

This is a first usable onboarding foundation, not completion of the full UX workstream. The unified UX PR adds a bounded contextual message surface and one concrete Scheduler topic-first prompt. Browser acceptance covers fresh/sample and authenticated workspace journeys; a learner-operated first-use and restart/persistence walkthrough remains a release-acceptance task. A broader set of useful triggers, richer in-context tool tutorials and the wider everyday-usability audit remain outstanding.

### Expected deliverables

1. A reliable feature and screen inventory, verified against the actual application.
2. An optional first-use onboarding experience, including workspace customisation and tool selection.
3. A practical guided walkthrough that explains what tools are for and how to use them.
4. A safe, isolated, disposable demo workspace that can be reset and revisited.
5. A workflow guide showing how common activities connect (capture, triage, learning, review, exam practice, scheduling and reflection).
6. A usability audit based on developer/user walkthroughs and live feedback.
7. A prioritised set of concrete UX changes, implemented in this single UX workstream and tested against both new and existing profiles.
8. Durable documentation updated as the UI and workflows change.

Do not write a speculative manual from PR descriptions alone. Inspect the actual screens and behaviour, then verify the guide against the running application.

## UX capability B: NeuroNet system messages

This is part of the same unified UX workstream and PR as onboarding and Scheduler usability. It is not a separate implementation stream or branch.

### Product concept

Introduce a native, contextual system-message layer that can be reused throughout NeuroNet. It should make onboarding and everyday assistance feel like parts of one coherent experience: the same message surface can introduce a tool, explain a workflow transition, offer help when a user appears stuck, or make a useful next action easier to take.

Messages should feel like a thoughtful, observant and quietly helpful tutor prompt. This is not an AI chatbot, a conversation feed, an engagement mechanism or a stream of generic reminders. Messages can be generated by transparent rules, timers, application state and mathematical models where appropriate. Do not add AI merely for branding or where deterministic logic is sufficient.

The message content and trigger logic should be independent of the way a message is presented. The in-app message surface is the primary experience; a desktop-native presentation can be added as a complementary delivery channel, with operating-system notifications considered later. Do not make the UX layer duplicate scheduler or learning-policy logic: it should consume meaningful events and decisions from the appropriate source of truth.

### Placement and stacking behaviour

The in-app message surface should occupy a consistent position at the **bottom-right** of the application. Its anchor should not drift around the screen as messages arrive.

When more than one message is present, the **newest message sits at the bottom**, nearest the bottom-right anchor. Older messages sit above it. When a new message arrives, the existing messages move upward to make room, while the overall stack remains anchored to the same bottom-right position.

This is a compact message surface, not a notification feed. NeuroNet should usually have no more than one relevant system message to show at a time. A small number may occasionally coincide, but the visible stack must be strictly bounded: **no more than four messages concurrently**. Do not accumulate an unlimited backlog or let routine system activity produce a wall of notifications. When the limit is reached, suppress, expire or replace lower-priority messages according to explicit priority and relevance rules rather than growing the stack or flooding the user. Dismissal and expiry should behave predictably.

The existing ordinary toast/activity-progress UI is useful infrastructure, but it should not automatically be treated as the completed contextual system-message experience. The contextual layer needs its own message semantics, prioritisation, lifecycle and user controls while fitting coherently into the established interface.

### First implementation slice — 19 December 2026

The follow-on implementation adds a separate contextual guidance surface without changing the existing activity toasts:

- A fixed bottom-right stack shows the newest message nearest the anchor and never displays more than four messages concurrently.
- Messages have stable IDs, source labels, priorities, bounded lifetimes and per-message/source frequency limits. A new message can replace an older one only when it has strictly higher priority; otherwise it is suppressed rather than queued.
- Dismissals and message cooldowns are scoped to the active local workspace. Messages do not carry over between guest/account workspaces.
- Each message can explain why it appeared, offer one direct action, and be dismissed. Users can pause guidance for an hour or turn it off; the paused/off state provides an explicit way to resume.
- The first live trigger is deliberately narrow and evidence-based: opening Scheduler in a workspace that has subjects but no active Topics produces a single prompt explaining that topic revision works without Memory cards or Exam Questions. Its action takes the learner to the subject/topic form.
- No attempt is made to infer procrastination, emotion, attention or intent from time spent on a screen. No operating-system notification channel is included.

This is infrastructure plus one validated product trigger, not a complete tutor-message catalogue. Further triggers should be added only when their source evidence, reason, action and suppression behaviour are clear.

### Candidate message triggers

These are examples to investigate and validate, not fixed trigger rules:

- **Possible stuck state:** If the user remains on a task or screen for an unusually long period, offer help without assuming why. For example: "You've been on this step for a while. Would a hint or a smaller next step help?" The user may be reading, thinking, listening or working away from the keyboard.
- **Planning without progress:** If there is strong evidence that task creation or rearrangement is displacing action, offer a low-friction way to start one task. Do not infer procrastination from time spent planning alone.
- **Task alignment:** If the current activity drifts from an explicit commitment or planned learning target, offer a useful route back without treating the user as having failed.
- **Useful transitions:** Explain or prompt the next step when a workflow reaches a meaningful decision or hand-off.
- **Onboarding and contextual discovery:** Introduce a relevant control, explain why a tool exists, or offer a short practical demonstration when the user encounters it for the first time. Avoid interrupting an action simply to deliver a tutorial.
- **Positive loop reinforcement:** Acknowledge genuine consistency or completed commitments where it is meaningful, without becoming a generic motivational or praise feed.

Silence is preferable to an unnecessary message. Copy quality, evidence, context, confidence, actionability and ease of dismissal matter more than arbitrary time thresholds.

### Behavioural safeguards

- Distinguish observed facts from uncertain interpretations. Do not state that a user is procrastinating, distracted, lazy or demotivated as though application telemetry establishes their intent.
- Avoid nagging, guilt, shame, surveillance-like behaviour, false certainty or manipulative urgency.
- Make prompts dismissible and configurable, with sensible defaults, quiet periods and frequency limits.
- Keep concurrent messages bounded as described above; do not turn the surface into an accumulating feed.
- Prefer a directly useful action over a lecture. A prompt should make a constructive next step easier.
- Explain why a message appeared when useful, and let users correct or disable a trigger.
- Do not infer emotional states as facts.

## UX capability C: Todos as connected first-class nodes

The developer wants Todos to become first-class database entities, conceptually closer to GitHub issues than disposable checklist entries.

Candidate capabilities:

- Stable task identity and structured properties.
- Parent/child relationships and nested subtasks with no arbitrary depth limit.
- Explicit dependencies between tasks, including blocked-by / blocks relationships.
- Links to other Todos, learning targets, topics, sessions, resources and relevant application entities.
- Optional due dates, time estimates, URLs and other useful metadata.
- A clear distinction between hierarchy (parent/child) and dependency (must happen before / blocked by); these are not interchangeable.
- Views that expose task structure and dependencies without forcing users into one representation.

This requires a deliberate data-model and migration design. Do not casually retrofit relationships into ad-hoc text fields.

## UX capability D: hierarchical Tree view

Add a distinct hierarchical visualisation alongside the existing free-force-directed graph/mindmap.

Candidate layouts:
- Top-down or left-to-right tree, with parent → child → subchild hierarchy.
- Radial tree, arranged from an inner/root node outwards.
- Clear visual representation of parentage and task dependencies.
- Ability to inspect and, where appropriate, create or edit relationships from the view.
- Optional metadata such as timing and URLs accessible without cluttering the graph.

The tree should communicate hierarchy explicitly. It should not simply be another force-directed layout with a different arrangement.

## Product philosophy: loops, friction and cognitive offloading

The developer's central insight:

**Loops are more powerful than isolated work sessions.** A single productive session has value, but recurring cycles can compound into durable learning and progress.

**Loops can be constructive or destructive.** Consistent study, retrieval and reflection can reinforce one another; so can avoidance, procrastination, demotivation and endless planning. The quality of the loop matters.

**Reducing activation energy is a product responsibility.** When a user is caught in an unproductive pattern, a gentle contextual intervention and a direct action into a useful activity may make it easier to break that pattern. Conversely, NeuroNet should make constructive loops easy to continue and difficult to lose accidentally.

**Offload low-value cognitive overhead.** NeuroNet should increasingly handle remembering commitments, surfacing priorities, deciding when to review, and proposing the next useful action. The user's attention should be freed for understanding, practising, applying knowledge and enjoying life—not spent constantly maintaining the machinery around learning.

The system must support user agency. It should help users steer themselves, not attempt to control them.

## Relationship to the core learning-system work

This workstream is complementary to, not a replacement for, the unified learning system.

- Core learning-system work establishes reliable models, evidence, policies and orchestration.
- UX/onboarding work makes those capabilities understandable and usable.
- The shared system-message layer can communicate useful decisions and interventions from those underlying models, and provide contextual guidance during onboarding.
- Todo graph and tree capabilities can provide a richer representation of commitments and dependencies.

Keep the workstreams separate enough to develop safely, but design their interfaces and data contracts to integrate cleanly. Do not duplicate scheduler logic inside notification code or make the UX layer invent its own competing source of truth.

## Working method

1. Keep this unified UX branch and PR separate from the main learning-engine implementation PR, while keeping its implementation based on the current integration candidate rather than an out-of-date default branch.
2. Begin with a guided walkthrough and verified feature inventory, not an immediate redesign.
3. Capture the developer's live observations while using the application.
4. Ask targeted questions only where observed behaviour or product intent is genuinely ambiguous.
5. Convert feedback into explicit requirements and acceptance criteria.
6. Implement coherent batches of usability improvements; avoid unrelated feature expansion.
7. Test real workflows, including a fresh profile and an established profile, and update onboarding documentation alongside UI changes.
8. Keep a durable progress/decision record so work survives chat and context changes.

## Explicit non-goals for the first pass

- Do not turn NeuroNet into an AI chatbot.
- Do not add notifications simply to make the app feel active.
- Do not assume every pause is procrastination.
- Do not make onboarding compulsory or lock tools behind tutorial completion.
- Do not turn the product into a game or introduce artificial progression; borrow effective teaching methods, not game mechanics for their own sake.
- Do not build the entire Todo graph and Tree view before validating the underlying task model and user workflows.
- Do not redesign screens based only on aesthetic preference; first identify the user's task, confusion, friction and desired outcome.
- Do not mix this work into the current core integration PR.

## Open design questions to resolve during the dedicated session

- What are the actual screens and workflows in the current build, and which are unfamiliar or confusing?
- Which capabilities should be visible by default versus progressively disclosed?
- What signals can responsibly distinguish a genuine stuck state from reading or thinking?
- What prioritisation, expiry and suppression rules should govern the small system-message stack?
- What controls should users have over system-message frequency, tone and quiet periods?
- How should the demo workspace be isolated, reset and re-entered without risking real user data?
- Which task relationships are required at the data-model level, and how should hierarchy differ from dependencies?
- Which Tree layouts best serve real task-planning and knowledge-navigation workflows?
- What should onboarding teach first, and what can be learned contextually?
