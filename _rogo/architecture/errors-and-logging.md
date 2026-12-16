---
id: arch.errors-and-logging
title: Errors and logging
description: Failures remain visible to the caller while sensitive details stay out of diagnostics.
kind: architecture
status: active
concerns: [architecture, observability, reliability]
activities:
  designer: Identify where errors are handled and what evidence survives.
  planner: Carry the design's errors and logging into the affected steps and their verification.
  coder: Preserve failure status and test the safe error path.
  reviewer: Check the applicable items against the proposed change and cite any violation.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: summary
base: crosscutting/errors-and-logging
explainedIn: _docs/architecture/crosscutting.md
owner: platform
---

## Summary

Failures remain visible to the caller while sensitive details stay out of diagnostics.

## Constraints

1. [must] **Failures preserve useful evidence.** Propagate failed checks with a failing exit code. For failed operations retain the cause on the server and show a safe message.
2. [must] **Diagnostics exclude private content.** Omit tokens, credentials, request bodies and customer text from logs.
