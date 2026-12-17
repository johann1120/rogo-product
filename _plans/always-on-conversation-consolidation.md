# Consolidation Report: One always-on conversation per person

**Generated:** 2026-12-17
**Reviews Analyzed:** Claude (`always-on-conversation-review-claude.md`), Codex (`always-on-conversation-review-codex.md`)
**Consensus Verdict:** revise
**Rogo grid check:** not a Rogo plan

Every finding below was re-checked against rogo-core and rogo-product as of 2026-12-17. The plan has
not changed since the reviews were written, apart from its stamps (already present).

---

## Verdict Breakdown

| Reviewer | Verdict | Key Concern |
|----------|---------|-------------|
| Claude   | revise  | Files: a cap of 20 files per owner, the base never links a message's files, the model never sees them; no baseline |
| Codex    | revise  | No baseline; uploads neither authorized nor linked; the tools cannot attach to requests; the cutover breaks the old client; the gates cannot pass |

---

## Agreed Issues (High Confidence)

1. **No baseline of the behaviour that is kept.** Flagged by: Claude, Codex.
   - Evidence: only 1.2 (`deliverySections.spec.ts` unchanged) holds a baseline. The specs the plan
     rewrites already pin private access, retry identity and the old entry points:
     `apps/api/test/integration/site-conversations.int.spec.ts`, Product's `test/contracts/assistant.ts`.
   - Impact: high.
   - Fix: a Phase 0 step that runs both `check:quick` gates before any change. It names the specs that
     must stay green unchanged after every phase (Core: `site-conversations.int.spec.ts`,
     `site-filter.spec.ts`, `RequestProgress` and `FinishedActivities` contracts,
     `deliverySections.spec.ts`; Product: `test/contracts/*`, `api-*.spec.ts`, and the DOM specs for
     the request, notes, files, questions and area edits). It separates the deliberate lifecycle
     changes from those specs and runs `pnpm --filter @rogo/site-api compat` against the old stamp.

2. **The base never links a message's files, the model never sees them, and the check is
   customer-only.** Flagged by: Claude, Codex.
   - Evidence: the echo only copies ids (`apps/api/src/agent-execution/core/conversations/ConversationService.ts:280`),
     and nothing in the base calls `Attachments.link`. Target chat does the linking, copying and
     framing in its purpose (`work-tracking/core/target-chat/TargetChatService.ts:296-334`). The assist
     `turnText` is the timed text only (`assist/purpose.ts:76`). Unlinked files are swept after a day.
     A customer-only check lets anyone with a file id of the same customer link that file and then
     download it through 4.5; target chat checks `visibleSessionFile` (`ConversationAccess.port.ts:78`).
   - Impact: high. Requirement 8 fails, and there is a read bypass.
   - Fix: one site owner (the assist purpose's `accept`, site conversations only) checks
     provenance before the echo. Only files this person uploaded, unlinked or already in this
     conversation, or ones `visibleSessionFile` allows under the place. It then links them, copies
     them into the conversation folder, and lets `turnText` name them. Specs: a peer's file in the
     same customer, a file of an unreadable request, and recovery after a failed echo.

3. **The conversation runs out of file slots after 20 files.** Flagged by: Claude (critical),
   Codex (major).
   - Evidence: `ATTACHMENT_MAX_PER_OWNER = 20` (`packages/api-schemas/src/work-tracking/attachments.ts:14`),
     enforced in `work-tracking/core/attachments/attachments.ts:206-219`. Images
     (`site-images.ts:96`), uploads and every revision all share the owner `site_conversation:<id>`.
   - Impact: high. File 21 fails, and `site_show_image` turns the refusal into NOT_FOUND.
   - Fix: a finer owner, per message for uploads and per `fileKey` version for agent files. Find its
     conversation through a checked lookup, and rewrite `SiteConversations.file`'s reader check to
     match. Test 21 files and downloads of old versions. Record it in `_rogo/architecture/attachments.md`.

4. **The cutover breaks the old client and can leave several conversations open.** Flagged by:
   Claude, Codex.
   - Evidence: 2.3 refuses messages on "not current" conversations. Core deploys before Product, and
     the old shell talks only to per-subject conversations. A closed conversation is already refused,
     with `CLOSED` 409 (`ConversationService.ts:215-216`). `current` closes the others only when it
     creates a conversation. `AskService.openIn` reuses an existing product conversation
     (`AskService.ts:229-230`), so the area conversations next to it never close. The legacy
     `close` can close the current conversation (`site-conversations.ts:382-385`). `decide` and
     `undo` still run on history conversations (`site-conversations.ts:314-345`).
   - Impact: high.
   - Fix: "not current" means closed. Reconcile on every `current` call under the same lock
     (idempotent, and it survives a partial failure). After the cutover, legacy `open` returns the
     current conversation, `close` refuses it, and history refuses `message`, `answer`, `decide` and
     `undo`. Test mixed clients, concurrent opens, an existing product conversation beside area
     conversations, and an interrupted cleanup.

5. **The quick gates cannot pass as the phases are cut.** Flagged by: Claude, Codex.
   - Evidence, Product: Phase 6 removes `open`, `close` and `grouping`, but their callers remain until
     Phases 7–8 (`app/assistant-actions.ts`, `domains/assistant/core/services/conversation.ts:42`,
     `domains/work-items/features/list/work-table.tsx:24-38`, `work-list.tsx:110`).
   - Evidence, Core: every new route must appear in the exhaustive inventories,
     `test/integration/site-forbidden-walk.int.spec.ts:233-272` and
     `site-recorded-client.int.spec.ts:136-150`, which the plan does not list.
   - Impact: high.
   - Fix: make Phase 6 additive, or move each caller into the phase that removes it. Each Core route
     step updates the route declaration, role fixtures and both inventories.

6. **"Viewing" needs a base change, a place-aware resolver, and must survive a held message.**
   Flagged by: Claude, Codex.
   - Evidence: the echo does not carry `Accepted` (`ConversationService.ts:263-284`), and
     `ownerTextEventSchema` has no field for it (`packages/api-schemas/src/agent-execution/session-event.ts:66-79`).
     `accept` gets no place or `personId`. `SiteAskReads.startOf` returns only `{kind, subjectId}`
     (`site-ask-reads.ts:30-42`). A held message is flushed without `accepted`
     (`question-batch.ts:92-103`, `ConversationPurposes.port.ts:115`). The assist purpose serves every
     Ask start (`purpose.ts:61-78`).
   - Impact: medium-high.
   - Fix: `SiteConversations.message` resolves `viewing` with `startOf` (NOT_FOUND before the echo),
     plus names and paths, and passes it as context. The base echoes the labels, through a new
     optional field on `ownerTextEventSchema`. The context survives the flush. Context stays optional,
     and framing applies to site conversations only. Fix the boundaries row "base — unchanged".

7. **The reopen primer and the summarised marker belong to the session host.** Flagged by: Claude,
   Codex.
   - Evidence: `HostedSessions.open` chooses between resuming and starting fresh, including fresh on a
     tuple mismatch (`agent-execution/infrastructure/agents/sessions/HostedSessions.ts:229-261,336-349`).
     It sends `resumePrompt` when it resumes and `initialPrompt` otherwise
     (`SessionHost.port.ts:33-37`). `AskService.reopen` sends only `initialPrompt`
     (`AskService.ts:296-317`), and `open` returns only `{ sessionId }`. 2.4 names the wrong port.
   - Impact: medium.
   - Fix: send `initialPrompt` = primer + message and `resumePrompt` = message. The primer leaves out
     the message that triggered the reopen. Emit `site.summarised` only after a successful fresh
     start. Knowing that needs `SessionHost.open` to report it, which touches
     `infrastructure/agents/`. Correct the Notes line, because the `cr:test` release gate then applies
     (a release step, not a plan item). Apply it to site conversations only, and test that a non-site
     Ask is unchanged.

8. **A finished change request's areas: reuse `PipelineView.changedAreas`.** Flagged by: Claude,
   Codex.
   - Evidence: `PipelineView.changedAreas(ids)` already exists. It works from facts by id, with the
     code map applied (`change-requests/core/ports/PipelineView.port.ts:61`,
     `pipeline/in-flight/pipeline-view.ts:232-244`), and dispatch already uses it
     (`dispatch/core/in-flight/InFlightService.ts:445`). The plan's `FinishedActivities.areasOf`
     duplicates it and widens a history port. This supersedes Claude's "new port" suggestion.
   - Impact: medium.
   - Fix: drop 1.3. `ProductProgress` reads `PipelineView.changedAreas` for finished requests.
     `area-index.ts` keeps its file counts; only the ordering rule is shared.

9. **The area key drops the repository.** Flagged by: Claude, Codex.
   - Evidence: area ids belong to one repository's code map (`RepositoryFunctionalAreas.of(repositoryId)`,
     `area-index.ts` keys by `<repositoryId>:<areaId>`). `ProgressPart` carries no project
     (`RequestProgress.port.ts:3-17`).
   - Impact: medium.
   - Fix: `{ projectId, repositoryId, id }` on `SiteRequest.functionalAreas` and in the
     `functional-areas` reply. Carry each member's project, mapped through `OrgDirectory.repositories`.
     Test duplicate ids across repositories, mixed determined and undetermined, a missing map, and
     No project.

10. **List density has two homes, and `view` does not mean Rows/Condensed.** Flagged by: Claude,
    Codex.
    - Evidence: `view` is `'Label' | 'Line'`, the status style (`work-items/core/ports/settings.ts:6`).
      Line mode also hides Asked by and Changed (`work-table.tsx:31-50`). 5.1 puts `list` density in
      the conversation settings.
    - Impact: medium.
    - Fix: density is one new field in the work-list settings, and `view` keeps its meaning. The
      opened request hides only fields the highlighted row actually shows in the current mode, and
      shows them when no row is highlighted (direct or filtered-out links).

---

## Decisions for You

No decisions needed.

---

## Dropped on Checking

Nothing was dropped. Every finding from both reviews holds in the code. One fix changed: Claude's
"add a small `ChangeRequestAreas` port" is replaced by reusing the existing `PipelineView.changedAreas`
(Agreed 8).

---

## Merged Recommendations

### Must Address (Before Proceeding)
1. Baseline step and unchanged-spec list (Agreed 1).
2. Site file owner: provenance check, link, copy-in, framing (Agreed 2).
3. Finer attachment owner, or the conversation dies at 20 files (Agreed 3).
4. **Agent tools cannot attach a conversation file or target a request** (Codex). `attachment_add`
   and `note_add` take subjects `product | project | feature | idea | area` only
   (`packages/api-schemas/src/product/subject.ts:3`). There is no request (work item). A file linked
   only to `site_conversation` has no place (`work-tracking/core/attachments/subject-customers.ts:24-26`),
   so the tool guard refuses NOT_FOUND (`tool-guard.ts:355-365`). The undo tool `attachment_remove` is
   not on the site list either, so the undo card never shows (`site-filter.ts:237-238`,
   `site-tools.ts:5-13`). Requirement 9's "any can be attached to a request" fails. Fix: site
   approval operations that recheck the private source and the destination when they run. Request
   writes go through `SiteWrites` (`product/core/site/site-writes.ts:241` `addNote`, and the file
   counterpart); area writes go through the subject services. The card shows the file and the
   destination. Tests: grouped requests, areas, refusal, replay, undo.
5. Cutover rules for old and new clients (Agreed 4).
6. Phases cut so each `check:quick` can pass; route inventories updated with every route (Agreed 5).
7. Security spec for 4.5's download: another person's file, and a file linked through a message the
   person could not read.

### Should Address (High Value)
1. Viewing: place-aware resolve, base echo field, survives a held message, site-only (Agreed 6).
2. Reopen through `initialPrompt`/`resumePrompt`; the marker only on a fresh start; the release-gate
   note (Agreed 7).
3. Reuse `PipelineView.changedAreas`; drop 1.3 (Agreed 8).
4. Area key with `repositoryId` (Agreed 9).
5. One owner for density; hide only what the row shows (Agreed 10).
6. **Retry identity covers text only** (Codex). Core hashes `input.text` alone
   (`site-conversations.ts:258`), and Product's sample also keys on text. A retry with different files
   or viewing is taken as a duplicate. Include the normalized viewing and file ids in both receipts,
   and keep old text-only retries valid.
7. **Agent file versions race** (Codex). Versions are counted from earlier `site.file` events, but
   tool calls can run in parallel, and a failed emit leaves a linked file missing from Files. Allocate
   and publish versions one at a time per conversation, check that the `fileKey` belongs to this
   conversation, and deduplicate retries. Test parallel revisions and a failed emit.
8. **The window cannot know what the page shows** (Codex). The plan's window gets only
   opened/closed/focus hints, yet "what is open in the page is the window's context". Core announces
   only the thread and its sequence (`site-conversation-events.ts:51-69`). The window route under
   `app/[place]/layout.tsx:18-25` would also be wrapped in `Shell` and `Live`, which mounts `Chat`
   (`app/live.tsx:32`). Fix: a separate window layout under the same `resolvePlace`, plus a
   `BroadcastChannel` handshake carrying the viewing ids (sent on change, cleared on disconnect,
   reauthorized on send). Test two tabs, navigation, a blocked popup, and put-back.
9. **"Waiting on you stays in the header" is false** (Codex). The notice lives in the work list
   (`domains/work-items/features/list/notice.tsx`), and `shell.tsx` has none. 7.1 moves it and its
   data into the shared header.
10. **Long history is fetched whole** (Codex). A fresh mount reads from cursor 0 and drains every page
    (`domains/assistant/features/panel.tsx:65-73`, `infrastructure/api/assistant.ts:58-90`), and
    `list` caps at 50 (`site-conversations.ts:102`). Load a bounded recent window and earlier pages on
    demand, keeping open questions, cards and file versions intact across page boundaries.
11. **Decided commands and cards have no step** (Codex). Only `/new` is scheduled (8.6). Assign
    `/find`, `/status`, `/area`, `/edit`, Edit on a proposal card, the "Since yesterday" brief,
    work-list cards on request, and day dividers and timestamps (today's adapter drops timestamps).
12. **The final verification cannot make a CSV with the default fixture** (Codex). `site-local.ts`
    scripts a greeting plus `product_work_create` (`scripts/site-local.ts:134-149`). Either add
    scripted turns for `site_make_file` and its revision, or name `SITE_LOCAL_REAL_MODEL=1` and its
    login prerequisite.
13. `RequestProgress` contract and fake in 1.4 (Claude).
14. The `message` event's `files` needs an async enrichment owner (`SiteConversations.events`), not
    the sync `site-filter` builders (Claude).

### Could Address (Nice to Have)
1. Register `site.file` and `site.summarised` in the assist purpose's `events` (`purpose.ts:66-69`).
   Note that the purpose emits them, not "the base".
2. 4.5: two routers share `GET …/files/:id`. The conversation router refuses non-images
   (`agent-execution/features/assist/site.routes.ts:167`). Serve Markdown and CSV as
   `attachment; filename*=…`.
3. Define the CSV check (RFC 4180 quoting with the same number of columns per row); Core has no
   parser.
4. 5.1: name the settings scope, and save panel widths debounced or on drag end.
5. 5.2: `compat` passes before `compat:record`.
6. 6.4: Core's `groupBy` stays required; Product writes `'none'`.
7. Move 7.1's placement switch to 8.1.
8. Consistency: Phase 0 is unchecked although all its children are ticked; "Three placements" lists
   four; "context chips … removable" (line 144) conflicts with the decided One line; the
   route-removal timing differs between Risks and Notes.
9. Paths: the site conversations spec is `apps/api/test/integration/site-conversations.int.spec.ts`;
   the lab's styles are at `src/styles.css`.

---

## Suggested Plan Edits

Below are the specific changes to make to `always-on-conversation.md`. Stamps stay as they are.

### Progress index
> **Current:** `- [ ] Phase 0 — Requirements and layout chosen` (all children ticked)
> **Proposed:** add `- [ ] 0.4 Baseline: both quick gates green; unchanged-spec list recorded`, and
> tick Phase 0 once it is done. Replace `1.3 FinishedActivities.areasOf …` with
> `1.3 Finished requests' areas through PipelineView.changedAreas`. Add `2.5 Cutover: legacy open
> and close after current`, `4.6 Site file attach and note operations (request and area)`,
> `7.6 Waiting on you in the shared header`, `8.8 Commands and in-chat cards`,
> `8.9 History paging`.

### Add a Phase 0 step: 0.4 Baseline
> Before any change: `pnpm check:quick` green in both checkouts, and
> `pnpm --filter @rogo/site-api compat` green. These specs must stay green **unchanged** after every
> phase. Core: `apps/api/test/integration/site-conversations.int.spec.ts` (except the assertions
> named in 2.5 as deliberate lifecycle changes), `test/unit/agent-execution/site-filter.spec.ts`,
> `test/port-contracts/RequestProgress.contract.ts`, `FinishedActivities.contract.ts`,
> `apps/web/src/dispatch/lib/deliverySections.spec.ts`. Product: `test/contracts/*`, `test/api-*.spec.ts`,
> and the DOM specs for the request page, notes, files, questions and area edits.

### Modify Design "What exists and is reused"
> **Current:** "`DeliverInput` already carries `attachmentIds` (the base links a message's files when
> it records it)"
> **Proposed:** "`DeliverInput` carries `attachmentIds`, which the base copies onto the echo. It
> does not link them. The purpose links them, as target chat's `accept` does
> (`TargetChatService.attach`)."

### Modify Service boundaries table
> **Current:** `| Linking a message's files | base on record | reused | site messages |`
> **Proposed:** `| Checking, linking and framing a message's files | assist purpose (site): accept + turnText | new, after target chat's pattern | site messages |`
>
> **Current:** `| Check, echo, hold, deliver, re-open | base ConversationService | reused, unchanged | … |`
> **Proposed:** `| Check, echo, hold, deliver, re-open | base ConversationService | reused; the echo gains optional contextLabels | … |`
>
> **Current:** `| A work item's functional areas | one Core owner, named in detailed design | to be chosen; … |`
> **Proposed:** `| A work item's functional areas | ProductProgress over the in-flight snapshot and PipelineView.changedAreas; ordering in api-schemas | reused | site requests, Delivery |`
>
> Add: `| Attaching a conversation file or a note to a request or area | site approval operations, through SiteWrites and the subject services | new | the model |`

### Modify Phase 1
> **1.3 Current:** "`FinishedActivities.port.ts` gains `areasOf(changeRequestIds)` …"
> **Proposed:** "1.3 `ProductProgress` reads finished change requests' areas through
> `PipelineView.changedAreas` (no new port). `area-index.ts` keeps its file counts; only the
> ordering in `functionalAreasOf` is shared."
>
> **1.4–1.6:** replace `{ projectId, id }` with `{ projectId, repositoryId, id }` everywhere. 1.4 also
> updates `RequestProgress.contract.ts` and `FakeRequestProgress`. 1.6 adds the route to
> `site-forbidden-walk.int.spec.ts` and `site-recorded-client.int.spec.ts`.

### Modify Phase 2
> **2.1 Proposed addition:** "On every `current` call (not only on create), under the same lock, close
> the person's other open conversations on the place. It is idempotent."
>
> **2.3 Current:** "`message` and `answer` on a conversation that is not current refuse `NOT_FOUND`"
> **Proposed:** "A closed (history) conversation refuses `message`, `answer`, `decide` and `undo` with
> NOT_FOUND; `events` and `list` keep serving it. A per-subject conversation that is still open keeps
> working until 2.5's cutover."
>
> **Add 2.5 Cutover:** "Once a person has a current conversation on a place, legacy
> `openConversation` returns it and legacy `close` refuses it. Specs: mixed clients, concurrent
> opens, an existing product conversation beside area conversations, an interrupted cleanup."
>
> **2.4 Current:** "First confirm in `AgentSessionRunner.port.ts` (`resume`) how a refused resume is
> reported."
> **Proposed:** "`AskService.reopen` (site conversations only) passes
> `initialPrompt: primer + message` and `resumePrompt: message`. The host chooses. `SessionHost.open`
> reports whether it resumed, and `site.summarised` is emitted only after a fresh start. This touches
> `agent-execution/infrastructure/agents/sessions/`, so the `cr:test` release gate applies at release.
> `site.summarised` is registered in the assist purpose's `events`. Specs: resumed, fresh, tuple
> mismatch, a non-site Ask unchanged."
>
> Every new route in Phase 2 also updates both route inventories.

### Modify Phase 3
> **Proposed 3.1–3.2:** "`SiteConversations.message` resolves each `viewing` entry with
> `SiteAskReads.startOf(place, personId, …)` plus its name and path. An unreadable entry is NOT_FOUND
> and nothing is echoed. The resolved list goes as `context`. The assist `contextSchema` accepts
> absent context. Framing applies only to site conversations. The base echoes optional
> `contextLabels` (new field in `ownerTextEventSchema`). The context survives a flush of a held
> message. The receipt digest covers text + normalized viewing + file ids, and old text-only receipts
> stay valid."

### Modify Phase 4
> **4.1 Proposed:** "Uploads are linked to a per-message owner, not the conversation. The assist
> purpose's `accept` (site only) accepts only files this person uploaded, unlinked or already in this
> conversation, or files `visibleSessionFile` allows. It links and copies them in, and `turnText`
> names them. `SiteConversations.events` adds file metadata to the `message` event. Specs: a peer's
> file, an unreadable request's file, a failed echo, 21+ files."
>
> **4.2 Current:** "`attachment_add` joins the site tool list"
> **Proposed:** "Site approval operations attach a conversation file to a request or area, and add a
> note to a request. They recheck the source and destination when they run, delegate to `SiteWrites`
> and the subject services, and are undoable from the site. The card shows the file and destination."
>
> **4.3 Proposed addition:** "Each version is its own owner, under its `fileKey`. Version allocation
> and publication run one at a time per conversation. `site.file` is registered in the purpose's
> `events`. The CSV check is a pure RFC 4180 function. Specs: parallel revisions, a failed emit."
>
> **4.5 Proposed addition:** "The conversation router (`site.routes.ts:155-174`) serves Markdown and
> CSV as `attachment; filename*=…` and keeps falling through to the request router."

### Modify Phase 5
> **5.1:** remove `list` from `siteConversationSettingsSchema`. Add density to the work-list settings.
> Name the scope. Panel widths are saved on drag end.
> **5.2:** "`compat` passes against the recorded stamp first; only then `compat:record`."
> **5.3:** also `_rogo/architecture/attachments.md` (the per-message and per-version owners).

### Modify Phase 6
> **Proposed:** "Additive only: `current`, `history`, `upload`, `files` and `file` are added beside
> `open`, `list`, `close` and `image`, and `ListSettings` gains density beside `grouping`. Each old
> member is removed in the Phase 7 or 8 step that removes its last caller (`app/assistant-actions.ts`,
> `assistant/core/services/conversation.ts`, `panel.tsx`, `work-table.tsx`, `work-list.tsx`)."

### Modify Phase 7
> **7.1:** the placement switch moves to 8.1. **Add 7.6:** "Waiting on you moves from
> `work-items/features/list/notice.tsx` into the shared header, with its data."
> **7.4 Proposed addition:** "The opened request hides only the fields the highlighted row shows in
> the current mode, and shows them when no row is highlighted."

### Modify Phase 8
> **8.2 Proposed:** "The window has its own layout under `resolvePlace`, without `Shell`, `Live` or
> `Chat`. A `BroadcastChannel` handshake carries the page's viewing ids (sent on change, cleared on
> disconnect); Core re-checks them on send."
> **Add 8.8:** `/find`, `/status`, `/area`, `/edit`, Edit on proposal cards, the "Since yesterday"
> brief, work-list cards on request, day dividers and timestamps.
> **Add 8.9:** "History paging: a bounded recent window, earlier pages on demand, and history threads
> past 50."

### Modify Final verification
> **3 Proposed addition:** "Start `site-local.ts` with `SITE_LOCAL_REAL_MODEL=1` (Claude Code login
> required), or add scripted turns for `site_make_file` and its revision. Check both downloads'
> content and version."

### Fix consistency
> "Three placements" → "Four placements". Line 144, "context chips on each message, removable" →
> "the one-line 'The agent sees … · Leave out'". Align the Risks and Notes on when `openConversation`
> and `closeConversation` go (after 2.5's cutover and Product's release). Fix the spec and lab paths.

### Notes
> **Current:** "Nothing here is under `infrastructure/temporal/` or `infrastructure/agents/`"
> **Proposed:** "Nothing is under `infrastructure/temporal/`. 2.4 touches
> `agent-execution/infrastructure/agents/sessions/` (the host reports a resume), so the `cr:test`
> release gate applies at release. That is a release step, not a phase."

---

## Next Steps

- [ ] Review this consolidation
- [ ] Make the decisions listed (none)
- [ ] Run `/plan-review-consolidate-apply always-on-conversation` to apply changes (or edit manually)
