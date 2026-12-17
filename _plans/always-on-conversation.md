# One always-on conversation per person

> **SOLID requirements:** every phase of this plan is built and reviewed against these; a step
> that departs from one says which and why, beside the step.
> - **S** — one reason to change per module: building, checking, storing and rendering are
>   separate units.
> - **O** — a new kind (a level, a check, a source, a format) is added by registering it, never by
>   editing a switch over kinds.
> - **L** — every implementation of a port is substitutable: the port's shared contract spec runs
>   against each one, its fake included.
> - **I** — code depends on small ports, not one wide contract.
> - **D** — core depends on ports; adapters implement them, never the reverse.

## Progress

- [ ] Phase 0 — Requirements and layout chosen
  - [x] 0.1 Operator's requirements recorded (2026-12-17)
  - [x] 0.2a Working sample of every layout and variant: `_repos/rogo-conversation-lab` (2026-12-17)
  - [x] 0.2b Layout and variants chosen in the lab; open questions decided (2026-12-17)
    - [x] Layout: C · Docked, panels / bar / full / window always available (operator, 2026-12-17)
    - [x] Variants: Areas-only navigator, Bubbles, Card, One line, Header, Comfortable (operator: "cleanest, most professional", 2026-12-17)
  - [x] 0.2c Design: one conversation per person per product place, files in and out, functional areas, layout preference (2026-12-17)
  - [x] 0.3 Phases written from the design (2026-12-17)
- [ ] Phase 1 — Core: functional areas for the site
  - [ ] 1.1 One shared rule for a change request's functional areas (`packages/api-schemas`)
  - [ ] 1.2 Delivery's grouping reads the shared rule
  - [ ] 1.3 `FinishedActivities.areasOf` for finished change requests
  - [ ] 1.4 `RequestProgress.functionalAreasOf` in `ProductProgress`
  - [ ] 1.5 `SiteRequest.functionalAreas`, filled by `SiteRequests`
  - [ ] 1.6 `GET …/functional-areas`: each project with its functional areas
- [ ] Phase 2 — Core: one conversation per person per product place
  - [ ] 2.1 `SiteConversations.current`, closing the person's per-subject conversations on that place
  - [ ] 2.2 `GET …/conversation` and `SiteConversation.current`
  - [ ] 2.3 A closed (history) conversation refuses messages and answers
  - [ ] 2.4 Re-open primer: resume when it can, else a summary of the conversation
- [ ] Phase 3 — Core: what the person is looking at goes with each message
  - [ ] 3.1 `viewing` on the message body and its labels on the message event
  - [ ] 3.2 The assist purpose parses, checks and frames `viewing`
- [ ] Phase 4 — Core: files in and out
  - [ ] 4.1 Upload to the conversation and `fileIds` on a message
  - [ ] 4.2 `attachment_add` on the site tool list
  - [ ] 4.3 `site_make_file` and the `site.file` event
  - [ ] 4.4 The Files list
  - [ ] 4.5 Download of every file of the person's own conversation
- [ ] Phase 5 — Core: layout preference, site-api package and documents
  - [ ] 5.1 `conversation` site settings
  - [ ] 5.2 Client, route table and compatibility stamp
  - [ ] 5.3 Core's architecture documents
- [ ] Phase 6 — Product: the copied API, ports, adapters and contracts
  - [ ] 6.1 Copy the site API
  - [ ] 6.2 Assistant port: one conversation, history, viewing, files
  - [ ] 6.3 Work port: projects and functional areas
  - [ ] 6.4 Settings port: conversation layout
  - [ ] 6.5 Boundaries
- [ ] Phase 7 — Product: the shell (layout C)
  - [ ] 7.1 Header: placements, no Manage areas link, no per-subject Ask
  - [ ] 7.2 Areas navigator, collapsed rail and area pop-up (⌘J)
  - [ ] 7.3 The flat request list with its filters
  - [ ] 7.4 The opened request below the list
  - [ ] 7.5 The Manage areas page goes
- [ ] Phase 8 — Product: the conversation
  - [ ] 8.1 One conversation, docked, with Bar and Full
  - [ ] 8.2 The conversation window
  - [ ] 8.3 What the agent sees, one line with Leave out
  - [ ] 8.4 Files in: drop, paste, pick
  - [ ] 8.5 Files out: cards, viewer, download, the Files list
  - [ ] 8.6 Per-subject entry points go; New request opens the conversation
  - [ ] 8.7 Product's documents
- [ ] Final verification (both checkouts)

## Requirements (operator, 2026-12-17)

1. **The conversation is the main interface** — upfront, not a header link, not an afterthought;
   the work list, request pages and area management sit around it.
2. **One session per person, always on.** Never opened or closed per subject. Today rogo-core opens
   one conversation per subject (product, area, request; `site-conversations.ts` `open`, keyed by
   `kind` + `subjectId`, capped open count) and the site's panel starts hidden
   (`panel.tsx`, `visible = false`). Both change.
3. **Shown in many places** — where it appears depends on what the person is doing and on their
   preference; every place shows the same session.
4. **"Ask about an area" goes.** Per-subject entry points (Ask about an area, Ask about this request,
   Discuss) are replaced by the one session; what the person is looking at becomes context inside it.
5. **New request is a command inside the conversation**, not a separate page or a thread of its own.
   The existing proposal flow (draft offered, accept / dismiss / undo) is what files it.
6. **Every panel slides, collapses and expands** — the conversation and the other panels alike.
   Today only the conversation resizes (drag, keyboard, double-click reset) and it has no collapsed
   or expanded state.
7. **Work and areas are one panel.** The work list and Manage areas combine into one navigator: requests
   listed under their areas, area add / rename / move / archive in place. The separate Manage areas
   page and header link go.

8. **Files and notes go in through the conversation, as in rogo-mvp** (operator, 2026-12-17): the
   person uploads files (drop or paste into the composer) and writes notes; they land on what is
   in context (the open request or area). Today rogo-core's site API has notes and files on a
   request (`SiteNote`, `SiteFile`, add-note and add-file writes, 10 MB a file, 10,000 characters a
   note) and an `image` conversation event; the conversation has no upload of its own.
9. **The agent creates files for the person** (operator, 2026-12-17): a document, CSV or similar
   made in the conversation shows as a file card; the person opens it in a viewer and downloads it.
   Nothing like this exists in rogo-core today: new.

10. **The request list filters by project → functional area** (operator, 2026-12-17), beside the
    product area picked on the left. One multi-select: projects with their functional areas
    nested under them; ticking a project ticks all of its functional areas, ticking some shows it
    partly ticked. Each project has "Not determined yet" (Rogo sets functional areas later from
    the repo's code map), and "No project" sits at the end. The site API has `projectIds` on a
    request; functional areas per project and per request are not exposed to the site yet: new.

## Layout and variants — decided: C · Docked (operator, 2026-12-17)

- **Layout C · Docked:** work & areas navigator on the left, the page (work list, request, area) in
  the middle, the conversation docked on the right. Every panel collapses to a rail.
- **Three placements of the one session, always available**, switched from the conversation itself:
  - **Panels** (default) — docked on the right.
  - **Bar** — a floating ask bar over the page; the navigator stays.
  - **Full** — the conversation full screen; the navigator as a rail.
  - **Window** — the conversation in its own browser window (as rogo-mvp's pop-out,
    `popout.ts`); the page keeps the full width, a rail offers "go to window" and "put back". Both
    windows stay in step, and what is open in the page is the window's context. Very important to
    the operator (2026-12-17).
- **Requirement 1 is met by bar and full:** they keep the conversation upfront in a docked layout.
- **Superseded:** the earlier proposal of A (conversation in the centre) as the default.

Variants (0.2b):

- **In-chat cards (from D):** work lists, a brief "since yesterday", and proposals as cards in the
  transcript.
- **Navigator — "Areas only" (operator's proposal, 2026-12-17, now the lab's default):** the left
  panel lists areas only. Picking one lists its requests at the top of the main area, as a flat,
  filterable list with no grouping (Rows or Condensed). The opened request shows below the list
  (variants: beside the list, or replacing it). Collapsed, the rail switches area in a pop-up
  (also ⌘J) without expanding the panel.
- **No repetition (operator, 2026-12-17):** what the highlighted list row already shows (title,
  area, status, updated) is not repeated in the request opened below it; list and opened request
  have slightly different backgrounds.
- **Variants — decided (operator asked for the cleanest, most professional option, 2026-12-17):**
  - Messages: **Bubbles** — no name margin eating the dock's or window's width.
  - Proposals: **Card** — the full draft where the person decides to file it.
  - What the agent sees: **One line** ("The agent sees … · Leave out") — chips repeated what the list
    already highlights; quiet would hide it in the window.
  - Waiting on you: **Header** — one place, always visible; not in the transcript or the areas tree.
  - Density: **Comfortable**; the request list has its own Condensed toggle.
  - In-chat cards: the "Since yesterday" brief stays; work lists only when asked.

Shared by every placement: one transcript with day dividers; "Viewing: …" context chips on each
message, removable; `/` commands (`/new` first) that end in a proposal card with Accept / Edit /
Dismiss and undo; "waiting on you" shown in the header, outside the transcript.

Working sample: `_repos/rogo-conversation-lab` (`pnpm dev`, port 19650) — all four layouts, the three
placements and the variants, switchable live.
Mockups: canvas "Conversation-first Nexus: 4 layouts" (https://claude.ai/artifact/WMARguZcKkPbXsR142Vkyn).
Research: `rogo-mvp/reports/Conversation first work app UI.md`.

## Design (0.2c, 2026-12-17)

Read against Core's `arch.structure`, `std.solid-in-run-services`, `arch.conversations`,
`arch.product`, `arch.attachments`, and Product's AGENTS.md. No frozen surface is touched. Nothing
here is under an `infrastructure/temporal/` or `infrastructure/agents/` folder.

### What exists and is reused

- **The base conversation** (`agent-execution/core/conversations`): check, echo, deliver, hold and
  flush, re-open a parked session, one call at a time per key. `DeliverInput` already carries
  `attachmentIds` (the base links a message's files when it records it) and `context` (parsed by
  the purpose's `contextSchema`, framed by its `turnText`).
- **The site conversation** (`agent-execution/core/assist/site-conversations.ts`, `SiteConversations`):
  open by subject, list, message (ledger, daily caps), answer, events, decide, undo, image
  download, close. Events are filtered field by field (`site-filter.ts`) and announced to the
  place's feed (`site-conversation-events.ts`).
- **Attachments** (`work-tracking/core/ports/Attachments.port.ts`): checked upload,
  customer-scoped, linked by owner, swept when unlinked. `text/markdown` and `text/csv` are
  already allowed types. The site conversation owner kind `site_conversation` exists (images).
- **Site tools**: `note_add` is already on the site list (`site-tools.ts`); `site_show_image` and
  `site_show_comparison` show the pattern for a conversation-only tool (`site-images.ts`).
- **Site settings** (`platform/core/site-settings/`, `SiteSettings`): per person and place.
- **Functional areas**: `RepositoryFunctionalAreas` (work-tracking) reads a repository's code
  map; projects and their repositories come from `OrgDirectory`.

### Core changes

1. **One conversation per person per product place.** `SiteConversations.current(asker, place)`
   finds or opens the person's one conversation, start kind `product`; a new route
   `GET /products/:productId/conversation` returns it (opening it on first use). The person
   cannot close it. On first open, the person's earlier per-subject conversations on that place
   are closed through the base and stay readable through the existing list and events routes,
   each with its subject (the read-only history). `open` by subject is removed with its callers.
   Per *product place*, not per customer: a site grant is per product, and the site shows one
   product.
2. **What the person is looking at goes with each message.** The message body gains
   `viewing: { kind: 'area' | 'request', id }[]` (at most 3). The assist purpose's
   `contextSchema` parses it, `accept` resolves each entry under the person's grants (an entry
   they cannot read is refused `NOT_FOUND`), and `turnText` puts a `<viewing>` block with the
   subjects' names and paths before the text. Framing is not echoed (Constraint 2's exemption);
   the echoed message keeps the labels so the site shows "about …".
3. **Files and notes in.** `POST /products/:productId/conversation/files` takes raw bytes, name
   and type and uploads through `Attachments` (unlinked until sent, swept after 24 h if never
   sent). The message names them in `attachmentIds`; the base links them to the conversation
   when it records the message. Notes go on a subject through `note_add` (already a site tool,
   approved as a card). `attachment_add` joins the site tool list so the agent can offer, as a
   card, to put a conversation file on a request or area. With nothing in `viewing`, a file
   stays on the conversation until the person accepts such a card.
4. **Files the agent makes.** A new conversation-only tool, `site_make_file`
   (`assist/site-files.ts`, beside `site-images.ts`): `{ name, format: 'markdown' | 'csv',
   content, revises?: fileKey }`. It checks the content (size cap, UTF-8, CSV that parses),
   uploads through `Attachments` linked to the conversation, and emits a `site.file` purpose
   event `{ fileId, fileKey, name, format, version, bytes }`. A revision is a new file with the
   same `fileKey` and the next version. The transcript is the one record: the Files list
   (`GET …/conversation/files`) is the latest version per `fileKey`, read from the conversation's
   events, with older versions under it. No new table. Excel and PDF are left for later.
5. **Download.** `SiteConversations.image` becomes `file`: the same owner and reader check, for
   every file linked to the person's own conversation (theirs and the agent's). The client's
   download route serves them; a Markdown or CSV file is a download with `nosniff`, never
   rendered by Core.
6. **Functional areas for the site.** `GET /products/:productId/functional-areas` returns each
   eligible project with its functional areas (`OrgDirectory` → repositories →
   `RepositoryFunctionalAreas`). `SiteRequest` gains `functionalAreas: { projectId, id }[]`,
   empty until Rogo determines them. Which Core owner gives a work item's functional areas (the
   change request's declared, else designed, areas) is named in the detailed design; it must be
   one owner, and Delivery's grouping rule (today in the web's `deliverySections`) reads the
   same one instead of its own copy.
7. **Layout preference.** `SiteSettings` gains `conversation`: placement (`panels`, `bar`,
   `full`), list density (`comfortable`, `condensed`) and the two panels' open and width. The
   window placement is not stored: it is a live window, not a preference.
8. **`packages/site-api`.** Schemas, route table and client for 1–7, and the recorded
   compatibility stamp (`compat/recorded.json`).

### Product changes

1. **The shell from the lab** (`_repos/rogo-conversation-lab`): layout C, areas-only navigator
   with the rail's area pop-up and ⌘J, the flat request list with its status pills, text filter,
   project → functional area multi-select and Rows / Condensed, the opened request below the list
   (no repeated title, area, status or updated), list and request on different backgrounds.
   Areas management moves into the navigator; the separate Manage areas page and header link go.
   `/[place]/work/new` stays for manual entry.
2. **The conversation** (assistant domain): one conversation, always present; placements panels,
   bar, full and window. The window is a route of its own (`/[place]/conversation`); the two
   windows share hints only (opened, closed, focus) — state is read from Core's events in both,
   as Core's `popout.ts` does. Per-message `viewing` from what is open, shown as one line with
   Leave out. Upload by drop and paste. File cards with a viewer (Markdown rendered as text
   without HTML, CSV as a table) and Download; Files in the conversation header. Earlier
   conversations shown as read-only history, each with its subject. The per-subject entry points
   (Ask about an area, Ask about this request, Discuss) go.
3. **Sample place parity.** Every new port gets its sample adapter and runs the same contract
   from `test/contracts`.

### Service boundaries

| Policy | Owner | Reused or new | Consumers |
|---|---|---|---|
| One conversation per person per place, and its history | `SiteConversations` | reused, extended (`current`) | site routes, Product assistant |
| Check, echo, hold, deliver, re-open | base `ConversationService` | reused, unchanged | every message and answer |
| What a message may carry as context, and how the model is told | assist purpose (`contextSchema`, `accept`, `turnText`) | reused extension point | site messages |
| File checks, storage, links, sweep | `Attachments` | reused | upload route, `site_make_file`, `attachment_add` |
| Linking a message's files | base on record | reused | site messages |
| Making and versioning an agent file | `site_make_file` | new, beside `site_show_image` | the model |
| The Files list | read from the transcript (`site.file` events) | new read, no new store | Files route |
| Who may download a conversation file | `SiteConversations.file` | reused (`image` generalised) | download route |
| What leaves Core per event | `site-filter.ts` | reused, two new fields | events route, feed |
| A project's functional areas | `RepositoryFunctionalAreas` via `OrgDirectory` | reused, composed | site read |
| A work item's functional areas | one Core owner, named in detailed design | to be chosen; Delivery's web copy delegates | site requests, Delivery |
| Layout preference | `SiteSettings` | reused, one more key | Product settings port |
| Window state between two browser windows | Core's events (hints only between windows) | reused rule from `popout.ts` | Product window route |

Shared guarantees: the base's check-before-echo and one-call-per-key, the attachments'
checked-before-stored and swept-when-unlinked, and the site's field-by-field filter — each
obtained through its existing owner; the change adds none of its own.

### Risks

- **One session for months.** The model's context grows. The base re-opens a parked session and
  the harness compacts; the detailed design says what a re-open is primed with (a summary of the
  transcript, the person's open subjects) and how the site shows the summarised-history marker.
- **The daily message caps** stay per person and per customer; the open-conversations cap no
  longer matters with one conversation.
- **Removing `open` by subject** breaks the site's current entry points; Core keeps the route
  until Product's release with the new shell has shipped, then removes it.

## Decisions (operator, 2026-12-17)

- **Layout preference** is stored in the person's site settings in rogo-core, so it follows them
  across devices.
- **Commands:** `/new` (New request), `/find`, `/status`, `/area`, `/edit`.
- **Existing per-subject conversations** fold into the one session as read-only history, each
  marked with its subject.
- **A file or note with nothing open** stays in the conversation; the agent offers to attach it to
  a request or area.
- **Agent-made files:** Markdown and CSV first, Excel and PDF later; a revision is a new version of
  the same file; listed under **Files** in the conversation header besides the cards in the
  transcript; any can be attached to a request.

## Phases

Two checkouts, Core first. Each checkout runs its own gates: while working the touched specs
(Core: `pnpm --filter @rogo/api exec vitest run <file>`; Product: `pnpm test <file>`), between
phases its `pnpm check:quick`, at the end its `pnpm check`. Product's phases start once Core's are
done, from Core's `packages/site-api/src` copied unchanged.

### Detailed design decisions

- **A work item's functional areas — one rule, in the shared package.** Delivery's web code
  holds it today (`apps/web/src/dispatch/lib/deliverySections.ts`, `areaOf`: first declared, else
  first designed) and the api builds the facts in `dispatch/core/in-flight/area-index.ts`. The
  rule moves to `packages/api-schemas/src/dispatch/in-flight/areas.ts` as two pure functions over
  the existing `areas` shape: `functionalAreasOf(areas)` (changed, then declared, then designed,
  each once — area-index's order) and `firstFunctionalArea(areas)` (Delivery's). Both apps import
  them; nobody keeps a copy. `ProductProgress` (dispatch, the owner that already maps a site
  request to its change requests) answers per request, with the member's project.
- **A long-running conversation on re-open.** `AskService.reopen` keeps resuming the provider
  session when it has a resume anchor (today's path). When it has none, or the resume is refused,
  the new session's first prompt is a primer built by a pure function from the transcript: the
  last 30 messages of the person and the agent, the Files list, and the cards still open. The
  base emits a `site.summarised { upToSeq }` purpose event at that point; the site shows it as the
  summarised-history marker. Nothing else changes in the base.
- **Labels of what was viewed** travel on the echoed message: the purpose returns them from
  `accept` (its `Accepted`), and `site-filter.ts` shows them as `viewing` on the `message` event.
  If the base does not keep `Accepted` on the echo, 3.2 adds one base-owned field
  (`contextLabels`) to the echo in `ConversationService.deliver`; no purpose writes the echo.
- **Agent file versions** are read from the transcript: the first version's file id is the
  `fileKey`, a revision counts the earlier `site.file` events with that key. No table.
- **Markdown is shown as text, never as HTML** (Product's rule: model output is never executed
  as HTML): paragraphs, headings and lists from a small renderer that emits only text nodes; CSV
  as a table. No new dependency.

### Phase 1 — Core: functional areas for the site

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 1.1 `packages/api-schemas/src/dispatch/in-flight/areas.ts`: `functionalAreasOf`,
  `firstFunctionalArea`; spec beside it.
- 1.2 `apps/web/src/dispatch/lib/deliverySections.ts` `areaOf` calls `firstFunctionalArea`;
  `deliverySections.spec.ts` stays green unchanged.
- 1.3 `change-requests/core/ports/FinishedActivities.port.ts` gains
  `areasOf(changeRequestIds)` → `{ declared, designed?, changed }` per change request, read from
  the pipeline facts (`change-requests/core/pipeline/in-flight/facts.ts`); its fake and its shared
  contract under `apps/api/test/port-contracts/`.
- 1.4 `dispatch/core/ports/RequestProgress.port.ts` gains `functionalAreasOf(customerId,
  requests)` → `Map<requestId, { projectId, id }[]>`; `ProductProgress` answers from the in-flight
  snapshot for live change requests and `areasOf` for finished ones, through
  `functionalAreasOf`; spec beside `ProductProgress.ts`.
- 1.5 `packages/site-api/src/requests.ts`: `SiteRequest.functionalAreas`
  (`{ projectId, id }[]`, empty until determined); `product/core/site/site-requests.ts` fills it
  from 1.4.
- 1.6 `product/core/site/site-functional-areas.ts`: the place's projects (`siteProjectsAt`) →
  their repositories (`OrgDirectory`) → `RepositoryFunctionalAreas`, as
  `{ projectId, name, functionalAreas: { id, label }[] }[]`; route `functionalAreas`
  (`GET /products/:productId/functional-areas`) declared with `declareSite` at the place under
  `work.view`, beside the requests routes.

**Verification:** the touched specs; `pnpm check:quick` in rogo-core green.

### Phase 2 — Core: one conversation per person per product place

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 2.1 `agent-execution/core/assist/site-conversations.ts`: `current(asker, place)` finds the
  person's open conversation with start kind `product` and `siteProductId`, or opens it through
  `AskService.open` under `locked`; on opening it closes the person's other open conversations on
  that place through `Conversations.close`. Spec beside the existing site-conversations spec.
- 2.2 `SiteConversation.current: boolean` (`packages/site-api/src/conversations.ts`); route
  `conversation` (`GET /products/:productId/conversation`) in
  `agent-execution/features/assist/site.routes.ts`, same permission as `openConversation`.
  `openConversation` stays until Product's release with the new shell (Notes).
- 2.3 `message` and `answer` on a conversation that is not current refuse `NOT_FOUND`;
  `events` and `list` keep serving it as history. Spec.
- 2.4 `agent-execution/core/assist/site-primer.ts`: `primerOf(events, files, openCards)` (pure);
  `AskService.reopen` uses it when there is no resume anchor or the resume is refused, and emits
  `site.summarised`; `site-filter.ts` passes it as `summarised { upToSeq }`. First confirm in
  `AgentSessionRunner.port.ts` (`resume`) how a refused resume is reported. Specs: the pure
  function, and reopen on fakes.

**Verification:** the touched specs; `pnpm check:quick` green.

### Phase 3 — Core: what the person is looking at goes with each message

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 3.1 `siteMessageBodySchema.viewing`: `{ kind: 'area' | 'request', id }[]`, at most 3; the
  `message` event gains `viewing?: string[]` (labels) in `site-filter.ts`.
- 3.2 The assist purpose (`assist/purpose.ts`): `contextSchema` for `viewing`; `accept` resolves
  each entry through `SiteAskReads` under the person's grants (unknown or unreadable →
  `NOT_FOUND`, nothing echoed) and returns the labels; `turnText` puts a `<viewing>` block with
  names and paths before the text. `SiteConversations.message` passes `viewing` as `context`.
  Specs: a refused entry echoes nothing (Constraint 2); the framing reaches the model and is not
  shown; the labels are on the event.

**Verification:** the touched specs; `pnpm check:quick` green.

### Phase 4 — Core: files in and out

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 4.1 Route `uploadConversationFile` (`POST …/conversation/files`, raw bytes, `name`,
  `contentType`) uploads through `Attachments` (unlinked until sent, so swept after 24 h if
  never sent); `siteMessageBodySchema.fileIds` (at most 10); `SiteConversations.message` checks
  each is of the place's customer and passes them as `attachmentIds`; the base links them when it
  records the message. The `message` event gains `files: SiteFile[]`.
- 4.2 `assist/site-tools.ts`: `attachment_add` joins the site tool list (an approval card), with
  its card label in `site-filter.ts`; first confirm it in `product/features/agent-interface/tools.ts`.
- 4.3 `assist/site-files.ts`: `site_make_file` `{ name, format: 'markdown' | 'csv', content,
  revises? }` — UTF-8, at most 1 MB, CSV must parse; upload and link to the conversation
  (`site_conversation`); emit `site.file { fileId, fileKey, name, format, version, bytes }`.
  Registered where `siteImageTool` is. `site-filter.ts` and the site-api event union gain
  `file`. Specs: a revision gets the next version under the same key; a bad CSV is refused.
- 4.4 `filesOf(events)` (pure, `site-files.ts`): the latest version per `fileKey` with older
  versions; route `conversationFiles` (`GET …/conversation/files`).
- 4.5 `SiteConversations.image` becomes `file`: any file linked to the person's own
  conversation; the `file` route (`GET …/files/:id`) serves it, Markdown and CSV as a download
  with `nosniff`. Specs: another person's file is `NOT_FOUND`.

**Verification:** the touched specs; `pnpm check:quick` green.

### Phase 5 — Core: layout preference, site-api package and documents

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 5.1 `packages/site-api/src/settings.ts`: `siteConversationSettingsSchema`
  `{ placement: 'panels' | 'bar' | 'full', list: 'comfortable' | 'condensed', panels: { nav,
  dock: { open, width } } }`; routes `conversationSettings` / `saveConversationSettings`;
  `platform/core/site-settings/SiteSettings.ts` stores it under the key `conversation`.
- 5.2 `packages/site-api/src/client.ts` and `routes.ts` carry every new route; record the
  compatibility stamp (`packages/site-api/compat/recorded.json`, through `compat/check.mjs`).
- 5.3 `_rogo/architecture/product.md` ("The site API": one conversation per person and place,
  viewing, files, functional areas, conversation settings) and `_rogo/architecture/conversations.md`
  (the site Ask is one per person and place; the primer).

**Verification:** `pnpm check:quick` green in rogo-core.

### Phase 6 — Product: the copied API, ports, adapters and contracts

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 6.1 `ROGO_CORE_CHECKOUT=../rogo-core pnpm core-api:copy`; `pnpm core-api:check`.
- 6.2 `src/domains/assistant/core/ports/assistant.ts`: `open`, `list` and `close` by subject give
  way to `current()`, `history()`, `send(id, text, viewing, fileIds)`, `upload(file)`,
  `files(id)`, `file(id, fileId)`; `Turn` gains `files`, `viewing`, the agent `file` and the
  `summarised` marker. `infrastructure/api/assistant.ts`, `infrastructure/sample.ts` (one
  conversation per person and place; a scripted CSV for an "export" cue), `test/contracts/assistant.ts`,
  `test/core/fake-conversations.ts`.
- 6.3 `src/domains/work-items/core/ports/work.ts`: `Row.projectIds`, `Row.functionalAreas`, and
  `projectAreas()`; `infrastructure/api/work.ts`, the sample seed (`infrastructure/requests.ts`),
  `test/contracts/work.ts`, `test/core/fake-requests.ts`.
- 6.4 `core/ports/settings.ts`: `ConversationSettings` read and save beside `ListSettings`;
  `validateSettings`; `infrastructure/cookie-settings.ts` and `infrastructure/api/settings.ts`;
  `test/contracts/settings.ts`. `ListSettings.grouping` goes (the list is flat); a stored value is
  ignored on read.
- 6.5 `tools/boundaries.mjs` and `test/boundaries.spec.mjs` for any new folder.

**Verification:** `pnpm test test/contracts.spec.ts` and the `api-*.spec.ts` files; `pnpm check:quick`.

### Phase 7 — Product: the shell (layout C)

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

Built from the lab (`_repos/rogo-conversation-lab/src/ui/Areas.tsx`, `Layouts.tsx`,
`styles.css`) with the frontend-design skill; tokens in `src/app/site.css`.

- 7.1 `src/platform/shell/shell.tsx`: the placement switch (Panels, Bar, Full, Window); the
  Manage areas link and the product `Talk` buttons go; Waiting on you stays in the header.
- 7.2 `src/domains/areas/features/navigator.tsx`: areas only, "All work" first, Find an area, add,
  rename, move and archive in place (from `area-manager.tsx` and `area-editor.tsx`);
  `area-picker.tsx`: the collapsed rail's pop-up and ⌘J. The picked area is the URL's `?area=`.
  Composed in `src/app/[place]/layout.tsx`.
- 7.3 `src/domains/work-items/features/list/work-list.tsx` and `work-table.tsx`: one flat list
  (no group headings), status pills, the text filter (titles, area paths, projects, functional
  areas), `project-filter.tsx` (projects with their functional areas nested, multi-select,
  partly ticked, "Not determined yet", "No project", Clear, Done) replacing `area-filter.tsx`,
  Rows / Condensed (the existing `view`). `groups.ts` goes with its callers.
- 7.4 `src/app/[place]/work/[id]/page.tsx` renders the list with the request below it, split and
  resizable; `request-page.tsx` gets an attached form without its title, area path, status tag
  or updated time (the highlighted row shows them); list on white, request on the warm tint.
- 7.5 `src/app/[place]/areas/` goes; its links point at the navigator.

**Verification:** DOM specs for the navigator, picker, list filters and the attached request;
Playwright on `pnpm dev` at phone and desktop widths; `pnpm check:quick`.

### Phase 8 — Product: the conversation

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 8.1 `src/domains/assistant/features/panel.tsx`: one conversation, always present, docked on
  the right and collapsible to a rail; Bar and Full; the thread select and End conversation go;
  earlier conversations shown as read-only history with their subjects; the summarised marker.
- 8.2 `src/app/[place]/conversation/page.tsx`: the chrome-less window;
  `src/domains/assistant/features/window.ts`: opened straight from the click, named per place,
  its size and position remembered, `BroadcastChannel` hints only (opened, closed, focus); state
  from Core's events in both windows; the page's rail offers Go to window and Put back.
- 8.3 The viewing line from what is open, with Leave out; `send` passes it.
- 8.4 Upload by drop, paste and pick on the composer (`validateFile`), files shown on the message.
- 8.5 File cards with a viewer (`file-viewer.tsx`: Markdown as text, CSV as a table) and Download;
  Files in the conversation header; download route `src/app/[place]/conversations/[id]/[image]`
  generalised to every file of the conversation.
- 8.6 `AreaTalk`, the request page's Talk and the areas page's Discuss go; `work/new` keeps the
  manual form, and New request in the header puts `/new` in the composer.
- 8.7 Product's `AGENTS.md` (routes, no Manage areas page, the conversation window) and its
  `_rogo` architecture documents where they name the panel or the areas page.

**Verification:** `test/conversation.dom.spec.tsx` and `test/conversation-entry.dom.spec.tsx`
updated, plus specs for files and the window's hints; Playwright at phone and desktop widths;
`pnpm check:quick`.

### Final verification

1. rogo-core: `pnpm check` (e2e:smoke included).
2. rogo-product: `pnpm check`.
3. Against the local Core site (Product's AGENTS.md, "Use a local Core site"): open the site,
   ask with a request open, drop a file, let the agent make a CSV, revise it, download both
   versions, pop the conversation out and back, filter by project and functional area.

### Notes

- `openConversation` and `closeConversation` (by subject) are removed from Core after Product's
  release with the new shell — a release follow-up, not a phase.
- Nothing here is under `infrastructure/temporal/` or `infrastructure/agents/`: no workflow
  replay concerns.
- The lab's `itemAt` variants (beside, replaces) are not built; the request opens below the list.

## Changelog

- 2026-12-17 — Requirements recorded from the operator; no design yet.
- 2026-12-17 — Layout proposed (A default, C bar, D cards); work list and Manage areas combined (req. 7).
- 2026-12-17 — Conversation lab built to choose layout and variants from working screens; choice still open.
- 2026-12-17 — Operator chose layout C · Docked with panels / bar / full always available; bar and
  full meet requirement 1. A-as-default superseded. Variants still open.
- 2026-12-17 — "Areas only" navigator, flat filterable list, request below it and the rail's area
  pop-up built in the lab as the base to choose from.
- 2026-12-17 — Window placement (own browser window, kept in step) added to the lab; the opened
  request no longer repeats its list row; list and request backgrounds differ.
- 2026-12-17 — Variants decided (cleanest, most professional): Bubbles, Card, One line, Header,
  Comfortable; the lab's defaults match.
- 2026-12-17 — Requirements 8 (files and notes through the conversation) and 9 (agent-made files to
  view and download) added.
- 2026-12-17 — Requirement 10 (one multi-select project → functional area filter) added; built in the lab.
- 2026-12-17 — Open questions decided (preference storage, commands, old conversations, files with
  nothing open, agent-made files).
- 2026-12-17 — Design (0.2c) written: Core and Product changes, service boundaries, risks.
- 2026-12-17 — Detailed phases written (0.3): five Core phases, three Product phases, final verification.
