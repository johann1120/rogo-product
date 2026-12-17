# Product environments

Use one Rogo product folder with the checkouts in `_repos/rogo-product` and `_repos/rogo-core`.
Keep each instance's configuration in its own `_<env>/.env` with mode 600.
The local preview at 127.0.0.1:19600 uses sample data unless configured for Core.
A local Core fixture issues disposable test assertions, a private CA and a client pair.
Keep its directory private. Never put the CA key, fixture control socket or tokens in an image.

The hosted image requires Core, one exact hostname and one Core site name. The assertion
comes from Access on each request. Core verifies the service certificate and assertion.
Product checks the resulting site name, HTTPS origin and available roles before serving
data or assets. The client adds a per-session write proof on same-origin writes.
A renewed session needs a fresh page. Local token files are forbidden in production.

## Dev verification

Use two instances of Core's site-local fixture against isolated rogo_site_local_* data.
Give each a distinct SITE_LOCAL_HOST ending in .invalid and a separate SITE_LOCAL_PORT.
Build Product with Docker and run two copies on loopback ports 19618 and 19619.
Supply only client.crt, client.key and ca.crt as read-only files, readable by the runtime UID.
For the isolated Docker test use https://host.docker.internal with the fixture port.
Forward Host, X-Forwarded-Proto=https and the matching test assertion without logging it.

On mac01 the two hosts returned 200 and private, no-store. Authenticated asset HEAD,
range and conditional reads returned 200, 206 and 304. The same reads without a token
returned empty 403. Unknown host, forwarded host mismatch, HTTP, invalid, missing,
expired, foreign-audience and missing-email assertions, swapped customer assertions,
unknown or swapped certificates, disabled grants, reassigned email and Core downtime
also returned empty 403. Rotate the fixture certificate through rotate-client, then
restart Product with rotated.crt and rotated.key. The old pair failed and the new one
worked. Chromium opened a new conversation through three authenticated POSTs. Wrong
origin, missing proof and another session's proof failed. An unknown path returned
an empty 404 after authentication. These checks use disposable local identities.
