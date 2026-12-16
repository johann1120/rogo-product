---
id: arch.security
title: Security boundaries
description: Product scopes work and conversations to the current person and authorized place. The server authenticates the site to Core, which authorizes each customer operation.
kind: architecture
status: active
concerns: [architecture, security, boundaries]
activities:
  designer: Identify the trust boundary and where access is enforced.
  planner: Carry the design's security boundaries into the affected steps and their verification.
  coder: Keep service access server-side and restrict the local listener.
  reviewer: Check the applicable items against the proposed change and cite any violation.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: summary
base: crosscutting/security
explainedIn: _docs/architecture/crosscutting.md
owner: platform
---

## Summary

Product scopes work and conversations to the current person and authorized place. The server authenticates the site to Core, which authorizes each customer operation.

## Constraints

1. [must] **Local listeners use loopback.** Bind development and preview commands to 127.0.0.1.
2. [must] **Secrets stay on the server.** Keep Core configuration and credentials out of browser bundles and rendered data. Leave credentials out of templates.
3. [must] **Customization cannot authorize access.** An extension can only use operations available to the authorized customer and person.
4. [code] [must] **Preferences cannot select an identity.** Use the current-person port to scope validated list settings to the person and place on the server.
5. [code] [must] **Progress stays in product language.** Keep internal file names and delivery internals out of page data. Customer attachment names belong to the request.
6. [code] [must] **Server adapters enforce access.** Scope each operation to the caller's resolved grants. Core checks the current caller on a connected site.
   - Use mutual TLS and forward only the current request's identity assertion.
   - Reject the local token file setting in production.
7. [code] [must] **Private media stays private.** Check that the caller can read the requested file or image. Serve it with caching disabled.
   - Any reader of the request can download a file attached to that request.
   - Serve a conversation image only to the participant in the thread containing it.
