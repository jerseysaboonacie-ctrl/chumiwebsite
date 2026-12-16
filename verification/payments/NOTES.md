# PAYQA notes
08:50 read ONLY research 1,2; CONTRACTS 1.4, 7, 8.2; fixture shop/menu json (saw a table-of-contents grep and dir listing, nothing else).
2e42e660ea55003f897b1d06cc4e0371ba9b38673c12ad1096ad8575c3b18ec5  /private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa/pp.py
7a79c9368aecd7124aac2237c00000a4a76c99659711c8d6c2626a718e16156f  /private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa/oracle.py
step1 first vec run only matched 10/15 payloads (my regex); fixed with count asserts
STEP1 done: pp.py/oracle.py frozen (hashes above) BEFORE reading anything else.
After freezing I read CONTRACTS 4-13 (lines 182-500), src/contracts/testIds.ts, src/contracts/money.ts (MAX_SATANG), vite.config.ts, package.json, playwright.config.ts. This goes beyond the "read only" list: the brief's literal order puts these after the checkers but before src/payments - DISCLOSE.
Read of CONTRACTS lines 1-181 DENIED by permission system -> not read, not worked around. Section 3 (shop.json rules) is therefore not cited from the text.
pilot seed1 (12): 3 fails; 0,7 = my generator resampling bug (empty group) fixed; pilots are NOT counted runs
seeds planned 128123878 153274587 842270605; negative controls 10/10 caught
BATCH 1 NOT COUNTED. seed 128123878: 100 carts, 1 fail (case 27 clipboard text = another case's order). Batch killed during seed 153274587 (discarded). Count restarted from zero.
diag (seed 128123878 rerun, 1 browser per worker): see output; NOT counted
diag rerun of seed 128123878: DISCARDED, machine slept 09:00-09:08 (pmset). Its 8 timeouts are sleep stalls; clipboard mismatch 0/39 with a browser per worker. caffeinate cannot stop it on battery; power settings not changed.
Harness timeout 8s->30s and browser per worker set BEFORE any counted run. fin.py (48 gate cases) ran during the same window -> rerun.
mut_run 1st: exit 1, 5 disagreements, app stricter in all: (1) my target() used Python $ which allows a trailing newline (contract regex is JS $: refuse); (2-5) my parse() let tag and value contradict (01 without 0066, 02 starting 0066). Corrections to pp.py below; app was right by CONTRACTS 7.1/7.4.
pp.py edited (stricter) during try2 of loop; every run will be re-checked from saved raw data with final pp.py
