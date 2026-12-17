# Review: One always-on conversation per person

**Reviewer:** Claude
**Date:** 2026-12-17
**Verdict:** revise
**Checked:** all 8 phases against rogo-core and rogo-product. Every Core file the plan names exists; the
claims checked were the base conversation's echo and delivery (`ConversationService.deliverResolved`),
the assist purpose, `SiteConversations`, `AskService.open` and `reopen`, `SessionHost` and
`HostedSessions` resume, the Attachments port and its caps, `site-images.ts`, `site-filter.ts`, the
site file routes, `SiteSettings`, the functional-area sources (`deliverySections.ts`, `area-index.ts`,
`placeChanges`, pipeline facts), `FinishedActivities`, `RequestProgress`, `OrgDirectory` and
`attachment_add`. On the Product side: the assistant, work and settings ports and their callers. Two
findings were dropped after checking: `attachment_add` is a real product act (`content-acts.ts:150`),
and the Core `popout.ts` the plan cites does exist (`apps/web/src/agent-execution/components/agent-session/popout.ts`).
**Service boundaries checked:** base `ConversationService`, assist purpose, `SiteConversations`,
`AskService`, `SessionHost`/`HostedSessions`, `Attachments`, `TargetChatService` (the existing owner of
"files in a conversation"), `site-filter`, `SiteSettings`, `ProductProgress`, `FinishedActivities`,
`placeChanges`/pipeline-view. Owners missing or misplaced: who links a message's files and puts them
in front of the model (#2), where the "viewing" labels live on the echo (#5), and which port gives a
finished change request's areas (#10).
**Rogo grid check:** not a Rogo plan (no `Rogo:` line).

## Critical issues

1. **The always-on conversation runs out of file slots after 20 files.** Every file the plan adds
   (person uploads in 4.1, agent files and each revision in 4.3, plus today's `site_show_image`
   images) is linked to one owner, `{ kind: 'site_conversation', id: conversation.id }`.
   `Attachments.link` refuses past `ATTACHMENT_MAX_PER_OWNER = 20`
   (`packages/api-schemas/src/work-tracking/attachments.ts:14`, enforced at
   `apps/api/src/work-tracking/core/attachments/attachments.ts:206-219`, TOO_MANY). A conversation
   that is never closed hits that limit within days. After that, `site_show_image` turns the refusal
   into NOT_FOUND (`site-images.ts:104`), and uploads and `site_make_file` fail.
   **Fix:** use a finer owner. Link a message's files to the message (owner id = the echo's event id
   or `clientId`) and an agent file to its `fileKey`, under new owner kinds, or make the per-owner
   cap a setting per owner kind with `site_conversation` exempt. Rewrite `SiteConversations.file`'s
   reader check (4.5) to match. Say this in `_rogo/architecture/attachments.md` (5.3).

2. **The base does not link a message's files, and the model never sees them.** The plan says "the
   base links them to the conversation when it records the message" (Design 3, 4.1, and the Service
   boundaries row "Linking a message's files — base on record — reused"). That is false: the echo
   only copies `attachmentIds` onto the `owner.text` event (`ConversationService.ts:280`), and nothing
   in the base calls `Attachments.link`. The existing owner of this job is the purpose. Target chat's
   `accept` checks each file, links it and copies it in, and its `turnText` names it
   (`work-tracking/core/target-chat/TargetChatService.ts:296-334`, `purpose.ts:121-133`). The assist
   purpose's `turnText` sends only the timed text (`assist/purpose.ts:76`). As written, requirement 8
   fails: the file is stored, but the agent cannot read it and cannot `attachment_add` it.
   **Fix:** in 4.1, the assist purpose's `accept` (site conversations only) checks, links (see #1)
   and copies the files into the conversation folder, as `TargetChatService.attach` does. `turnText`
   names them, and `seesImages` decides whether images are named. Fix the Service boundaries row.

3. **No baseline proof of existing behaviour.** The plan changes behaviour people and code depend
   on: site conversation open/list/message/answer/decide/undo/image, the image download, the
   Delivery grouping, `SiteRequest`, the work-list settings, and Product's request page, notes,
   files, intake questions and area edits. Only 1.2 (`deliverySections.spec.ts` unchanged) captures
   a baseline. **Fix:** add a Phase 0 step that names the specs which must stay green unchanged
   after every phase, inside `check:quick`. In Core:
   `apps/api/test/integration/site-conversations.int.spec.ts`, `test/unit/agent-execution/site-filter.spec.ts`,
   `RequestProgress.contract.ts`, `FinishedActivities.contract.ts` and `deliverySections.spec.ts`. In
   Product: the `test/contracts` suites, `api-*.spec.ts`, and the request, notes and files DOM specs
   for what the shell keeps. Also add `pnpm --filter @rogo/site-api compat` (the wire baseline, run
   against the old stamp) before any `compat:record` (see #20).

## Findings

| # | Severity | Area | Finding | Fix |
|---|----------|------|---------|-----|
| 1 | critical | Phase 4 | Per-owner cap of 20 files (see Critical 1). | Finer owner, or a cap per owner kind. |
| 2 | critical | Phase 4 | The base neither links message files nor frames them for the model (see Critical 2). | The assist purpose's `accept` and `turnText` own it, as target chat's do. |
| 3 | critical | All | No baseline of the behaviour that is kept (see Critical 3). | Name the unchanged specs; run them every phase. |
| 4 | major | Security, 4.1 / 4.5 | 4.1 checks only that each `fileId` "is of the place's customer". 4.5 then lets the person download *any* file linked to their conversation. A person who knows a file id of a request in a project they cannot read (same customer) can link it through a message and download it. `Attachments.link` checks only the customer (`Attachments.port.ts:82-85`). Target chat checks `visibleSessionFile(grants, …)` (`ConversationAccess.port.ts:78`, `TargetChatService.ts:317-321`). `rule.systems-default-deny`. | Accept only files the person uploaded (`createdBy === asker.sub`), unlinked or already in this conversation, or files `visibleSessionFile` allows under the place's grants. Add a spec for another person's file and for a file of an unreadable request. |
| 5 | major | Phase 3, base | "If the base does not keep `Accepted` on the echo, 3.2 adds `contextLabels`" — it does not keep it. The echo is built before and apart from `accepted` (`ConversationService.ts:263-284`), and `ownerTextEventSchema` has no field for it (`session-event.ts:66-79`). So 3.2 changes the base and the shared `SessionEvent` schema, which contradicts the boundaries row "base `ConversationService` — reused, unchanged". | Decide it now: the base echoes a purpose-supplied `contextLabels` (say from `accept`'s result), added to `ownerTextEventSchema` in api-schemas, with a base spec. Fix the boundaries row (`arch.conversations#1`). |
| 6 | major | Phase 3 | `accept(conv, input)` gets only the `ConversationView`. It does not know the request's place (`projectIds`) or the person's `personId`, which `SiteAskReads.startOf(place, personId, subject)` needs to check readability. | Resolve `viewing` in `SiteConversations.message`, which has `place` and `asker`, through `startOf` (it already returns null for an unreadable subject). Refuse NOT_FOUND before `deliver`, and pass the resolved labels and paths as `context`. The purpose only parses and frames. |
| 7 | major | Phase 3 / 2.4 | The assist purpose serves every Ask start (the CR assistant, intake, the web's Ask), not only the site (`purpose.ts:61-78`). A `contextSchema` that requires `viewing`, framing, or a site primer in `AskService.reopen` would change all of them. | The schema accepts absent context. Framing and the primer apply only when `askSiteOf(conv.ref) !== null`. Add a spec showing a non-site Ask's turn text and re-open are unchanged. |
| 8 | major | 2.4 | The resume decision is not `AskService`'s and is not in `AgentSessionRunner.port.ts`. `HostedSessions.open` picks resume or fresh itself (`resumeFor`, `HostedSessions.ts:229-261`). When it resumes it sends `resumePrompt`, otherwise `params.initialPrompt` (`SessionHost.port.ts:33-37`). `AskService.reopen` passes no `resumePrompt` (`AskService.ts:296-317`) and cannot tell which path ran (`open` returns only `{ sessionId }`). | Pass `initialPrompt: primer + message` and `resumePrompt: message`; the host already chooses. For `site.summarised` to fire only on a fresh start, `SessionHost.open` must report `resumed`. That touches `agent-execution/infrastructure/agents/sessions/`, so the release gate (`pnpm cr:test`) applies. Correct the Notes line "Nothing here is under … `infrastructure/agents/`", or emit the marker without the host. |
| 9 | major | 2.3, release order | "`message` and `answer` on a conversation that is not current refuse NOT_FOUND." Core ships before Product, and Product's old shell keeps using per-subject conversations (Risks, Notes). If "not current" means "not the product conversation", the old shell's messaging breaks the day Core deploys. A closed conversation is already refused: `CLOSED` 409 (`ConversationService.ts:215-216`). | Define "not current" as closed. Either keep the base's `CLOSED` or map it to NOT_FOUND in `SiteConversations`. Also say what `decide` and `undo` do on a history conversation; today they still run (`site-conversations.ts:314-345`). |
| 10 | major | 1.3 | `areasOf` on `FinishedActivities` widens a port whose job is activity history (`FinishedActivities.port.ts:26-28`; `std.solid-in-run-services#4`, `#12`). It also claims "read from the pipeline facts". Facts hold `declaredAreas` and `changedFiles` (`facts.ts:84,119`), but `changed` areas need placing with today's code map (`placeChanges(index, …)`, `in-flight/areas.ts:34`). `FinishedActivities`' implementation has no code-map dependency (`finished-activities.ts:14-17`). | Add a small port (for example `ChangeRequestAreas.of(ids)`) implemented with the same `placeChanges` call `pipeline-view.ts:482` makes, so there is one placement. Give it its own contract and fake. |
| 11 | major | 1.4–1.6, 6.3 | A functional area id belongs to one repository's code map (`RepositoryFunctionalAreas.of(repositoryId)`). `{ projectId, id }` drops the repository, so two repositories in one project with the same area id collide in the filter and the counts. | Key by `{ projectId, repositoryId, id }` on `SiteRequest.functionalAreas` and in the `functional-areas` reply; the filter groups by project. |
| 12 | major | Phase 6 → 7/8 | 6.2 removes `open`/`close` from the assistant port and 6.4 removes `ListSettings.grouping`, but their callers are only rebuilt in Phases 7–8: `assistant/core/services/conversation.ts:42` (`close`), `work-table.tsx:24-38` and `work-list.tsx:110` (`grouping`). Phase 6's `check:quick` cannot pass. | Move each caller change into the phase that removes the member, or keep the old members until 7.3 and 8.1 remove their last callers. |
| 13 | major | 5.1 / 7.3, settings | List density gets two homes. 7.3 says Rows / Condensed is "the existing `view`", but `view` is `'Label' \| 'Line'`, the status display (`work-items/core/ports/settings.ts:6`; Core's `status: 'label' \| 'line'`). 5.1 also stores `list: 'comfortable' \| 'condensed'` under `conversation`. `std.solid-in-run-services#7`, `#11`. | One owner: density goes in the work-list settings (a new field), not in `conversation`. Keep `view`'s meaning. |
| 14 | major | 4.1 | "The `message` event gains `files: SiteFile[]`." `siteEventsOf` builds events synchronously from stored events (`site-filter.ts:283-297`); the echo holds only ids. Names and sizes need an `Attachments` read. | Name the owner: `SiteConversations.events` reads the page's file ids in one call and enriches. Or have the echo carry the name and type. Add a spec. |
| 15 | minor | 1.4 | Adding `functionalAreasOf` to `RequestProgress` without changing its shared contract and fake (`test/port-contracts/RequestProgress.contract.ts`, `dispatch/core/ports/__fakes__/FakeRequestProgress.ts`). Plan's L requirement. | List both in 1.4. |
| 16 | minor | 2.1 | Other conversations are closed only "on opening". A person who already has a `product`-kind conversation gets it reused (`AskService.openIn` finds it, `AskService.ts:229-230`), so their per-subject ones never close. | Close the others on every `current` call. Closing is idempotent. |
| 17 | minor | 4.4 / 2.4 | "The base emits a `site.summarised` purpose event." The base knows nothing of the site; the purpose emits it. `site.file` and `site.summarised` must also join the assist purpose's `events` registry (`purpose.ts:66-69`), or `emitPurposeEvent` refuses them with 422 `UNKNOWN_EVENT`. | Name the registry entries and schemas in 2.4 and 4.3. |
| 18 | minor | 4.5 | Two routers share `GET /products/:productId/files/:id`. The conversation router runs first and refuses non-images (`agent-execution/features/assist/site.routes.ts:167`) with `inline` and no filename; the request router falls back (`product/features/product/site.routes.ts:159`). | Say so in 4.5: for Markdown and CSV use `attachment; filename*=…`, as the request route does, and keep the fall-through. |
| 19 | minor | 4.3 | "CSV must parse". Core has no CSV parser. | Define the check (for example RFC 4180 quoting with the same number of columns per row) as a small pure function, or name the dependency. |
| 20 | minor | 5.2 | "Record the compatibility stamp." Recording without first running the check blesses any break. | `pnpm --filter @rogo/site-api compat` must pass against the old stamp, then `compat:record`. |
| 21 | minor | 5.1 | It does not say which `SiteSettings` scope `conversation` is stored under: per place (`placeScope`) or per customer, as `lastPlace` is. "Follows them across devices" fits either. Drag-resizing two panels would write to Core on every move. | Name the scope. Save widths on drag end or debounced. |
| 22 | minor | 6.4 | `ListSettings.grouping` goes, but Core's `workListSettingsSchema.groupBy` is still required (`site-api/src/settings.ts:6`). | Product's adapter keeps writing `groupBy: 'none'`, or Core makes it optional in 5.1. |
| 23 | minor | 3.2 | A message held while questions are open is flushed through `turnText` without `accepted` (`ConversationPurposes.port.ts:115`), so its `viewing` is lost. | Keep the last viewing per conversation, as target chat's `latest` does (`TargetChatService.ts:323,340`). |
| 24 | minor | 7.1 | 7.1 adds the Panels / Bar / Full / Window switch before Phase 8 builds those placements. | Move the switch to 8.1. |
| 25 | minor | Paths | "Spec beside the existing site-conversations spec": there is no unit spec beside `site-conversations.ts`; the existing one is `apps/api/test/integration/site-conversations.int.spec.ts`. The lab's `styles.css` is `src/styles.css`, not under `src/ui/`. | Correct the paths. |

## What holds

- It reuses the right owners for most of the work: the base's check, echo and delivery,
  `Attachments`, `SiteSettings`, `site-filter.ts`'s field-by-field filter, and the `site_show_image`
  pattern for `site_make_file`. No new table; agent file versions are read from the transcript.
- The functional-area rule moves to one place in `packages/api-schemas`, and Delivery delegates to
  it. 1.2's "spec stays green unchanged" is the right proof.
- Keeping `openConversation` until Product's release, and treating its removal as a release
  follow-up rather than a phase.
- Gates match both AGENTS.md files: touched specs while working, `check:quick` between phases,
  `pnpm check` (e2e:smoke included) once at the end in each checkout. Final checks run against the
  local Core site, not prod. No `cr:test` or deploy step appears as a plan item.
- Markdown is rendered as text only and CSV as a table, consistent with Product's rule that model
  output is never executed as HTML.
- The site event union is `knownOnly`, so Product's old copy ignores the new `file` and
  `summarised` events until it is refreshed.
