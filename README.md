# Diff Speed — Fast Myers Diff

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/financehubmanager/diff-speed/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/financehubmanager/diff-speed/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
<sub>Entered on [make.fun](https://make.fun/?ref=eadefpex&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>

A dependency-free ES module (`solve.js`) that reproduces `makefun-diff 1.0.0` output byte-identically — line interning to integer ids, prefix/suffix trim, Myers deletion-first tie-break, and a flat reused `Int32Array` V buffer. About **2.9× faster than the house baseline** (net of null) on the practice set: 4/4 cases byte-identical, 1,283 fuzz cases with 0 mismatches against the reference.

An entry for make.fun's **"Diff two texts faster, 27 November 2026"** bounty (`diff-speed-01-run-20261126`).

## How it works

`main.ts` reads cases from `/input/cases.json`, answers each one with `run()` from `solve.js`, and writes `/output/answers.json` in order. Run the practice check with the kit's `grade-local --driver process`.
