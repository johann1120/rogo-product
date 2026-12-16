---
id: arch.quality-goals
title: Quality goals
description: The default site builds independently and shows work and request progress across screen sizes.
kind: architecture
status: active
concerns: [architecture, reliability, testing]
activities:
  designer: Name the observable outcome and the trade-off for the affected quality goal.
  planner: Carry the design's quality goals into the affected steps and their verification.
  coder: Exercise the changed outcome and preserve the independent default build.
  reviewer: Check the applicable items against the proposed change and cite any violation.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: summary
base: quality-goals
explainedIn: _docs/architecture/quality-goals.md
owner: platform
---

## Summary

The default site builds independently and shows work and request progress across screen sizes.

## Constraints

1. [code] [must] **The default build stands alone.** Keep the gate runnable without another checkout, a running service or private customer settings.
2. [code] [must] **Every boundary has two examples.** Exercise an allowed and a denied import against both scanners.
3. [judgement] **The current task stays visible.** Check narrow and wide screens for horizontal overflow and unavailable actions.
   - To hold: the Work list, new request form, request page, area manager and conversation panel fit phone and desktop widths without horizontal scrolling or inactive actions.
