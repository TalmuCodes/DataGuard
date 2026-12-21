# Architecture and tradeoffs

DataGuard has two storage options and one validation engine. The same JavaScript code runs in the browser and the Node.js benchmark. The local server adds a transactional store and a queryable run history.

```mermaid
flowchart TD
    A["CSV input"] --> B["Parse and map columns"]
    C["Demo batches"] --> D["Apply correction history"]
    B --> D
    D --> E["Validate with source rules"]
    E --> F["Approved orders"]
    E --> G["Quarantine and reasons"]
    G --> H["Review failed fields"]
    H -->|Confirmed edit| D
    F --> I["Scan summary"]
    G --> I
    I --> J["Workspace storage adapter"]
    J -->|Browser| K["IndexedDB"]
    J -->|Local server| L["FastAPI and SQLite"]
```

## What determines a sale

[The CSV adapter](../dist/import.js) maps the three selected columns to normalized orders. It trims cells, converts valid digit strings to safe integers and parses decimal currency directly into cents. Selected field strings are retained for inspection. Unmapped columns and the original file are outside the saved workspace.

[The scanner](../dist/engine.js) makes one pass through each batch. A map stores the first row number seen for each positive ID. That row reserves its ID even if it fails another check. Later occurrences are flagged. The expected time cost is linear in the number of rows, with linear auxiliary space for the map and results.

A pass requires every rule to succeed. The quarantined count is the number of failed rows. The failures chart counts reasons, so its total can be higher. Only accepted rows contribute to approved sales. The customer range check does not verify membership in an external customer directory.

## Corrections and policies

[Corrections](../dist/corrections.js) are ordered per source and batch. A preview applies a proposed edit in memory, checks that only failed fields changed and verifies that the corrected row passes without introducing a new failure. The simulator can recover known synthetic values. CSV edits require the analyst to verify the intended value independently.

A saved edit contains the row number, resulting field strings and policy used. Restoration replays the edits against the mapped source. This lets an analyst tighten a policy without invalidating a previously legitimate edit. Undo removes the most recent edit for that batch and evaluates the result under the current policy.

[Rule preview](../dist/rules.js) compares errors by row number. It distinguishes newly flagged rows, released rows and failures whose reasons changed. That distinction survives a zero net change in quarantine.

## Persistence and consistency

The [storage adapter](../dist/storage.js) reads a workspace revision and data together. Saving requires that same revision. A stale tab stops saving and displays a warning. An analyst can inspect unsaved edits before reloading the newer workspace. Temporary imports are excluded from saved snapshots.

The [local service](../server.py) implements these endpoints.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/workspace` | Read a consistent revision, sources and recent runs |
| PUT | `/api/workspace` | Validate the request and commit the next revision |
| GET | `/api/scans` | Return summaries newest first, optionally filtered with `source_id` |

The SQLite tables store workspace metadata, ordered source payloads and indexed run summaries. A write opens an immediate transaction, compares the revision, then replaces the saved snapshot. A stale revision returns HTTP 409. Invalid request models return 422. The API checks shapes, bounds and references. It trusts the local client to compute row-level results.

A full snapshot keeps recovery and removal straightforward at this scale. Each save rewrites retained state, which becomes expensive for many sources or frequent scans. A larger deployment would benefit from incremental writes and immutable source versions.

## Execution boundaries

- [Monitoring](../dist/monitor.js) uses a browser timer tied to one source. Background tabs can delay checks. A run uses current corrections and rules, and records the threshold active at that moment.
- [Benchmarking](../dist/benchmark.js) creates new synthetic batches. A worker keeps the interface responsive where supported. The benchmark does not access workspace rows.
- [History](../dist/history.js) compares each run with the preceding run for that same source and batch. Opening current data leads to the latest working copy.

## What would change for a hosted service

A multi-user service would need authentication, per-workspace authorization on every read and write, server-side data validation, versioned imports and independent scheduling. The current loopback server and browser timer are intended for one user. Neither supplies these guarantees.
