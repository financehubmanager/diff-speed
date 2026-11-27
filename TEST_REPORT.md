# TEST REPORT — diff-speed entry ("Diff two texts faster")

Bounty: `diff-speed-01-run-20261126` ($100, 10x$10). Akun: @budi-hertanto.
Repo lokal: `~/workspace/makefun/diff-speed/` (HEAD `a77034f`).
Kit: `~/workspace/makefun/diff-speed-01-run-20261126-kit/`.
Tester: independen (bukan builder). Kode entry TIDAK diubah.
Node lokal: v24.22.1 (kit butuh ≥22.18 — OK). Tanggal uji: 27 Nov 2026.

## VERDICT: BERSIH — layak submit

Semua klaim BUILD_REPORT.md terverifikasi independen. Satu temuan KECIL
(out-of-band saja, bukan penghalang submit) dan satu item terbuka untuk
watcher (transcript gate — di luar jangkauan tester, lihat §6).

## 1. grade-local (practice set) — LULUS

Perintah (2x, `--driver process`):
`node cli/makefun.mjs grade-local --kit . --bot ~/workspace/makefun/diff-speed --driver process`
(dijalankan dari direktori kit)

- Run 1 dan run 2: `scores {"cases_passed":4,"cases_total":4,"passed":1}`,
  `checks 4 of 4 points`, `L1 regrade reproduced byte for byte`.
- `result_sha256` identik di kedua run:
  `b92335abf6c45e35fece381bfcbc4d667c3bbf3dcca2a1744364081154ef76e3`
  → determinisme dua run terkonfirmasi.
- Catatan: hash ini BERBEDA dari klaim builder (`d30456…`) karena builder
  grading pada commit `d859d49`, sedangkan HEAD kini `a77034f`
  (penambahan BUILD_REPORT.md saja — isi entry tidak berubah). Bukan cacat;
  kit sendiri memperingatkan hash lokal tidak sama dengan server
  (harness server Node v26.13.1 vs lokal v24.22.1).

## 2. CPU entry vs baseline house — LULUS (~2,9x net, klaim terkonfirmasi)

Runner independen (`/tmp/tester-cpu-bench.py`, `resource.getrusage`
RUSAGE_CHILDREN, fresh process tiap run, median 5 run, practice set):

| entry | cpu_us (median) | wall ms (median) |
|---|---|---|
| null | 150.575 | 123 |
| baseline house | 1.936.956 | 1.754 |
| **entry ini** | **766.693** | **639** |

Net of null (cara ukur rules): baseline 1.786.381 µs, entry 616.118 µs →
**2,90x lebih cepat** (rasio mentah 2,53x). Klaim builder (entry ~746.737 µs,
baseline ~1.831.346 µs, net ~2,9x) terkonfirmasi dalam variansi antar-run
mesin ini. Margin di atas baseline besar.

## 3. Fuzz independen vs reference — LULUS (619 kasus, 0 mismatch)

Fuzzer ditulis tester sendiri (`/tmp/tester-fuzz.mjs`, seed LCG 20261127,
generator + daftar edge sendiri — bukan kode builder), membandingkan
`run()` entry dengan `diffPatch()` reference
(`kit/baselines/makefun-diff/vendor/makefun-diff/index.js`) byte-for-byte:

- 35 edge eksplisit: teks kosong, `""` ↔ `"a"`, satu baris tanpa newline
  (kedua arah), `"\n"` saja, CRLF (murni dan vs LF), bare CR, baris 100.000
  karakter (identik / berubah / beda 1 char), 5.000 baris identik, duplikat
  massal `}`/`a` (2.000 baris + sisipan), reversal penuh 5 baris, replace
  tengah, append/delete besar (12 baris), 100 baris kosong, 3.000 baris
  identik + 1 berubah di akhir, unicode/emoji, tambah/hapus trailing newline.
- 500 kasus acak kecil (0–30 baris; insert/delete/replace/swap/move-block/
  double/append), 60 medium duplikat-berat (200–800 baris), 12 besar
  (1.500–3.000 baris), 10 disjoint (teks hampir seluruhnya berbeda).
- **Total 619 kasus, 0 mismatch, 0 error.**

Spot check tambahan (jalur growth buffer V, `D > 4095`):
- D≈6.000 (3.000 baris `a` → 3.000 baris `b`): cocok, entry 361 ms vs ref 409 ms.
- D≈12.000 (6.000 baris): cocok, entry 2.044 ms.
- Output diff non-trivial diperiksa visual: cocok persis dengan reference.

## 4. Repo, LICENSE, owner, I/O main.ts — LULUS

- Ukuran repo (tanpa `.git`): **19.836 byte** — jauh di bawah batas 1 MiB.
  Isi: `solve.js`, `main.ts`, `LICENSE`, `.makefun/owner.json`,
  `BUILD_REPORT.md` (5 file, sesuai hitungan grader).
- `LICENSE`: teks MIT lengkap (21 baris, "Copyright (c) 2026 Budi Hertanto").
- `.makefun/owner.json`: `{"wallet":"5XrS76uzjrhf9pyMBVQpfL1SpyxX7Dk8vyFUncED2o39"}` —
  wallet ini SAMA dengan `~/workspace/makefun/.connect-state.json` (akun
  terhubung) dan owner.json semua entry lain (token-radar, thankful-judge,
  dsb.). Benar.
- `main.ts`: diuji dengan `cases.json` kustom 3 case
  (`MAKEFUN_INPUT_DIR`/`MAKEFUN_OUTPUT_DIR`): `answers.json` berisi 3 jawaban
  dalam urutan case, byte-identik dengan `diffPatch()` reference.
  Membaca `/input/cases.json`, menulis `/output/answers.json` — sesuai RULES.
- `solve.js` melempar `TypeError` untuk input bukan `{old, new}` string,
  sama seperti reference (diuji implisit oleh fuzz harness — tidak ada
  perbedaan perilaku error).

## 5. Originalitas (bukan salinan baseline/tool publik) — LULUS

Perbandingan kualitatif `solve.js` vs reference
(`vendor/makefun-diff/index.js`, turunan jsdiff 9.0.0):

| aspek | reference | entry (solve.js) |
|---|---|---|
| tokenisasi | array string (`parts[i]+'\n'`) | interning baris ke integer id (2 Map + `Int32Array`) |
| Myers | objek path per langkah (`addToPath`/`extractCommon`, linked-list `lastComponent`), posisi "terakhir dikonsumsi" (-1-based) | satu flat `Int32Array` V (baris d di `V[d*d…]`), posisi hitungan baris, backtrack menghitung ulang pilihan dari baris V tersimpan |
| patch | `written(op, line)` per baris + push string penuh | push pasangan (op, line) lalu satu `join('')`; `%` via perbandingan indeks integer |
| teks identik | lewat editRuns penuh | fast path: header saja |

Struktur, representasi data, dan konvensi posisi berbeda secara fundamental.
Yang sama hanyalah aturan yang DIDIKTE spesifikasi (format header, konteks
3 baris, gabung run ≤6 baris, tie-break deletion-first) — itu berasal dari
RULES.txt, bukan dari menyalin kode. Tidak ada jejak jsdiff, diff-fast,
imara-diff, atau xdiff (tidak ada clone repo GitHub; tidak ada dependensi).
**Tidak ada kemiripan mencurigakan.**

## 6. thinking_revised (≥2 pesan assistant) — TERKONFIRMASI SEBATAS GIT

`git log` (3 commit lokal):

- `d1aae09` (06:27) — "diff-speed entry v1": `solve.js` + `main.ts` ditulis.
- `d859d49` (06:30) — "presize V buffer…": `solve.js` DAN `main.ts` direvisi
  (buffer V 1 MiB → 64 MiB / D≤4095; answers array di-presize).
- `a77034f` (06:31) — BUILD_REPORT.md saja.

Kedua file ditulis lalu direvisi dalam commit yang berbeda — konsisten
dengan "ditulis/direvisi dalam ≥2 pesan assistant". **Batasan:** git hanya
membuktikan 2 revisi kode, bukan isi transkrip. Gate transkrip sebenarnya
(`makefun check` / bundle) adalah tugas watcher saat submit dan TIDAK
diverifikasi tester di sini. Bukan cacat entry.

## 7. Risiko — DINILAI

### KECIL-1 — Growth buffer V melebihi batas container bila D sangat besar (out-of-band saja)
Bukti: RSS terukur (`/tmp/rss.mjs`, `process.memoryUsage().rss`):
D≈6.000 → 398 MB; D≈9.000 → 635 MB; D≈11.000 → 787 MB.
`growV` menggandakan buffer (overshoot sampai ~2x kebutuhan); pada
D≈12.000 buffer akhir ~1,07 GB dengan transient lama+baru ~1,6 GB —
kemungkinan melewati batas container 1.024 MB.
Mengapa tetap BERSIH: D practice terukur independen dari
`practice/reference/expected.json` = **3.477 / 3.739 / 3.793 / 3.979** —
semuanya < 4.095, jadi TIDAK ada growth sama sekali di practice set.
D ≤ ~4.000 mengikuti band generator (deleted 1.592–1.883,
inserted 1.885–2.096 per case practice); D ≥ 8.000 butuh ~2x lipat
changed lines dari band itu. Skenario gagal hanya bila scored set
keluar jauh dari band practice. Mitigasi yang mungkin (untuk builder,
BUKAN tester): alokasi ukuran eksak `(d+1)²` alih-alih doubling, atau
cap D — tidak wajib untuk submit ini.

### Node lokal v24.22.1 vs grader v22.23.4 — RISIKO DIABAIKAN
Entry hanya memakai fitur JS stabil: `Int32Array`, `Map`, template
literal, `??`/optional chaining di main.ts; TIDAK memakai `.at()`,
iterator helpers, BigInt, atau Temporal. `setFlagsFromString(
'--no-incremental-marking')` valid di Node 22 (flag yang sama dipakai
baseline house). Tidak ada perilaku yang diharapkan berbeda.

## Daftar cacat

- KRITIS: tidak ada.
- SEDANG: tidak ada.
- KECIL:
  1. KECIL-1 — growth buffer V (doubling) bisa melewati 1.024 MB bila
     D ≈ 12.000; di luar band generator, practice D maks 3.979. Bukan
     penghalang submit.

## Item terbuka (bukan cacat — untuk watcher)

- Transcript gate (`thinking_reproduces`/`thinking_revised` via
  `makefun check` + bundle) belum dijalankan — itu langkah submit watcher.
- `result_sha256` lokal tidak akan sama dengan server (perbedaan versi
  Node) — sudah diperingatkan kit, normal.

## Perintah yang dijalankan (jejak verifikasi)

- `node cli/makefun.mjs grade-local --kit . --bot ~/workspace/makefun/diff-speed --driver process` (2x)
- `python3 /tmp/tester-cpu-bench.py` (median 5 run: null/baseline/entry)
- `node /tmp/tester-fuzz.mjs` (619 kasus, 0 mismatch)
- `node /tmp/spot.mjs` (D≈6.000 & D≈12.000, cocok dengan reference)
- `node /tmp/rss.mjs 3000|4500|5500` (RSS 398/635/787 MB)
- `MAKEFUN_INPUT_DIR=/tmp/tester-io/in MAKEFUN_OUTPUT_DIR=/tmp/tester-io/out node main.ts` (I/O + urutan jawaban)
- `git log`, `git show d1aae09/d859d49`, `du -sb`, `grep` wallet lintas entry
