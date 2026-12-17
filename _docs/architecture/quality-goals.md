# Quality goals

| Scenario | Evidence | Trade-off |
| --- | --- | --- |
| A new checkout builds independently. | A frozen install and `pnpm check` run the tests and Next build. | Sample data supplies the default site. |
| A person returns to Work. | The journey test reloads the page with the same person, area, grouping and status choices. | Core stores choices per person and place. Sample choices stay in one browser. |
| Someone follows a request on a phone or desktop. | Browser checks cover 390, 1000 and 1340 px, the list, forms, ordered workflows, the navigator and the conversation in each placement, including keyboard interaction. | Phone rows open the page directly. |
| A developer changes a boundary. | ESLint and dependency-cruiser share import examples. Each port has contract tests. | A new adapter needs the same examples as its predecessor. |
| A client directory is absent. | The default tree builds with only `clients/default`. | Client selection stays at the composition root. |

The governing document is [arch.quality-goals](../../_rogo/architecture/quality-goals.md).
