---
id: arch.constraints
title: Technology and ownership constraints
description: Product is one independently buildable Next.js, React and TypeScript application.
kind: architecture
status: active
concerns: [architecture, conventions, dependencies]
activities:
  designer: Check that the change fits the independent application and toolchain.
  planner: Carry the design's technology and ownership constraints into the affected steps and their verification.
  coder: Keep dependencies local to this package and preserve ownership notices.
  reviewer: Check the applicable items against the proposed change and cite any violation.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: summary
base: constraints
owner: platform
---

## Summary

Product is one independently buildable Next.js, React and TypeScript application.

## Constraints

1. [must] **The application stays self-contained.** Use the pinned pnpm toolchain and supported Node runtime. Keep external checkout paths out of the application and gate.
2. [must] **Copyright names the rights holder.** Use Shyfox AI LLC in every notice.
