---
id: arch.structure
title: Domain and application boundaries
description: The application wires independent domains, platform capabilities, shared UI and optional client extensions.
kind: architecture
status: active
concerns: [architecture, dependencies, boundaries]
activities:
  designer: Identify the domain, layer and public interface for each dependency.
  planner: Carry the design's domain and application boundaries into the affected steps and their verification.
  coder: Use the published entry points and test changes to import rules with both scanners.
  reviewer: Check the applicable items against the proposed change and cite any violation.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: summary
base: structure
explainedIn: _docs/architecture/structure.md
owner: platform
---

## Summary

The application wires independent domains, platform capabilities, shared UI and optional client extensions.

The server composition root in `src/app/resolve.ts` scopes CurrentPerson, Areas, AreaWrites, Work, WorkWrites, Files, Intake, Progress, Assistant, Settings and PlaceEvents. Routes under `src/app/[place]` compose the features and pass data and actions to them. The progress feature presents the same activity outcomes as Workflow and Story.

## Constraints

1. [must] **Dependencies point inward.** Domain features and adapters use core ports. Keep presentation and implementation details out of the domain core.
2. [must] **Consumers use published contracts.** Domain ports and platform customization contracts are the entry points for extensions. Keep shared primitives independent of UI.
3. [must] **The application selects client contributions.** Keep client names out of generic behavior. Each client depends only on its own contributions and public interfaces.
