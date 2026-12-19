# Crosscutting concerns

## Data

Core owns durable customer facts and release evidence. The standalone sample uses
one server process. Restarting it clears writes, conversations, files and the
remembered place. The product owns the area tree. One request groups all its delivery parts. List settings belong to the person
and place. Core stores them for a connected site. The sample uses an HTTP-only,
SameSite=Lax cookie. Unknown and archived area ids drop out.

Core handles replay per command. Request creation, notes, area changes and
intake answers carry `opId`. A file upload uses its name and contents.
A conversation message carries `clientId`, and its priority when it steers a
running turn (`now`) or waits for it (`next`); Core refuses the same id at
another priority. Queued messages live in the page only, each with its own id
and the payload it was first sent with. Conversation answers identify
the question batch and its answers. Opening or closing a conversation and
deciding a proposal carry no operation id. The sample keeps receipts scoped
to the person, place, command, target and payload.

An area edit carries its version. Adding a child carries its parent's version.
Intake sends the whole versioned batch, with a choice or text for each answer.

The Work list starts with current work and the last 90 days of completed work.
The clock for the original fixtures is 15 December 2026. Older pages and direct
links use the same status source. Scope counts use the creator flag and chosen
areas before text filtering. An item can appear in several sections and count once.

The browser consumes one feed per place. JSON polling and server-sent
events use the same opaque cursor. Request changes carry a request id.
Conversation signals include the thread id and sequence. An area change
refreshes the tree without an id. The page reads current data again through
the normal ports. A gap or reconnect forces a fresh read. The sample log
retains 128 entries per product. See [arch.data](../../_rogo/architecture/data.md).

## Errors and logging

`SiteError` has five codes. `pageError` maps them to safe messages and
`attempt` wraps action results. Missing and inaccessible requests look alike.
Unavailable reads show the time of the attempt. A stale status shows its computation
time. A failed settings save leaves the current selection usable. An unreadable
cookie falls back to defaults. A failed match keeps the draft. The latest query
owns the suggestions.

Next development logging of server function arguments is disabled.
The Core connection records the route name, status and correlation id.
It translates a failure into `SiteError` with the cause retained on the server.
For limits, a safe reason and retry time can reach the page. Credentials,
messages and customer text stay out of diagnostics.
See [arch.errors-and-logging](../../_rogo/architecture/errors-and-logging.md).

## Security

Development listens on loopback. The sample selects a person on the server.
With Core, the server authenticates the site over mutual TLS and forwards
the current request's `Cf-Access-Jwt-Assertion`. The TLS transport can be
shared across requests. The person's token belongs to one request. A local
token file supplies a missing assertion in development. Production rejects
that setting. See [AGENTS.md](../../AGENTS.md) for configuration. The header
names the person Core resolved from that assertion. Sign out goes to Cloudflare
Access's logout, offered only when the request came through Access.

A place in the URL selects among that person's grants. The shell uses switches
to show controls. Core checks access on each operation. A Viewer reads work.
Requesters and Product owners can submit and discuss it. Owners also manage
areas. Core scopes private conversations to the product and participant.

Any reader of a request can download its attachments. The server checks
that the file belongs to the requested item before download. A conversation
file (an upload, an agent file, a picture or a mockup) has to belong to the
participant's conversation; Core checks the conversation and file pair. Both responses are private
and uncached.
Browser uploads support PNG, JPEG, PDF and plain text up to 2 MiB. The action
envelope allows 2100 KiB including form overhead. The scripted comparison uses
two server-authored SVGs. Only accepting the proposal attaches its files.
A before/after mockup is an HTML page the agent wrote. The site fetches it as
bytes and shows it in a frame sandboxed with no permissions, behind a content
policy that loads nothing, after removing anything that would leave the page.
The sample allows two open conversations per person and place, 40 messages per
person and 120 per site per UTC day.

Customer content stays in product language. Internal files, tool calls, prompts
and logs stay outside the contracts.
See [arch.security](../../_rogo/architecture/security.md).
