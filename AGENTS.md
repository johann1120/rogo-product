# Rogo Product

Copyright © Shyfox AI LLC. Use that owner in every copyright notice.

## Customer sites

Use the conversation for creating and changing requests. Keep basic fields, notes
and files available for small adjustments. Render UI comparisons with the shared
screen comparison component and before/after mockups with `MockupView`. Model
HTML is shown only inside the sandboxed mockup frame (`MockupView`).
Select one customer with `ROGO_CUSTOMER` at build time. Resolve settings against
the authorized place. See [_docs/deploy.md](_docs/deploy.md) for the hosted
entry point, identity checks, certificates and certificate replacement.

## Work here

This checkout is `shyfox/rogo/_repos/rogo-product`, part of the Rogo product.
This standalone Next.js application opens Work at `/[place]/work`. The root
and legacy Work links use the last available place. Every page carries the areas navigator on the left
(areas are managed there; there is no areas page) and the one conversation, docked on the right, as
a bar, full screen or in its own window at `/[place]/conversation`. New request puts `/new` in the
conversation when the person may talk to the agent. The shared fields at `/[place]/work/new` support
manual entry. `/[place]/work/[id]` opens a request below the list. The same place scopes `events`,
`work/[id]/files/[file]` and `conversations/[id]/[file]`. The default site runs on sample data.
Do not add a dependency on another checkout, a database or a live service to run it.
Read [_docs/architecture/structure.md](_docs/architecture/structure.md),
[_docs/architecture/principles.md](_docs/architecture/principles.md) and their rules
[arch.structure](_rogo/architecture/structure.md) and [arch.solid](_rogo/standards/solid.md)
before designing, planning or reviewing changes. Name the owner of each policy in the
design's **Service boundaries** section. Read the corresponding crosscutting rules
for data, errors and logging, or security work.

Keep planning records in `_plans/` with a progress index. Update verified steps after
each phase. In a governed change use the structured plan and submission tools instead.
Keep folder policies and architecture documents current. Rogo owns decisions and
generated change-request records. Leave code free of explanatory comments.

## Rogo Core checkout

Rogo Core, which serves the site API this site calls, is the sibling checkout
`../rogo-core`. Before reading, planning or changing anything there, read its
[AGENTS.md](../rogo-core/AGENTS.md); its rules govern its files, this file governs
Product's. Change the site API in Core's `packages/site-api/src`, never in
`src/shared/core-api`. Each checkout runs its own gate.

## Service boundaries

Use `resolvePlace` in `src/app/resolve.ts` on the server for every route and action.
It selects `sample-place.ts` or `core-place.ts` and returns the same `ResolvedPlace`
ports and role switches for the authorized place. Keep sample process state in
`src/app/sample-state.ts`. Core authorizes each customer operation. Pass the
resolved scope and the operation identifier each command accepts. Core owns
replay per command. The sample keeps its own receipts.

Keep the Core connection in `src/platform/connection`. The server binds the
caller’s assertion to the current request and passes that client to the adapters.
`src/shared/core-api` is an unedited copy of `rogo-core/packages/site-api/src`.
Change the source in Core and refresh it here with
`ROGO_CORE_CHECKOUT=../rogo-core pnpm core-api:copy`. Run `pnpm core-api:check`
to check the copy against its stamp. Setting `ROGO_CORE_CHECKOUT` also reports
drift from that checkout. Only platform code and domain `infrastructure/api`
adapters consume the copy in the application. The development and production
builds use Webpack so Next resolves the copy's relative `.js` imports to the
corresponding TypeScript sources without modifying the copy.

The work-items domain owns Work, WorkWrites, Files and Settings. Its services
select, count, group and order rows. Progress provides ordered workflows and
Story. Intake owns the versioned questions that drive the wait and notice.
Areas and AreaWrites own tree order, ancestry and versioned edits.
Assistant exposes decisions on proposals in private conversations. PlaceEvents
delivers change signals and opaque cursors to one browser feed in
`src/platform/events`. Re-read through the ports on a change.
Any authorized request reader can download that request's attachments.
Check conversation images against the caller's thread. Disable media caching.
Present product language and the customer's attachment names. Keep delivery
internals and internal file names out of the page data.

Only the sample settings adapter accesses browser storage, through an HTTP-only
cookie. Core stores the choices for a connected site. Both adapters validate
list settings for the person and place resolved on the server.
Treat a new adapter as a second implementation of its port and run the same
contract from `test/contracts` against it.

Use the frontend-design skill for UI changes. Check the rendered page at phone and
desktop widths. Lead with the current task, use the reader's terms and leave secondary
details out of the way.

## Local development

`PRODUCT_DATA` defaults to `sample`. Set `PRODUCT_SAMPLE_PERSON` to
`requester` (default), `viewer`, `owner`,
`mixed` (Requester in Visuals and Viewer in Catalog). A server restart clears the sample including the remembered place.
Work-list settings persist separately in the browser.

Use Node 24.22.1 or newer and the pnpm version pinned in package.json.
Run `pnpm install --frozen-lockfile` and `pnpm dev`. The local page opens at
http://127.0.0.1:19600. Both dev and start bind to loopback. The Next CLI needs
PORT in its process environment before it reads application env files. For a different
port use `PORT=19620 pnpm dev`, or export the values of the chosen template before startup.

| Template | Provisional host port |
| --- | --- |
| .env.example | 19600 |
| .env.develop.example | 19620 |
| .env.prod.example | 19640 |

The product folder already has `_local/`, `_develop/` and `_prod/` beside `_repos/`.
Keep runtime state and live credentials out of source. No deployment recipe or
public listener is configured.

### Use a local Core site

Start `apps/api/scripts/site-local.ts` in rogo-core with its isolated local
fixture. In Product's shell, export `PRODUCT_DATA=core` and the four settings
from Core's `site_local.ready` entry.

| Setting | Value |
| --- | --- |
| `CORE_API_URL` | HTTPS origin of the site listener, without an API path |
| `CORE_CLIENT_CERT_FILE` | Path to the client certificate |
| `CORE_CLIENT_KEY_FILE` | Path to its private key |
| `CORE_CA_FILE` | Path to the certificate authority that signed the server certificate |

For a local browser session without an incoming assertion, set `CORE_LOCAL_TOKEN_FILE` to the path of
`requester.jwt`, `owner.jwt` or `viewer.jwt` beside `client.crt` and run
`pnpm dev`. The server uses that file only when the incoming request has
no `Cf-Access-Jwt-Assertion`. Core mode denies access without either. Unset the
file setting before a production build or start. Production rejects it
even in sample mode.

## Verification

Run a touched spec with `pnpm test test/list.dom.spec.tsx`. Vitest runs
`*.dom.spec.tsx` in jsdom with Testing Library and the other specs in Node.
Use Playwright against `pnpm dev` to check real layout and keyboard behavior
at phone and desktop widths. Between phases run
`pnpm check:quick` for the Core copy check, type generation, TypeScript, ESLint,
Vitest and dependency-cruiser. Every boundary in `tools/boundaries.mjs` needs
allowed and denied imports in `test/boundaries.spec.mjs`. At handoff run
`pnpm check`, which builds the default site, two isolation fixtures and NCR and checks bundles for leaks. Use `pnpm start` for a local preview of that build.

The default suite runs the shared contracts against the sample and the Core
adapters with `test/core/fake-core.ts`. For a separate live check, export the
local Core settings above and run `pnpm test:core-live`. Its dedicated
`vitest.core-live.config.ts` runs `test/core-live.ts` on loopback. Each case
resets the local fixture through `control.sock` and uses the appropriate role
file beside `client.crt`. Run these tests separately from browser sessions
that use the same fixture.

For governance changes, use a Rogo tooling checkout to run
`pnpm code-map:lint <absolute-product-path>` and
`pnpm documents:lint <absolute-product-path>`. Report actual checks and counts.
