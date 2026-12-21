# Running DataGuard

A single-user data quality dashboard. The browser edition uses IndexedDB in the current browser profile. The local server edition uses SQLite on this computer. Each edition has its own storage. Switching editions starts a separate workspace.

## Start on Windows

Use Python 3.12 with the Windows Python launcher. Extract the entire ZIP. Open a terminal inside the extracted DataGuard folder. Run each command in order.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe server.py
```

## Start on macOS or Linux

Use Python 3.12. In a terminal inside the extracted DataGuard folder, run these commands.

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

Open [the dashboard](http://127.0.0.1:8765) and look for **Local SQLite**. Keep the terminal open. Stop the server with Ctrl+C. On later visits, run just the last command from the same directory. Opening the HTML file directly selects browser storage.

## Try it

1. Run a scan on the demo store. Open Incidents and choose Correct order on row 2. Restore the demo value and select Apply & rescan.
2. Open Scan history. Compare the two runs. The count falls from 12 flagged orders to 11.
3. Wait for Saving to clear. Restart the server, reload and select Undo row 2 to verify the original result.
4. Use Try sample CSV. Check Keep this CSV after refresh only if you want to save the mapped order fields, filename and history. Unchecked imports stay in the tab.
5. Choose Data sources, open Details and remove a source to remove its saved records. Clear history removes run summaries only. It keeps sources and available undo actions.

## Validation rules

Start on Demo store, batch 14. Select Validation rules and Try a $100 cap. Compare the draft with the active limits in the split view. Check which rows would be quarantined or released, then select Apply & rescan. Reopen Validation rules and select Restore previous followed by Apply & rescan to reverse the change.

Customer ID and CAD ranges include their endpoints. A blank maximum amount leaves only the file format limit. Positive unique order IDs and required values are always checked. Rules apply to one source, across all its batches. Preview and history use the selected batch. Applying a rule never edits an order. Each correction retains the limits under which it passed, so undo can restore an order that now passes or fails different checks. Drafts clear on refresh. Applied limits follow the storage choice for the source.

## Monitoring

Select Monitoring on the demo store. Start monitoring with the default threshold of 3 flagged orders and the 10-second interval. With untouched demo inputs and rules, batch 01 has two flagged orders. Batch 02 triggers an alert, batch 03 meets the threshold exactly and batch 05 clears it. Use Next batch to advance immediately. Replay stops at batch 14. To repeat a single batch, select it in Overview, choose Monitoring and select Repeat batch. Pulse, Log and Tiles show the same checks.

A session monitors one source while this tab stays open. It uses the latest corrections and rules in that tab even if you inspect another source. Pause suspends the timer. Resume and Check now run immediately. Stop ends the session. A reload also stops monitoring. The browser may delay background timers. Each run adds an entry to Scan history and counts toward the 100-run limit. A completed run can still have flagged rows. The alert threshold counts distinct flagged orders, including orders that fail several checks only once.

CSV checks use the imported copy. Reimport to pick up external file edits. Alerts appear in the app only. No background service or messages are enabled.

## Reproduce the benchmark

Open Benchmarks to run the 2% error profile automatically. You can switch to 0% or 10% errors and select Run benchmark. Scale compares batch times, Table lists the measured range and throughput, and Samples shows timing variability. Repeating a profile compares the 10,000-order results against its last completed run in the tab. Export CSV saves the 88 individual timing samples.

To reproduce the test in Node.js, use the following command from the DataGuard folder. Change the final argument to 0 or 10 to test other profiles.

```bash
node dist/benchmark.js 2 > results.csv
```

The generator creates 500, 2,500, 5,000 and 10,000 synthetic orders. With 2% errors every 50th row fails one check, cycling through a duplicate ID, an unknown customer, a negative amount and a missing ID. At 10% errors every tenth row fails. All runs use the built-in default rules. The scanner checks the same records for both tests.

- Validation only uses already mapped orders.
- CSV + validation includes parsing in-memory text, mapping fields and scanning. Disk access, data generation, rendering and saving are excluded.

Each size has three warm-ups per test. The two tests alternate order over 11 sample pairs. Within each sample, the runner repeats a complete batch for at least 8 ms or until 2,048 repetitions and divides elapsed time by the number of repetitions. Outside the timed interval it checks the final pass against expected row numbers, reasons and totals. A mismatch rejects the entire run. Results report the median of these 11 per-batch averages. Throughput is batch size divided by median seconds. The browser uses a dedicated worker where available and falls back to yielding between samples on the main thread.

Keep the tab visible and close other intensive tasks for more consistent measurements. Compare results under the same runtime, device and load. Record that context with exported results. Timing varies between runs. These estimates describe a single process using synthetic orders, and exclude network requests, database writes and concurrent users. Only completed reports stay in memory until refresh. No benchmark input or output enters your sources or scan history.

## Storage and limits

The database defaults to ~/.dataguard/orders.sqlite3. Set DATAGUARD_DB to use another file. The service binds to 127.0.0.1 and has no login. Use it on a trusted personal computer. Anyone with local access to the database or service can see its saved data. Keep confidential records out of the demo. The browser version uses IndexedDB for the current browser profile. Clearing site storage removes its saved workspace.

Imports support UTF-8 comma-separated orders up to 2 MiB and 10,000 rows. Map positive integer IDs, customer IDs (default 1–100) and nonnegative CAD amounts. A repeated ID fails after the first occurrence. Validation runs in the browser. The source file is never overwritten.

Each scan records a summary and violation counts. The latest 100 saved runs are retained across all saved sources. Current data opens the latest working copy of that batch. Historical raw snapshots are not retained. Corrections are reversible per source and batch until that source is removed or that simulator batch is replaced. If another tab writes first, saving pauses to prevent a stale overwrite.

## Implementation and tests

FastAPI provides GET and PUT /api/workspace and GET /api/scans with an optional source_id filter. SQLite commits each revision in one transaction. The browser sends only saved sources, validated edits and run summaries. The workspace has one owner. A hosted multi-user release would need server-side membership checks, isolated storage, server validation and credentials management.

Run node test.js for the JavaScript checks. In the Python environment, install the dependencies in requirements-dev.txt and run python test_backend.py to exercise persistence, stale revisions, origin checks and invalid requests. Open the [interactive API reference](http://127.0.0.1:8765/docs) while the server is running.
