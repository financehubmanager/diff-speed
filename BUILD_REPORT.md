# BUILD REPORT — diff-speed entry ("Diff two texts faster")

Bounty: `diff-speed-01-run-20261126` (slug, hadiah $100: 10 tempat x $10).
Akun make.fun: @budi-hertanto. Repo lokal: `~/workspace/makefun/diff-speed/`
(HEAD saat ini: `d859d49`). Status: **SIAP TESTER — JANGAN submit, JANGAN buat
repo GitHub** (itu tugas watcher).

## Yang dibangun

- `solve.js` — ES module tanpa dependensi. `run(input)` mengembalikan persis
  jawaban makefun-diff 1.0.0 untuk `{ old, new }` sebagai satu JSON string.
- `main.ts` — driver harness: baca `/input/cases.json`, jawab tiap case dengan
  `run`, tulis `/output/answers.json`. Memakai
  `setFlagsFromString('--no-incremental-marking')` seperti baseline house.
- `LICENSE` — MIT. `.makefun/owner.json` — wallet
  `5XrS76uzjrhf9pyMBVQpfL1SpyxX7Dk8vyFUncED2o39`.
- Ukuran repo total: ~40 KB (batas 1 MiB).

## Pendekatan algoritma

Implementasi sendiri dari spesifikasi di RULES.txt + header
`baselines/makefun-diff/vendor/makefun-diff/index.js` — BUKAN copy/adaptasi
kode baseline atau tool publik (jsdiff-patch, diff-fast, imara-diff, git xdiff
tidak dipakai; tidak ada clone repo GitHub).

1. **Interning baris**: tiap baris dipetakan ke integer id lewat dua `Map`
   (satu untuk baris ber-`\n`, satu untuk baris terakhir tanpa newline — keduanya
   baris yang berbeda). Perbandingan baris di search menjadi perbandingan int.
2. **Prefix/suffix trimming** pada array id (persis aturan reference).
3. **Myers greedy** dengan aturan tie-break yang sama persis (deletion-first
   saat sama jauh ke old text, tanpa pruning diagonal tepi, snake mengikuti
   run baris sama). Forward pass memakai flat `Int32Array` (satu buffer untuk
   semua baris V, dipakai ulang antar case; row d di `V[d*d + (k+d)]`), tanpa
   alokasi di inner loop; indeks baca/tulis digeser (sliding) per k.
   Backtrack memakai baris V yang tersimpan, menghitung ulang pilihan tiap
   langkah dengan aturan yang sama seperti forward pass.
4. **Patch building** mengikuti reference: change runs, hunk dengan konteks
   3 baris, gabung run ≤ 6 baris, deletions sebelum insertions, baris `%`
   untuk baris tanpa newline, header `makefun-diff/1 ...`. Output dibangun
   dengan push pasangan (op, baris) lalu satu `join('')`.
5. **Fast path** teks identik: hanya header (hunks=0), hitung jumlah baris
   lewat `indexOf('\n')`.

## Hasil grade-local (practice set, kit, `--driver process`)

Perintah:
`node cli/makefun.mjs grade-local --kit . --bot ~/workspace/makefun/diff-speed --driver process`

- `scores {"cases_passed":4,"cases_total":4,"passed":1}`, checks 4/4.
- `L1 regrade reproduced byte for byte` (dua eksekusi identik).
- `result_sha256 d3045605d95ab98ba7e86acc46005003c48ac8f08c1e3ba8d31805a004e8c2b5`
  (catatan kit: tidak sama dengan server karena Node lokal v24.22.1 vs
  harness server v26.13.1; grader memakai Node 22.23.4).

## CPU vs baseline house (mesin ini, 5 run fresh-process, median)

Diukur dengan runner Python (`resource.getrusage(RUSAGE_CHILDREN)`), main.ts
dijalankan lewat `node <bot>/main.ts` dengan `MAKEFUN_INPUT_DIR/OUTPUT_DIR`
ke practice set:

| entry | cpu_us (median) | wall ms (median) |
|---|---|---|
| baseline house | 1.831.346 | 1.638 |
| **entry ini** | **746.737** | **605** |
| null entry | 172.251 | 139 |

Net of null (cara ukur rules): baseline 1.659.095 µs, entry ini 574.486 µs →
**~2,9x lebih cepat dari baseline** (rasio mentah ~2,45x). Per-case warm:
~75–100 ms vs baseline ~300–400 ms. Run pertama tiap proses lebih lambat
(~120–190 ms untuk case pertama: JIT + fault-in halaman buffer V).

## Edge cases & fuzz (vs reference `diffPatch` langsung)

- Fuzz: **664 kasus, 0 mismatch** — 600 kasus acak kecil (0–30 baris, insert/
  delete/replace/double/swap/move-block), 40 kasus medium (200–800 baris,
  banyak duplikat), plus 20 edge eksplisit: teks kosong, satu baris tanpa
  newline, `\n` saja, CRLF (dengan beberapa baris kehilangan `\r`), baris
  duplikat massal (`}` / `a` diulang), teks identik besar (5000 baris),
  kosong ↔ 100 baris, baris 1000 karakter.
- Practice set: 4/4 identik dengan `practice/reference/expected.json`.

## Cacat / risiko yang diketahui

1. **Buffer V 64 MiB di awal** (`new Int32Array(1 << 24)`, menampung D ≤ 4095).
   Praktik D = 3477–3979, jadi tidak ada growth di kasus practice. Bila scored
   set punya D > 4095, buffer tumbuh dengan doubling + copy baris lama (benar,
   tapi lebih lambat; D ~6000 butuh ~144 MB — masih di bawah batas 1024 MB).
   Bila D ekstrem (> ~16000) memori bisa menekan batas container — generator
   membatasi changed lines 1200–2000, jadi skenario ini tidak diharapkan.
2. **Rasio di mesin grader bisa berbeda** (CPU lain, Node 22.23.4 vs 24.22.1
   lokal). Angka di atas hanya perbandingan lokal berdampingan dengan baseline.
3. **Tidak ada optimasi bit-parallel / divide-and-conquer** — kecepatan datang
   dari interning + loop tanpa alokasi. Masih ~2,9x net, di atas ambang
   "mengalahkan baseline" dengan margin besar.
4. **Transcript gate**: `solve.js` dan `main.ts` masing-masing ditulis lalu
   direvisi di pesan assistant yang berbeda (v1 → presize/optimasi). Bundle
   transkrip tetap menjadi tugas watcher saat submit.

## Yang masih harus dilakukan watcher (BUKAN builder)

- Buat repo GitHub publik di akun **financehubmanager** (bukan ocoot),
  push commit ini.
- Tambahkan README dengan tiga badge make.fun (badge kompetisi + rank +
  reward) dan set GitHub About (website make.fun, topik `makefun`) sebelum
  submit — belum ada di repo ini.
- Bundle transkrip + `makefun check` + submit sebelum deadline
  **29 Nov 2026 13:07 WIB** (entries tutup 2026-11-29T06:07:00Z).
