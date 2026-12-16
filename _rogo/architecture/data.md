---
id: arch.data
title: Data ownership
description: Core owns durable customer facts and workflow state. Product has no database.
kind: architecture
status: active
concerns: [architecture, state, persistence]
activities:
  designer: Name the system of record and any presentation state.
  planner: Carry the design's data ownership into the affected steps and their verification.
  coder: Keep authoritative data behind the server boundary.
  reviewer: Check the applicable items against the proposed change and cite any violation.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: summary
base: crosscutting/data
explainedIn: _docs/architecture/crosscutting.md
owner: platform
---

## Summary

Core owns durable customer facts and workflow state. Product has no database.

## Constraints

1. [must] **Durable facts stay in Core.** Use server adapters for authorized reads and writes. Keep presentation state separate from authoritative progress.
2. [code] [must] **Core owns replay for each command.** On retry, send the same identifier or content that Core checks for that command. Keep the sample's receipt checks inside the sample.
   - Preserve the operation id for request creation, notes, area edits and intake answers.
   - Send the original client id for a conversation message.
   - Let Core match uploaded files by name and content.
