# Structure

One Next application hosts the default site and its optional client extensions.
For each request, `resolvePlace` in `src/app/resolve.ts` selects the sample or
Core from `PRODUCT_DATA`. Both resolve the current person and return the
`ResolvedPlace` ports defined in `src/app/place.ts` for an authorized place.
A place key is the product ID. Core handles routing across repositories.
Each tab keeps the place in its URL. The shell remembers a choice through
`CurrentPerson`.

| Route | Behavior |
| --- | --- |
| `/`, `/work`, `/work/[id]` | Open the equivalent page at the remembered place, falling back to the first available place |
| `/[place]/work` | Render the flat list of the area picked in `?area=`, its filters and preferences, and page older work |
| `/[place]/work/new` | Create a request or bug and check for similar work while typing |
| `/[place]/work/[id]` | The list with the request below it: work, related summaries, one Story per workflow, questions, notes and files |
| `/[place]/work/[id]/review` | The intake review of a request as a page of its own, read only: stage, status, verdict, what was understood, the change requests to make and the decisions. The request page links to it when a review exists |
| `/[place]/work/[id]/files/[file]` | Download an attachment belonging to a request the person can read |
| `/[place]/conversation` | The conversation in its own window, kept in step with the page that opened it |
| `/[place]/conversations/[id]/[file]` | Read or download (`?download=1`) a file of the caller’s private conversation, current or earlier, through Core’s route for that conversation |
| `/[place]/events?after=<cursor>` | Return a page of events as JSON or hold the same feed open for an event stream |

## Service boundaries

| Functional area | Where to look | What it owns |
| --- | --- | --- |
| app-shell | `src/app/[place]/layout.tsx`, `src/app/layout-state.tsx`, `src/platform/authentication`, `src/platform/connection`, `src/platform/shell` | The server connection to Core, CurrentPerson, the seven switches at each place, other sites, navigation, the shared header (Waiting on you, the placement switch) and the layout (navigator and conversation panels) stored in the person's settings |
| work-items | `src/domains/work-items` | Work returns rows, projects with their functional areas, and details with status. WorkWrites creates work and adds notes and attachments. Files checks request membership before downloading an attachment. Settings remembers list choices; Layout remembers the conversation placement and panels. |
| areas | `src/domains/areas` | Areas returns paths, order and add permissions. AreaWrites sends the version for add, rename, move and archive. The navigator lists and manages them; ⌘J switches area from anywhere. |
| progress | `src/domains/progress` | Progress returns stations and ordered workflows. Each Story uses the facts of one workflow. |
| intake | `src/domains/intake` | Intake owns the open batch. The answer clears the notice and workflow wait for every eligible reader. It also owns the intake review: `Intake.review(id)` and the review view, with the status, verdict, source and change words; the stage steps come from Core. |
| assistant | `src/domains/assistant`, `src/app/conversation.ts`, `src/app/chat.tsx` | Assistant reads the person's one current conversation and its read-only history (pinned conversations first, searched by name or subject), names and pins a conversation, sends messages with what is open and the files added (steering a running turn now or queued for after it), stops a running turn, uploads files, lists every file of a conversation (what the person added, agent files, pictures and mockups, also for an earlier conversation) and downloads them, sends proposal decisions, copies a conversation or one answer as Markdown and searches the open or earlier conversation. The sample scripts turns and commands and supplies work effects. |
| live-updates | `src/platform/events`, `src/app/live.tsx` | PlaceEvents and the browser feed own the cursor, recovery and refresh signals. |
| shared | `src/shared` | Display controls, date formatting, error presentation, sample receipts and the copied site client |
| verification | `tools`, `test`, `vitest.config.ts`, `vitest.core-live.config.ts` | Import checks, contract examples, Node and interaction tests |

Domain features receive data and actions. Each domain defines its ports
and services in `core` and implements the ports in `infrastructure`.

- `src/app/sample-place.ts` connects sample adapters to the process state in
  `src/app/sample-state.ts`. It supplies the list settings cookie and wires the
  sample conversation to work creation and removal.
- `src/app/core-place.ts` supplies the same ports through domain
  `infrastructure/api` adapters, platform authentication and events.
  `src/platform/connection` handles mutual TLS, the caller's assertion and
  translation of Core errors to `SiteError`. Core authorizes each operation.
  The progress adapter supplies the status mapping used by Work.
- `src/shared/core-api` mirrors Core's `packages/site-api/src`. The platform
  and API adapters use its routes, client and schemas. The refresh commands
  are in [AGENTS.md](../../AGENTS.md).
- The browser follows Product's events route with an opaque cursor. The route
  polls the sample log or relays Core's stream through the server. A signal
  prompts a fresh read through the relevant port.

`test/contracts` supplies the examples for both implementations. The normal
suite runs the Core adapters against the schema-checked stand-in in
`test/core`. `test/source.ts` selects either source for route and journey
tests. `test/route-stream.ts` takes the role journeys through the events
route. `vitest.core-live.config.ts` runs the contracts separately against a
local Core listener.

The composition root selects client code. Client folders can use shared UI,
published domain ports and `src/platform/customization/contracts`.
`clients/default` supplies the shared application. The registry merges client,
customer and product settings for the authorized place. The build stages one
customer. Hosted requests pass through `tools/hosted.mjs` and `src/proxy.ts`
before Next serves a page or asset. Browser writes carry a session proof.

New request opens a private conversation. The agent proposes linked work and
edits. Core checks the decision, scope and version. Work shows one status and
the dependency holding up each part. The shared editor covers adjustments,
notes and files. Assistant renders structured before and after views inline.

[arch.structure](../../_rogo/architecture/structure.md) and `tools/boundaries.mjs`
describe dependencies. The [code map](../../_rogo/functional-area-list.yaml)
and folder policies connect routes, domains and tests to functional areas.
