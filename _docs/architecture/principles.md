# Design principles

Begin a change by finding who already decides the rule it needs. The Service
boundaries section names that owner, its callers and any reason to add an owner.
A single function is enough for a small decision. For example, ESLint and
dependency-cruiser read one table of import rules. Each tool owns how it reads
source files. The fixtures prove both enforce the same decisions.

Keep rendering, validation and effects separate so a change in one has a local
cost. A consumer asks for a small port. The domain defines the contract and any
adapters and fakes must pass the same examples. Add variation at an existing
boundary when a real caller needs it. Prefer styling and configuration before
a new implementation. When ownership changes, migrate the callers together and
remove the old decision.

The conversation panel asks the assistant to accept, dismiss or undo a proposal.
Core applies the decision on a connected site. In the sample, the app supplies
the same work creation logic the form uses. Change signals prompt the existing
readers to fetch updated data.

The Work list and request page use the same progress facts. A view change
only changes their presentation. One list service counts requests before
grouping, so a request that appears twice still counts once. The settings
adapter checks the stored values every time the server reads them.
See [arch.solid](../../_rogo/standards/solid.md).
