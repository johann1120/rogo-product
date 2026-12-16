---
id: arch.solid
title: SOLID and shared service ownership
description: A rule belongs to one owner and consumers depend on narrow contracts.
kind: architecture
status: active
concerns: [architecture, boundaries]
activities:
  solution_architect: Cover 1-8 and 11-16 in Service boundaries. Identify contract owners and extension points for each proposed behavior.
  detailed_design: Address 1-5, 9 and 11-16 file by file. Name the caller migration and shared tests.
  planner: Carry 1-5, 9 and 11-16 through every phase and identify the steps that remove obsolete paths.
  coder: Check 1-5 and 10-16 against the entire diff. Cite the implementation and observed tests.
  reviewer: Attest each applicable item by id and cite the changed artifact for any dispute.
paths: [src, clients, tools, test]
severity: blocking
evidence: cite_file
delivery: inline
answeredInWork: true
base: design-principles
explainedIn: _docs/architecture/principles.md
owner: platform
---

## Summary

A rule belongs to one owner and consumers depend on narrow contracts.

## Constraints

1. [must] **Each unit has one reason to change.** Separate validation, effects and rendering.
2. [must] **New behaviour extends; it does not edit.** Add supported variants through their owning contract.
3. [must] **Every implementation honours its contract.** Exercise every adapter and fake with the same contract examples.
4. [must] **An interface is as small as its consumers need.** Expose only the operations each caller uses.
5. [must] **Code depends on abstractions its own layer owns.** Keep domain core independent of concrete adapters.
6. [architect] [judgement] **Existing capabilities are considered first.** Identify what the design can reuse before adding a service.
   - To hold: Service boundaries identifies a relevant existing capability and explains reuse or replacement.
7. [architect] [judgement] **Each policy has one authority.** Name the decision owner and its callers in Service boundaries.
   - To hold: Service boundaries lists a single decision maker for each policy and the consumers that rely on it.
8. [architect] [judgement] **Shared guarantees have an owner.** Place an invariant where all consumers get it automatically.
   - To hold: Service boundaries names a common enforcement point for each shared guarantee.
9. [design] [judgement] **Migration preserves one authority.** Move callers and retire the superseded path together.
   - To hold: The detailed design and plan assign a removal or delegation step to each replaced path.
10. [code] [must] **Migrated callers use the agreed owner.** Remove competing implementations after migration.
11. [judgement] **Each piece of knowledge lives in one place.** Keep a mapping or formula at its definition.
    - To hold: Both import checkers use the same rule table. No new definition duplicates an existing one.
12. [judgement] **Each responsibility has one point of ownership.** Route equivalent work through one cohesive operation.
    - To hold: All changed callers delegate each shared operation to its owner.
13. [judgement] **Logic is pure; side effects sit at the edges.** Compute decisions from inputs and isolate external calls.
    - To hold: Decision functions perform no file, clock, database or network access.
14. [judgement] **The simplest design that works.** Justify each additional abstraction by a current need.
    - To hold: Each added abstraction has a current use in the application or gate.
15. [judgement] **Nothing is built before it is needed.** Avoid speculative options and inactive paths.
    - To hold: Each new option has a caller. Reserved folders alone add no behavior.
16. [judgement] **Inputs are checked at the edge.** Validate external values before using them.
    - To hold: Each new entry point refuses malformed values before passing them to domain logic.
