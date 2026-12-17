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

- [x] Phase 0 — Requirements and layout chosen
  - [x] 0.1 Operator's requirements recorded (2026-12-17)
  - [x] 0.2a Working sample of every layout and variant: `_repos/rogo-conversation-lab` (2026-12-17)
  - [x] 0.2b Layout and variants chosen in the lab; open questions decided (2026-12-17)
    - [x] Layout: C · Docked, panels / bar / full / window always available (operator, 2026-12-17)
    - [x] Variants: Areas-only navigator, Bubbles, Card, One line, Header, Comfortable (operator: "cleanest, most professional", 2026-12-17)
  - [x] 0.2c Design: one conversation per person per product place, files in and out, functional areas, layout preference (2026-12-17)
  - [x] 0.3 Phases written from the design (2026-12-17)
  - [x] 0.4 Baseline: both quick gates green; unchanged-spec list recorded (2026-12-17: core check:quick pass, site-api compat 32 routes, product check:quick 365 tests)
- [x] Phase 1 — Core: functional areas for the site
  - [x] 1.1 One shared rule for a change request's functional areas (`packages/api-schemas`)
  - [x] 1.2 Delivery's grouping reads the shared rule
  - [x] 1.3 Finished requests' areas through `PipelineView.changedAreas`
  - [x] 1.4 `RequestProgress.functionalAreasOf` in `ProductProgress`
  - [x] 1.5 `SiteRequest.functionalAreas`, filled by `SiteRequests` (on the wire: `components`)
  - [x] 1.6 `GET …/functional-areas`: each project with its functional areas (on the wire: `GET …/components`)
- [x] Phase 2 — Core: one conversation per person per product place
  - [x] 2.1 `SiteConversations.current`, closing the person's per-subject conversations on that place
  - [x] 2.2 `GET …/conversation` and `SiteConversation.current`
  - [x] 2.3 A closed (history) conversation refuses messages, answers and decisions
  - [x] 2.4 Re-open primer: resume when it can, else a summary of the conversation
  - [x] 2.5 Cutover: legacy open and close after current
- [x] Phase 3 — Core: what the person is looking at goes with each message
  - [x] 3.1 `viewing` on the message body and its labels on the message event
  - [x] 3.2 Resolved by `SiteConversations`, framed by the assist purpose, echoed by the base
    > ✅ `assist/purpose.ts` — framing is applied only for site conversations (`askSiteOf(ref)`); `viewing` inside the context is optional so a non-site `context: {}` stays valid; labels ride on the owner text event (`contextLabels`) and on held messages, so a flushed turn keeps them
- [x] Phase 4 — Core: files in and out
  - [x] 4.1 Upload, checked and linked per message, and `fileIds` on a message
    > ✅ apps/api/src/work-tracking/core/ports/Attachments.port.ts — a file is linked per (conversation, file) (`messageFileOwner`), not per message, so one owner check answers "is it in this conversation"; `getMany` added to the attachment port and its contract
  - [x] 4.2 Site approval operations: attach a conversation file, add a note (request and area)
    > ✅ apps/api/src/product/features/agent-interface/site-acts.ts — the act inputs are `conversationFileId` and `requestNoteId` (the guard treats `fileId`/`noteId` as product subjects); undo needed `RequestWrites.linkFile/unlinkFile/removeNote` and `WorkItemNoteStore.remove`; the card's place and file names are filled by `siteActTool`, not the model
  - [x] 4.3 `site_make_file` and the `site.file` event
    > ✅ packages/site-api/src/conversations.ts — an agent file rides on the existing `answer` event as optional `file` (a new event variant would break compat)
  - [x] 4.4 The Files list
  - [x] 4.5 Download of every file of the person's own conversation
    > ✅ apps/api/src/agent-execution/core/assist/site-conversations.ts — download is decided by the file's conversation owners against the asker's own conversations at the place; an image's disposition now carries its filename; the unreadable-subject spec uses an idea in another product (a request there starts intake, which the fakes refuse)
- [x] Phase 5 — Core: layout preference, site-api package and documents
  - [x] 5.1 `conversation` site settings
    > ✅ packages/site-api/src/settings.ts — routes are `/me/settings/conversation` (person-level, like `/me/last-place`, declared `sitePerson`); nav and dock are `{ open, width }` with width 160–960, defaults panels, nav 260, dock 400
  - [x] 5.2 Client, route table and compatibility stamp
  - [x] 5.3 Core's architecture documents
    > ✅ apps/api/test/fixtures/governance/delivered-obligations/current.txt — the document edits move the delivered ledgers' digests (same documents and obligation counts); the capture was updated with `vitest run -u`
- [x] Phase 6 — Product: the copied API, ports, adapters and contracts
  - [x] 6.1 Copy the site API
  - [x] 6.2 Assistant port: one conversation, history, viewing, files
  - [x] 6.3 Work port: projects and functional areas
    > ✅ src/domains/work-items/core/ports/work.ts — a functional area is `{ projectId, key }` with `ProjectAreas.areas: { key, label }[]` (Core sends opaque `components`; no repository id leaves Core); the sample has two projects ("Card app", "Data feed") mapped from its product areas
  - [x] 6.4 Settings port: conversation layout
    > ✅ src/domains/work-items/core/ports/settings.ts — the conversation layout is its own small port, `Layout` (read, save), beside `Settings`, so list code does not depend on it; adapters `apiLayout` and `cookieLayout` (per person); `layoutContract` runs on both
  - [x] 6.5 Boundaries
    > ✅ tools/boundaries.mjs — no new folder in this phase (the sample project catalog is `work-items/infrastructure/projects.ts`), nothing to add; depcruise clean
- [x] Phase 7 — Product: the shell (layout C)
  - [x] 7.1 Header: placements, no Manage areas link, no per-subject Ask
    > ✅ src/platform/shell/shell.tsx — slots `waiting`, `placement`, `startRequest`, `navigator`, `conversation`; from 721 px the shell is a fixed-height workspace whose page scrolls inside it, so the dock and navigator keep the viewport's height
  - [x] 7.2 Areas navigator, collapsed rail and area pop-up (⌘J)
    > ✅ src/app/layout-state.tsx — composed as `WorkspaceNavigator` (client): the picked area from `?area=`, open and width from the persisted layout (`LayoutState`, saved through `saveLayout`, debounced); collapsed in Full; below 720 px a drawer; `changeArea` moved to `src/app/area-actions.ts`
  - [x] 7.3 The flat request list with its filters
    > ✅ src/domains/work-items/features/list/work-list.tsx — `ListSettings.grouping` removed (Core adapter always writes `groupBy: 'none'`); the preview and the list's notice went; the list's heading is the picked area; `Popover` children may be a function to close it
  - [x] 7.4 The opened request below the list
    > ✅ src/domains/work-items/features/request/split.tsx — `RequestSplit` (list over the request, resizable and hideable by pointer and keyboard); the request page marks title, area and status with `data-row-field` and CSS hides them while the list has the request's row highlighted (`:has(.work-row[aria-current=true])`), so a filtered-out or later-page request shows them; the list's heading becomes h2 under a request; list actions moved to `src/app/list-actions.ts`
  - [x] 7.5 The Manage areas page goes
    > ✅ test/roles.dom.spec.tsx — the owner journey adds an area through the navigator on the Work page
  - [x] 7.6 Waiting on you in the shared header
    > ✅ src/domains/work-items/features/waiting/waiting.tsx — a popover in the header from the rows the layout already reads; `notice.tsx`, its CSS and its spec went; `test/shell.dom.spec.tsx` covers the header's links
- [x] Phase 8 — Product: the conversation
  - [x] 8.1 One conversation, docked, with Bar and Full, and the placement switch
    > ✅ src/domains/assistant/features/conversation/ — `state.tsx` (provider), `pane.tsx` (placements, Earlier and Files sheets), `transcript.tsx`, `composer.tsx` replace `panel.tsx`; the port's `open`, `list`, `close` and `image` went with their callers; the placement is stored as Panels, Bar or Full, Window is live per tab
  - [x] 8.2 The conversation window
    > ✅ src/app/(window)/[place]/conversation/ — a root route group, so `[place]/layout.tsx` does not wrap it (same URL); size and position are kept in Core's conversation settings (optional `window`, added to `siteConversationSettingsSchema`) because Product forbids browser storage; New request while windowed writes `/new ` into the window (`write` hint, command words only)
  - [x] 8.3 What the agent sees, one line with Leave out
    > ✅ src/domains/assistant/core/services/viewing.ts — from the address (`/work/[id]`, `?area=`) with labels from the layout's rows and areas
  - [x] 8.4 Files in: drop, paste, pick
  - [x] 8.5 Files out: cards, viewer, download, the Files list
    > ✅ src/app/[place]/conversations/[id]/[file]/route.ts — `?download=1` for an attachment; any type outside the conversation types is served as octet-stream attachment
  - [x] 8.6 Per-subject entry points go; New request opens the conversation
  - [x] 8.7 Product's documents
  - [x] 8.8 Commands and in-chat cards
    > ✅ src/app/conversation-lookup.ts — `/find` and `/status` answer in the page from the work port (list cards), as does the "Since yesterday" brief; `/new`, `/area`, `/edit` go to the agent (the sample scripts them); Edit on a proposal puts `/edit <summary>` in the composer
  - [x] 8.9 History paging
    > ✅ src/domains/assistant/features/conversation/transcript.tsx — 40 recent turns, Show earlier adds 40, an open question or pending card is always kept; Core pages history threads by a keyset cursor (`before`, `older`)
- [x] Phase 9 — Product: the signed-in person, icons, a silent agent (operator, 2026-12-17)
  - [x] 9.1 The header names the signed-in person (initials button, name in its menu), from Core's `/me`
  - [x] 9.2 Sign out through Cloudflare Access's logout, offered only when the request came through Access
    > ✅ src/platform/authentication/sign-out.ts — `signOutLink` (the incoming `Cf-Access-Jwt-Assertion` decides) and `initialsOf`; `resolve.ts` `signOut()` gives none for the sample and for a local token file; covered in `test/shell.dom.spec.tsx`
  - [x] 9.3 The conversation's controls as the lab's icons (operator, 2026-12-17)
    > ✅ src/shared/ui/icons.tsx — one icon set (the lab's paths) for the whole site, replacing the areas' own; `IconButton` in `controls.tsx` keeps each control's name as its label and tooltip; placement switch icon + word, Send an arrow
  - [x] 9.4 The agent opens silent: no greeting (operator, 2026-12-17)
    > ✅ rogo-core apps/api/src/agent-execution/core/assist/AskService.ts — opening a site conversation sends the agent nothing; its session starts with the person's first message (`_rogo/architecture/conversations.md`)
  - [x] 9.5 A turn the agent cannot take is said, not silent (found on Nexus prod, 2026-12-17)
    > Core prod without `CLAUDE_CODE_OAUTH_TOKEN`: the session open failed (`authMode="subscription" requires CLAUDE_CODE_OAUTH_TOKEN`), the site saw `waiting_for_you` and no answer. `siteConversationStateSchema` (rogo-core `packages/site-api/src/conversations.ts`) has no failed or unavailable state. Core: a state or event that the turn did not run, in product language, with the compat stamp; Product: show it in the conversation and let the person send again.
    > ✅ rogo-core apps/api/src/agent-execution/core/assist/site-filter.ts — a `session.status` `error` reaches the site as an `answer` with optional `notAnswered` (a new event type or state would break compat), in product words without the reason; the message stays undelivered and goes with the next one; the primer leaves it out. Product shows it as a notice (`notice` on a turn). Compat re-recorded; covered in `site-filter.spec.ts`, `mapping-assistant.spec.ts`, `comparison.dom.spec.tsx`
- [x] Final verification (both checkouts)
  - [x] F.1 rogo-core `pnpm check` (e2e:smoke included)
    > ✅ apps/api/src/agent-execution/core/conversations/toolsets.ts — found by F.3: the agent's site reads ran in the access frame of the request that opened the session, closed by then, so `site_requests` answered empty; each read (and a viewing label) now runs under the person's own fresh grants (`withSessionGrants`), pinned in `site-conversations.int.spec.ts`
  - [x] F.2 rogo-product `pnpm check`
  - [x] F.3 Real model on the local Core site: the agent makes a CSV, revises it, both versions downloaded
    > ✅ real Claude Code session: v1 and v2 file cards, both versions downloaded; the CSV came out empty, which found the toolsets fix (F.1 note), pinned by its test
  - [x] F.4 Local Core site, scripted: open the site, ask with a request open, drop a file, agent CSV downloaded, pop out and back, filter by project and functional area
    > ✅ apps/api/scripts/site-local.ts — the fixture seeds "Add the card total" whose change request declares `arithmetic`, and the scripted agent makes a CSV before its proposal (the contracts need both); `pnpm test:core-live` 35 passed, 2 skipped (real model)
    > ✅ src/domains/assistant/infrastructure/api/assistant.ts — an agent file shows as its card only (Core's answer text is the file name, which showed twice)
    > ✅ src/domains/work-items/features/request/split.css — the opened request is a size container and goes to one column under 820 px (the workflow column collapsed beside the dock)

## Review Summary

**Last reviewed:** 2026-12-17
**Reviewers:** Claude, Codex
**Consensus:** revise (edits applied below)

### Changes Applied
- 0.4 baseline: both quick gates and the site-api compat check before any change; the specs that stay
  green unchanged are named.
- Files: the base does not link a message's files. The assist purpose (site only) checks
  provenance, links per message, copies the files in and frames them. Agent files are linked per
  version, which avoids the cap of 20 files per owner. Version allocation is serialized.
- 4.2: site approval operations replace `attachment_add` on the site list. The product toolset
  cannot target a request or a conversation-only file.
- 2.3 and 2.5: "not current" means closed. Reconciliation runs on every `current` call. A cutover
  covers the legacy open and close.
- 2.4: the primer goes through the host's `initialPrompt` / `resumePrompt`. The host reports a
  resume, which touches `infrastructure/agents/` (`cr:test` at release).
- Phase 3: `SiteConversations` resolves `viewing`, the base echoes `contextLabels`, the context
  survives a flush, and the receipt digest covers files and viewing.
- 1.3: reuses `PipelineView.changedAreas`. Area keys carry `repositoryId`. The `RequestProgress`
  contract is updated.
- Every new route updates the site route inventories. `compat` passes before `compat:record`.
- Density has one owner (work-list settings). The opened request hides only what the row shows.
- Phase 6 is additive. Old members are removed with their last callers in Phases 7–8.
- 7.6 Waiting on you moves to the header. 8.2 window layout and viewing handshake. 8.8 commands and
  cards. 8.9 history paging.
- Final verification names the real-model fixture. Consistency fixes (four placements, One line,
  route-removal timing, paths).

### Deferred to Backlog
- Excel and PDF agent files (already decided as later).
- Removal of `openConversation` / `closeConversation` from Core after Product's release (release
  follow-up).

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
- **Four placements of the one session, always available**, switched from the conversation itself:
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

Shared by every placement: one transcript with day dividers; the one line "The agent sees … ·
Leave out" for what goes with each message; `/` commands (`/new` first) that end in a proposal card with Accept / Edit /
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
  flush, re-open a parked session, one call at a time per key. `DeliverInput` carries
  `attachmentIds`, which the base copies onto the echo — it does not link them; the purpose links
  them, as target chat's `accept` does (`TargetChatService.attach`) — and `context` (parsed by the
  purpose's `contextSchema`, framed by its `turnText`).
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
   sent). The message names them in `attachmentIds`; the assist purpose's `accept` (site only)
   checks each was uploaded by this person (or is visible to them), links it to the message's own
   owner, copies it in for the model, and `turnText` names it. Site approval operations let the
   agent offer, as a card, to put a conversation file or a note on a request or area (the product
   toolset's `note_add` / `attachment_add` cannot target a request or a conversation-only file).
   With nothing in `viewing`, a file stays on the conversation until the person accepts such a
   card.
4. **Files the agent makes.** A new conversation-only tool, `site_make_file`
   (`assist/site-files.ts`, beside `site-images.ts`): `{ name, format: 'markdown' | 'csv',
   content, revises?: fileKey }`. It checks the content (size cap, UTF-8, CSV that parses),
   uploads through `Attachments` linked to the version's own owner (found back to its
   conversation through a checked lookup), and emits a `site.file` purpose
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
   `RepositoryFunctionalAreas`). `SiteRequest` gains
   `functionalAreas: { projectId, repositoryId, id }[]` (an area id is unique only within its
   repository's code map), empty until Rogo determines them. Which Core owner gives a work item's functional areas (the
   change request's declared, else designed, areas) is named in the detailed design; it must be
   one owner, and Delivery's grouping rule (today in the web's `deliverySections`) reads the
   same one instead of its own copy.
7. **Layout preference.** `SiteSettings` gains `conversation`: placement (`panels`, `bar`,
   `full`) and the two panels' open and width. List density (`comfortable`, `condensed`) is a
   new field of the work-list settings, its one owner. The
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
| Check, echo, hold, deliver, re-open | base `ConversationService` | reused; the echo gains optional `contextLabels` | every message and answer |
| What a message may carry as context, and how the model is told | assist purpose (`contextSchema`, `accept`, `turnText`) | reused extension point | site messages |
| File checks, storage, links, sweep | `Attachments` | reused | upload route, `site_make_file`, site attach operation |
| Checking, linking and framing a message's files | assist purpose (site): `accept` + `turnText` | new, after target chat's pattern | site messages |
| Attaching a conversation file or a note to a request or area | site approval operations, through `SiteWrites` and the subject services | new | the model |
| Making and versioning an agent file | `site_make_file` | new, beside `site_show_image` | the model |
| The Files list | read from the transcript (`site.file` events) | new read, no new store | Files route |
| Who may download a conversation file | `SiteConversations.file` | reused (`image` generalised) | download route |
| What leaves Core per event | `site-filter.ts` | reused, two new fields | events route, feed |
| A project's functional areas | `RepositoryFunctionalAreas` via `OrgDirectory` | reused, composed | site read |
| A work item's functional areas | `ProductProgress` over the in-flight snapshot and `PipelineView.changedAreas`; ordering in api-schemas | reused | site requests, Delivery |
| Layout preference | `SiteSettings` | reused, one more key | Product settings port |
| List density | work-list settings | reused, one more field | Product settings port |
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
- **Removing `open` by subject** breaks the site's current entry points; Core keeps the route,
  with 2.5's cutover rules, until Product's release with the new shell has shipped, then removes
  it (release follow-up, Notes).
- **One owner for months collects files**: an owner holds at most 20 files
  (`ATTACHMENT_MAX_PER_OWNER`), so files are linked per message and per agent-file version, never
  to the conversation itself.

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
  request to its change requests) answers per request, with each member's project (mapped from
  its repository through `OrgDirectory`). Finished change requests' areas come from the existing
  `PipelineView.changedAreas` (code map applied, as dispatch's `InFlightService` uses it); no new
  port. `area-index.ts` keeps its file counts; only the ordering is shared.
- **A long-running conversation on re-open.** The host already chooses between resuming and
  starting fresh (`HostedSessions.open`, `resumeFor`): it sends `resumePrompt` when it resumes,
  `params.initialPrompt` otherwise. For site conversations `AskService.reopen` passes
  `initialPrompt` = primer + message and `resumePrompt` = message. The primer is built by a pure
  function from the transcript: the last 30 messages of the person and the agent (without the
  message that triggered the re-open), the Files list, and the cards still open.
  `SessionHost.open` reports whether it resumed; after a successful fresh start the assist
  purpose emits a `site.summarised { upToSeq }` purpose event; the site shows it as the
  summarised-history marker. Non-site Ask conversations re-open as today.
- **Labels of what was viewed** travel on the echoed message. The base does not keep `Accepted`
  on the echo, so 3.2 adds one base-owned optional field, `contextLabels`, to
  `ownerTextEventSchema` and to the echo in `ConversationService.deliver`; no purpose writes the
  echo. `site-filter.ts` shows them as `viewing` on the `message` event.
- **Agent file versions** are read from the transcript: the first version's file id is the
  `fileKey`, a revision counts the earlier `site.file` events with that key. Allocation and
  publication run one at a time per conversation, so parallel revisions cannot share a version.
  Each version is linked to its own owner. No table.
- **Markdown is shown as text, never as HTML** (Product's rule: model output is never executed
  as HTML): paragraphs, headings and lists from a small renderer that emits only text nodes; CSV
  as a table. No new dependency.
- **Every new site route** updates its declaration, role fixtures and both route inventories
  (`apps/api/test/integration/site-forbidden-walk.int.spec.ts`,
  `site-recorded-client.int.spec.ts`) in the step that adds it.

### Baseline before the first change (0.4)

Before any change: `pnpm check:quick` green in rogo-core and in rogo-product, and
`pnpm --filter @rogo/site-api compat` green against the recorded stamp. These specs stay green
**unchanged** after every phase, inside its `check:quick`:

- Core: `apps/api/test/integration/site-conversations.int.spec.ts` (except the assertions 2.5
  names as deliberate lifecycle changes), `apps/api/test/unit/agent-execution/site-filter.spec.ts`,
  `apps/api/test/port-contracts/RequestProgress.contract.ts`,
  `apps/api/test/port-contracts/FinishedActivities.contract.ts`,
  `apps/web/src/dispatch/lib/deliverySections.spec.ts`.
- Product: `test/contracts/*`, `test/api-*.spec.ts`, and the DOM specs for the request page,
  notes, files, questions and area edits.

### Phase 1 — Core: functional areas for the site

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 1.1 `packages/api-schemas/src/dispatch/in-flight/areas.ts`: `functionalAreasOf`,
  `firstFunctionalArea`; spec beside it.
- 1.2 `apps/web/src/dispatch/lib/deliverySections.ts` `areaOf` calls `firstFunctionalArea`;
  `deliverySections.spec.ts` stays green unchanged.
- 1.3 Finished change requests' areas come from the existing
  `change-requests/core/ports/PipelineView.port.ts` `changedAreas(changeRequestIds)` (facts by
  id, today's code map applied, as `dispatch/core/in-flight/InFlightService.ts` uses it). No new
  port; `FinishedActivities` is unchanged. `area-index.ts` keeps its file counts; only the
  ordering in `functionalAreasOf` is shared.
- 1.4 `dispatch/core/ports/RequestProgress.port.ts` gains `functionalAreasOf(customerId,
  requests)` → `Map<requestId, { projectId, repositoryId, id }[]>`, each member's project mapped
  from its repository through `OrgDirectory`; `ProductProgress` answers from the in-flight
  snapshot for live change requests and `PipelineView.changedAreas` for finished ones, through
  `functionalAreasOf`. Updates `apps/api/test/port-contracts/RequestProgress.contract.ts` and
  `dispatch/core/ports/__fakes__/FakeRequestProgress.ts`; spec beside `ProductProgress.ts`:
  duplicate area ids across two repositories of one project, mixed determined and undetermined,
  a repository with no code map.
- 1.5 `packages/site-api/src/requests.ts`: `SiteRequest.functionalAreas`
  (`{ projectId, repositoryId, id }[]`, empty until determined); `product/core/site/site-requests.ts`
  fills it from 1.4.
- 1.6 `product/core/site/site-functional-areas.ts`: the place's projects (`siteProjectsAt`) →
  their repositories (`OrgDirectory`) → `RepositoryFunctionalAreas`, as
  `{ projectId, name, functionalAreas: { repositoryId, id, label }[] }[]`; route `functionalAreas`
  (`GET /products/:productId/functional-areas`) declared with `declareSite` at the place under
  `work.view`, beside the requests routes, and added to both route inventories.

> ✅ `apps/api/test/_helpers/site-forbidden.ts` — the site's forbidden-field walk refuses every
> `repositor*` and `functionalArea*` field name in any `/site/v1` answer, so the wire cannot carry
> `{ projectId, repositoryId, id }` or a `functionalAreas` field. Kept the fence: on the wire a
> functional area is a **component**, `{ projectId, key }`, `key` an opaque digest of repository
> and area id (`componentKey`, `product/core/site/site-functional-areas.ts`). `SiteRequest.components`
> (optional: the compat rule refuses a new required reply field); route `components`
> (`GET …/components`) → `{ projects: [{ projectId, name, components: [{ key, label }] }] }`,
> sorted by label. Inside Core the port keeps `{ projectId, repositoryId, id }`. Taken as the
> default — overrule any.
> ✅ 1.4 — `ProductProgress` gains deps `changedAreas` (PipelineView) and `repositories` (OrgDirectory
> `repositoriesOfCustomer`); its spec is the existing `apps/api/test/unit/dispatch/product-progress.spec.ts`.
> ✅ Route inventories: the forbidden walk lists `components`; `site-two-customers` walks every
> placed route by itself; `site-recorded-client` is the 2026-12-15 client and cannot name new routes.

**Verification:** the touched specs; `pnpm check:quick` in rogo-core green.

### Phase 2 — Core: one conversation per person per product place

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 2.1 `agent-execution/core/assist/site-conversations.ts`: `current(asker, place)` finds the
  person's open conversation with start kind `product` and `siteProductId`, or opens it through
  `AskService.open` under `locked`. On every `current` call (not only on create), under the same
  lock, it closes the person's other open conversations on that place through
  `Conversations.close`; idempotent, so a partial failure is finished by the next call. Specs in
  `apps/api/test/integration/site-conversations.int.spec.ts`: an existing product conversation
  beside area conversations, concurrent opens, an interrupted cleanup.
- 2.2 `SiteConversation.current: boolean` (`packages/site-api/src/conversations.ts`); route
  `conversation` (`GET /products/:productId/conversation`) in
  `agent-execution/features/assist/site.routes.ts`, same permission as `openConversation`, added
  to both route inventories. `openConversation` stays until Product's release with the new
  shell (2.5, Notes).
- 2.3 A closed (history) conversation refuses `message`, `answer`, `decide` and `undo` with
  `NOT_FOUND`; `events` and `list` keep serving it as history. A per-subject conversation that is
  still open keeps working until 2.5's cutover. Spec.
- 2.4 `agent-execution/core/assist/site-primer.ts`: `primerOf(events, files, openCards)` (pure,
  without the triggering message). For site conversations only, `AskService.reopen` passes
  `initialPrompt` = primer + message and `resumePrompt` = message; the host chooses.
  `SessionHost.open` reports whether it resumed; after a successful fresh start the assist
  purpose emits `site.summarised`, registered in its `events` (`assist/purpose.ts`);
  `site-filter.ts` passes it as `summarised { upToSeq }`. This touches
  `agent-execution/infrastructure/agents/sessions/` (Notes). Specs: the pure function; resumed,
  fresh and tuple-mismatch re-opens on fakes; a non-site Ask re-opens unchanged.
- 2.5 Cutover: once a person has a current conversation on a place, legacy `openConversation`
  returns it and legacy `closeConversation` refuses it. Specs: an old client and a new one on the
  same person and place.

> ✅ 2.1 — `current` skips the open-conversations cap (the one conversation is always allowed); a
> failed close of an earlier conversation is logged (`site_conversations.close_earlier_failed`)
> and finished by the next call. 2.2 — `GET …/conversation` is `work.edit`, as `openConversation`:
> a viewer is refused. `SiteConversation.current` is optional (compat refuses a new required reply
> field). 2.5 — closing the current conversation is `NOT_ALLOWED` (403); existing lifecycle
> specs in `site-conversations.int.spec.ts`, the forbidden walk and the recorded client's limit
> case moved to subject conversations (deliberate). 2.4 — `SessionHost.open` returns
> `{ sessionId, resumed }`; the primer is an `AskService` dep (`sitePrimer`, `site-primer.ts`);
> the Files list joins the primer in 4.4.
> ✅ `packages/site-api/compat/compare.mjs` refuses any new reply variant (as it refuses a grown
> enum), so no new `type` joins the conversation event union: the marker is an `answer` with an
> optional `summarised { upToSeq }` (as `comparison` rides on `answer`); an old client shows its
> text. 4.3's agent file follows the same rule (an `answer` with an optional `file`).

**Verification:** the touched specs; `pnpm check:quick` green.

### Phase 3 — Core: what the person is looking at goes with each message

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 3.1 `siteMessageBodySchema.viewing`: `{ kind: 'area' | 'request', id }[]`, at most 3; the
  `message` event gains `viewing?: string[]` (labels) in `site-filter.ts`.
- 3.2 `SiteConversations.message`, which has the place and the person, resolves each entry with
  `SiteAskReads.startOf(place, personId, …)` plus its name and path (unknown or unreadable →
  `NOT_FOUND` before `deliver`, nothing echoed) and passes the resolved list as `context`. The
  assist purpose (`assist/purpose.ts`): `contextSchema` accepts absent context (other Ask starts
  send none); `turnText` puts a `<viewing>` block with names and paths before the text, for site
  conversations only. The base echoes the labels as `contextLabels`, a new optional field of
  `ownerTextEventSchema` (`packages/api-schemas/src/agent-execution/session-event.ts`), and keeps
  the context through the flush of a held message. The ledger digest in `SiteConversations.message`
  covers text + normalized viewing + file ids; an old text-only receipt stays valid. Specs: a
  refused entry echoes nothing (Constraint 2); the framing reaches the model and is not shown;
  the labels are on the event; a held turn after navigation keeps its viewing; a non-site Ask's
  turn text is unchanged; identical and conflicting retries.

**Verification:** the touched specs; `pnpm check:quick` green.

### Phase 4 — Core: files in and out

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 4.1 Route `uploadConversationFile` (`POST …/conversation/files`, raw bytes, `name`,
  `contentType`) uploads through `Attachments` (unlinked until sent, so swept after 24 h if
  never sent); `siteMessageBodySchema.fileIds` (at most 10). The assist purpose's `accept` (site
  only) accepts only files this person uploaded, unlinked or already in this conversation, or
  files `visibleSessionFile` allows under the place; it links them to a per-message owner (not
  the conversation, which would hit `ATTACHMENT_MAX_PER_OWNER = 20`), copies them into the
  conversation folder as `TargetChatService.attach` does, and `turnText` names them.
  `SiteConversations.events` adds the files' metadata to the `message` event
  (`files: SiteFile[]`) in one `Attachments` read per page. Route added to both inventories.
  Specs: a peer's file in the same customer, a file of an unreadable request, a failed echo,
  21+ files over the conversation's life.
- 4.2 Site approval operations attach a conversation file to a request or area, and add a note to
  a request (the product toolset's `note_add` / `attachment_add` take only product, project,
  feature, idea and area subjects, and a conversation-only file has no place for the tool guard).
  They recheck the private source and the destination when they run, delegate to
  `product/core/site/site-writes.ts` for requests and to the subject services for areas, are on
  the site tool list with their undo, and the card shows the file and the destination. Specs:
  grouped requests, areas, refusal, replay, undo.
- 4.3 `assist/site-files.ts`: `site_make_file` `{ name, format: 'markdown' | 'csv', content,
  revises? }` — UTF-8, at most 1 MB, CSV checked by a pure RFC 4180 function (quoting, the same
  number of columns per row); upload and link to the version's own owner; emit
  `site.file { fileId, fileKey, name, format, version, bytes }`, registered in the assist
  purpose's `events`. Version allocation and publication run one at a time per conversation; the
  `fileKey` must belong to this conversation; a retry is deduplicated. Registered where
  `siteImageTool` is. `site-filter.ts` and the site-api event union gain `file`. Specs: a
  revision gets the next version under the same key; parallel revisions; a failed emit; a bad
  CSV is refused.
- 4.4 `filesOf(events)` (pure, `site-files.ts`): the latest version per `fileKey` with older
  versions; route `conversationFiles` (`GET …/conversation/files`), added to both inventories.
- 4.5 `SiteConversations.image` becomes `file`: any file linked to the person's own
  conversation, its messages or its agent files; the conversation router's `file` route
  (`agent-execution/features/assist/site.routes.ts`) serves Markdown and CSV as
  `attachment; filename*=…` with `nosniff` (today it refuses non-images) and keeps falling
  through to the request router on the same path. Specs: another person's file is `NOT_FOUND`;
  a file of a request the person cannot read is `NOT_FOUND`.

**Verification:** the touched specs; `pnpm check:quick` green.

### Phase 5 — Core: layout preference, site-api package and documents

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 5.1 `packages/site-api/src/settings.ts`: `siteConversationSettingsSchema`
  `{ placement: 'panels' | 'bar' | 'full', panels: { nav, dock: { open, width } } }`; routes
  `conversationSettings` / `saveConversationSettings`, added to both inventories;
  `platform/core/site-settings/SiteSettings.ts` stores it under the key `conversation`, in the
  customer scope (as `lastPlace`), so it follows the person across places and devices.
  `workListSettingsSchema` gains `density: 'comfortable' | 'condensed'` (optional, default
  comfortable); `groupBy` stays required.
- 5.2 `packages/site-api/src/client.ts` and `routes.ts` carry every new route;
  `pnpm --filter @rogo/site-api compat` passes against the recorded stamp first, only then
  `compat:record` (`packages/site-api/compat/recorded.json`).
- 5.3 `_rogo/architecture/product.md` ("The site API": one conversation per person and place,
  viewing, files, functional areas, conversation settings), `_rogo/architecture/conversations.md`
  (the site Ask is one per person and place; the primer; `contextLabels` on the echo) and
  `_rogo/architecture/attachments.md` (per-message and per-version owners).

**Verification:** `pnpm check:quick` green in rogo-core.

### Phase 6 — Product: the copied API, ports, adapters and contracts

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 6.1 `ROGO_CORE_CHECKOUT=../rogo-core pnpm core-api:copy`; `pnpm core-api:check`.
- 6.2 `src/domains/assistant/core/ports/assistant.ts`, additive: `current()`, `history()`,
  `send(id, text, viewing, fileIds)`, `upload(file)`, `files(id)`, `file(id, fileId)` beside
  `open`, `list`, `close` and `image`, which go in the Phase 8 step that removes their last caller
  (`src/app/assistant-actions.ts`, `domains/assistant/core/services/conversation.ts`, `panel.tsx`,
  the download route); `Turn` gains `files`, `viewing`, the agent `file`, the `summarised`
  marker and its timestamp. The sample's receipts key on text + viewing + file ids. `infrastructure/api/assistant.ts`, `infrastructure/sample.ts` (one
  conversation per person and place; a scripted CSV for an "export" cue), `test/contracts/assistant.ts`,
  `test/core/fake-conversations.ts`.
- 6.3 `src/domains/work-items/core/ports/work.ts`: `Row.projectIds`, `Row.functionalAreas`
  (`{ projectId, repositoryId, id }`), and `projectAreas()`; `infrastructure/api/work.ts`, the sample seed (`infrastructure/requests.ts`),
  `test/contracts/work.ts`, `test/core/fake-requests.ts`.
- 6.4 `core/ports/settings.ts`: `ConversationSettings` read and save beside `ListSettings`;
  `validateSettings`; `infrastructure/cookie-settings.ts` and `infrastructure/api/settings.ts`;
  `test/contracts/settings.ts`. `ListSettings` gains `density` beside `grouping`; `view` keeps
  its meaning (status as label or line). `grouping` goes in 7.3 with its last callers
  (`work-table.tsx`, `work-list.tsx`); a stored value is then ignored on read and the Core
  adapter writes `groupBy: 'none'`.
- 6.5 `tools/boundaries.mjs` and `test/boundaries.spec.mjs` for any new folder.

**Verification:** `pnpm test test/contracts.spec.ts` and the `api-*.spec.ts` files; `pnpm check:quick`.

### Phase 7 — Product: the shell (layout C)

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

Built from the lab (`_repos/rogo-conversation-lab/src/ui/Areas.tsx`, `Layouts.tsx`,
`src/styles.css`) with the frontend-design skill; tokens in `src/app/site.css`.

- 7.1 `src/platform/shell/shell.tsx`: the Manage areas link and the product `Talk` buttons go.
  The placement switch is built with the placements in 8.1.
- 7.2 `src/domains/areas/features/navigator.tsx`: areas only, "All work" first, Find an area, add,
  rename, move and archive in place (from `area-manager.tsx` and `area-editor.tsx`);
  `area-picker.tsx`: the collapsed rail's pop-up and ⌘J. The picked area is the URL's `?area=`.
  Composed in `src/app/[place]/layout.tsx`.
- 7.3 `src/domains/work-items/features/list/work-list.tsx` and `work-table.tsx`: one flat list
  (no group headings), status pills, the text filter (titles, area paths, projects, functional
  areas), `project-filter.tsx` (projects with their functional areas nested, multi-select,
  partly ticked, "Not determined yet", "No project", Clear, Done) replacing `area-filter.tsx`,
  Rows / Condensed (the new `density` setting). `groups.ts` and `ListSettings.grouping` go with
  their callers.
- 7.4 `src/app/[place]/work/[id]/page.tsx` renders the list with the request below it, split and
  resizable; `request-page.tsx` gets an attached form that hides only the fields the highlighted
  row shows in the current mode (title, area path, status, updated), and shows them when no row
  is highlighted (a direct link, a request filtered out or on a later page); list on white,
  request on the warm tint. Every panel collapses, expands and resizes by keyboard.
- 7.5 `src/app/[place]/areas/` goes; its links point at the navigator.
- 7.6 Waiting on you moves from `src/domains/work-items/features/list/notice.tsx` into the shared
  header, with its data read through the work port in `src/app/[place]/layout.tsx`. Spec: its
  links from a page outside Work, at a narrow width.

**Verification:** DOM specs for the navigator, picker, list filters, the attached request and the
header notice;
Playwright on `pnpm dev` at phone and desktop widths; `pnpm check:quick`.

### Phase 8 — Product: the conversation

> **Run rules:** use agents smart — do not overdo it. Gates: while working the touched specs;
> at the end of this phase the quick gate (`pnpm check:quick`); the full gate (`pnpm check`) only
> once, at the end of the plan.

- 8.1 `src/domains/assistant/features/panel.tsx`: one conversation, always present, docked on
  the right and collapsible to a rail; Bar and Full; the placement switch (Panels, Bar, Full,
  Window); the thread select and End conversation go, and with them the port's `open`, `list`
  and `close` and their server actions; earlier conversations shown as read-only history with
  their subjects; the summarised marker.
- 8.2 `src/app/[place]/conversation/page.tsx`: the chrome-less window, under its own layout that
  resolves the place with `resolvePlace` but mounts no `Shell`, `Live` or `Chat`;
  `src/domains/assistant/features/window.ts`: opened straight from the click, named per place,
  its size and position remembered. `BroadcastChannel` carries hints (opened, closed, focus) and
  a handshake with the page's viewing ids (sent on change, cleared on disconnect, Leave out
  honoured); Core re-checks them on send. Conversation state comes from Core's events in both
  windows; the page's rail offers Go to window and Put back. Specs: two tabs, navigation, a
  blocked popup, put-back.
- 8.3 The viewing line from what is open, with Leave out; `send` passes it.
- 8.4 Upload by drop, paste and pick on the composer (`validateFile`), files shown on the message.
- 8.5 File cards with a viewer (`file-viewer.tsx`: Markdown as text, CSV as a table) and Download;
  Files in the conversation header; download route `src/app/[place]/conversations/[id]/[image]`
  generalised to every file of the conversation; the port's `image` goes with it.
- 8.6 `AreaTalk`, the request page's Talk and the areas page's Discuss go; `work/new` keeps the
  manual form, and New request in the header puts `/new` in the composer.
- 8.7 Product's `AGENTS.md` (routes, no Manage areas page, the conversation window) and its
  `_rogo` architecture documents where they name the panel or the areas page.
- 8.8 Commands and in-chat cards (decided): `/find`, `/status`, `/area`, `/edit` beside `/new`;
  Edit on a proposal card (an edited draft needs a fresh approval); the "Since yesterday" brief;
  work-list cards when asked; day dividers and message timestamps. Sample and Core adapters both.
- 8.9 History paging: a bounded recent window on mount, earlier pages on demand, open questions,
  cards and file versions kept across page boundaries; history threads past Core's 50.

**Verification:** `test/conversation.dom.spec.tsx` and `test/conversation-entry.dom.spec.tsx`
updated, plus specs for files, the window's handshake, commands, cards and paging; Playwright at phone and desktop widths;
`pnpm check:quick`.

### Final verification

1. rogo-core: `pnpm check` (e2e:smoke included).
2. rogo-product: `pnpm check`.
3. Against the local Core site (Product's AGENTS.md, "Use a local Core site"), started with
   `SITE_LOCAL_REAL_MODEL=1` (needs a Claude Code login; the default script only greets and
   creates a request): open the site, ask with a request open, drop a file, let the agent make a
   CSV, revise it, download both versions and check their content and version, pop the
   conversation out and back, filter by project and functional area.

### Notes

- `openConversation` and `closeConversation` (by subject) follow 2.5's cutover rules until
  Product's release with the new shell, then are removed from Core — a release follow-up, not a
  phase.
- Nothing is under `infrastructure/temporal/`: no workflow replay concerns. 2.4 touches
  `agent-execution/infrastructure/agents/sessions/` (the host reports a resume), so the
  `pnpm cr:test` release gate applies at release — a release step, not a phase.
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
- 2026-12-17 — Reviews (Claude, Codex) consolidated and applied: baseline 0.4; files checked,
  linked per message and version, framed by the assist purpose; site attach and note operations;
  cutover 2.5; reopen through the host's prompts; viewing resolved by `SiteConversations` and
  echoed by the base; `PipelineView.changedAreas`; repository-scoped area keys; additive Phase 6;
  7.6, 8.8, 8.9 added.
- 2026-12-17 — Phases 0–8 built. Final verification: Core `pnpm check` passed; the local Core site
  walk-through passed after three fixes (fixture functional areas and agent CSV, file shown once,
  request column in the split). Phase 9 (signed-in person, sign out) added at the operator's request
  and built. The real-model step waits on a Claude Code login for the local Core site.
- 2026-12-17 — Operator: the controls lost the lab's icons and the agent greeted like a chatbot; icons restored site-wide (9.3) and the agent now opens silent (9.4).
- 2026-12-17 — 9.5 built: a turn the agent could not take is said in the conversation. Both full gates green; F.3 closed on the real-model run. Plan complete.
