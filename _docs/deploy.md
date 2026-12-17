# Product hosting on mac04

Release only after the operator approves the environment. Use a separate hostname,
Access application, credentials, project name and image tag for each customer.
Copy .env.prod.example into the instance folder as .env with mode 600. Set CUSTOMER
to the build folder beneath clients, for example soltech/customers/ncr, or leave it
empty for defaults. PRODUCT_CUSTOMER must match the Core site name. PRODUCT_HOST is
the exact lowercase hostname without scheme or port. Set SITE_CREDENTIALS to the
absolute directory of the read-only client.crt, client.key and ca.crt. Give the
container user read access and keep unrelated credentials outside that directory.

Set CORE_API_URL to the private HTTPS address of the mac03 Core site identity on
port 4503, matching the certificate SAN. Use a separate tagged PRODUCT_TS_AUTHKEY.
Set CLOUDFLARE_TUNNEL_TOKEN to the token of the instance's own tunnel.
Run _rogo/deploy.sh with the instance file path. It builds the selected customer,
publishes the Product listener on loopback, shares the Product tailnet namespace
and starts the connector. It records the current and previous RELEASE_TAG in
release-tags beside the file. `_rogo/deploy.sh <file> rollback` recreates the
previous tag without building. Recreate after rotating certificate files.

The connector runs in the stack and reaches Product at http://tailnet:3000.
Route only the instance hostname to it, preserving the exact host and HTTPS scheme. Require Access and MFA before forwarding. Disable edge caching,
alternate origins and public tunnels to Core. Grant only tag:rogo-product on mac04
to tag:rogo-core-site on mac03 over TCP 4503. Verify unrelated machines, peers,
other ports and reverse connections are refused. Product's process (uid 1000) leaves only
through the tailnet: the `tailnet` service's entrypoint lets it out on `lo` and `tailscale0` and
answers the connector, and rejects the rest before Tailscale starts.
Check the existing mac04 policy still denies inbound tailnet connections to Product.

## Outstanding release checks

Verify the real Access audience, mandatory MFA, onboarding, revoked sessions,
reassigned identities, logout, expiry, account recovery, signing-key rotation and
connector limits. Test an invite and removal, wrong application, anonymous asset
and page access, and both streams for ten minutes on a disposable test application.
Validate tailnet grants and negative cases with the real device tags. No test account
was available for the mac01 trial. Keep framing disabled until the portal owner
supplies an approved exact parent and tests sign-in and expiry across both origins.
