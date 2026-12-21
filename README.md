# DataGuard

DataGuard checks order exports before they reach a sales report. It holds questionable rows out of approved sales, explains each failure and shows the effect of a correction before an analyst accepts it.

**JavaScript · Python · FastAPI · SQLite · IndexedDB**

![DataGuard demo dashboard showing pass rate, approved sales, flagged orders by batch and failures by rule](docs/screenshots/dashboard.jpg)

[Inspect the duplicate order](docs/screenshots/incident-review.jpg) · [See browser benchmark results](docs/screenshots/benchmarks.jpg) · [Explore the architecture](docs/architecture.md)

## Try it in 90 seconds

For a browser-only demo, open [dist/index.html](dist/index.html) from an extracted copy. For a consistent browser origin, serve the static files from the repository root with `python -m http.server 8080 --bind 127.0.0.1 --directory dist` and visit [localhost](http://127.0.0.1:8080/). No JavaScript build or account is required.

1. On a fresh demo workspace, select **Run scan**. Batch 14 contains 500 orders. Twelve fail validation.
2. Select **Review 12 flagged**, then **Correct order** on row 2. Rows 1 and 2 share order ID 16501. The simulator knows the original value for the second order.
3. Select **Use original demo value (16502)**. The preview shows an additional $24.50 CAD in approved sales. Select **Apply & rescan**.
4. Open **Scan history → Compare**. One fewer order is quarantined. Return to **Overview → Undo row 2** to reverse the correction.

![Correcting one duplicate ID in batch 14 changes quarantine from 12 to 11, pass rate from 97.6% to 97.8% and approved sales from $46,343.68 to $46,368.18 CAD.](docs/example.svg)

For an independent CSV example, choose **Try sample CSV → Scan orders**. The [ten-row file](dist/orders-example.csv) flags rows 4, 5, 6 and 9 under the default rules. The import clears on refresh unless you opt in to storage.

## Run the SQLite edition

Use Python 3.12 in an activated virtual environment. See the [setup guide](docs/guide.md) for Windows, macOS and Linux commands.

```sh
python -m pip install -r requirements.txt
python server.py
```

Open [DataGuard](http://127.0.0.1:8765/) and look for **Local SQLite**. The [interactive API reference](http://127.0.0.1:8765/docs) runs on the same server. Browser storage and SQLite are separate workspaces.

## How it works

- **Ingest.** Map three CSV columns to order ID, customer ID and amount. The parser supports quoted fields and caps input at 2 MiB and 10,000 records. Amounts use integer cents.
- **Validate.** The engine tracks the first row for each positive order ID in a map. It checks customer and amount ranges separately. A row can have multiple failure reasons but contributes once to the quarantine count.
- **Investigate.** Compare duplicate records, preview edits and change only failed fields. Corrections are stored separately from imported values. Each edit retains the policy it passed.
- **Monitor.** Replay 14 synthetic batches or repeat checks on an imported copy. A threshold counts distinct flagged orders. In-app alerts clear when the count drops below it.
- **Compare.** Review changes in pass rate, quarantine, sales and failure counts for the same source and batch. The app retains up to 100 saved run summaries.

See [architecture and tradeoffs](docs/architecture.md) for data flow, persistence, API boundaries and scaling considerations.

## Performance and correctness

The [recorded Node.js run](docs/benchmark-example.csv) used Node 24.24.0 on Linux x86-64 with 2% synthetic errors. Each value is the median of 11 timing samples. The scanner verified the expected rows and failure reasons for every sample.

| Orders | Expected and found | Validation only | CSV parsing, mapping and validation |
| ---: | ---: | ---: | ---: |
| 500 | 10 | 0.025 ms | 0.382 ms |
| 2,500 | 50 | 0.159 ms | 1.971 ms |
| 5,000 | 100 | 1.106 ms | 4.458 ms |
| 10,000 | 200 | 0.978 ms | 9.570 ms |

The [browser screenshot](docs/screenshots/benchmarks.jpg) shows a separate run of the same 2% profile. That run took 0.967 ms for validation alone and 6.10 ms with CSV parsing and mapping at 10,000 rows. Both environments identified all 200 expected failures.

The 5,000-row validation median was higher than the 10,000-row median in this run. Repeat the benchmark before drawing conclusions about scaling. Times vary with runtime, hardware and system load. Timings exclude disk I/O, rendering, database writes and network requests. The [methodology](docs/guide.md#reproduce-the-benchmark) explains warm-ups, repeated passes and expected failures.

Open **Benchmarks** or run the same generator in Node.js. The final argument accepts 0, 2 or 10 as the error percentage.

```sh
node dist/benchmark.js 2 > results.csv
```

## Run the checks

Use an active Python environment and Node.js 24. No npm installation is needed.

```sh
python -m pip install -r requirements-dev.txt
node test.js
node docs/example.js --check
python test_backend.py
```

The JavaScript tests cover parsing, duplicate detection, range boundaries, edit replay, undo, alerts and timing statistics. The example check verifies the graphic against the correction engine. The Python tests create temporary databases to check persistence across restarts, stale-write conflicts, policy versions and rejected payloads.

## Boundaries

DataGuard is a single-user project. The Python service binds to loopback and has no login. Use synthetic or sanitized data. Monitoring ends when the tab closes or reloads. A changed external file requires a fresh import. The system records scan summaries and reversible corrections, so it cannot reconstruct a complete historical source file from an old run.
