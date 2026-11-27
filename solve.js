// A fast drop-in for makefun-diff 1.0.0: run(input) returns make.fun's own patch of
// { old, new } as one JSON string, byte for byte what the reference returns.
//
// Semantics (from the competition rules): a text is cut after every "\n" (a "\r" is
// part of its line); a last line without "\n" is a line too. The common prefix of
// lines is kept, then the common suffix of what is left. Between them Myers's greedy
// search runs: for d = 0, 1, 2, ... and each diagonal k = x - y from -d to d in steps
// of 2, the furthest point a path of d edits reaches on k comes from the (d-1)-point
// on k-1 (a deletion, one old line further) or on k+1 (an insertion), whichever lies
// further into the old text, the deletion winning a tie; no move past either text's
// end, no edge pruning; from that point the path follows every run of equal lines as
// far as it goes. The first path to reach both ends is the script. The patch is the
// header line, then hunks of "@ os ol ns nl" with "=" / "-" / "+" lines, 3 kept lines
// of context, runs at most 6 kept lines apart sharing a hunk, deletions before
// insertions in a run, and a "%" line after a line that ends its text with no newline.
//
// Speed, against the reference's object-per-step search: lines are interned to small
// integers (one Map lookup per line; equal lines share one id, so the search compares
// ints), the search runs on flat Int32Arrays with no allocation in its inner loop,
// all of its V rows live in one reusable buffer for the backtrack, and the patch is
// built by pushing (op, line) pairs into one array and joining once.

const KEEP = 0;
const DEL = 1;
const INS = 2;

/** Split a text into its lines' ids. mapNL maps a line body to the id of that body
 *  with "\n", mapNoNL to the id of the same body without it (a last line with no
 *  newline is a different line from that body with one); lines[id] is the line as
 *  the patch prints it. */
function tokenize(text, mapNL, mapNoNL, lines) {
  const parts = text.split('\n');
  const last = parts.length - 1;
  const hasLast = parts[last] !== '';
  const ids = new Int32Array(last + (hasLast ? 1 : 0));
  for (let i = 0; i < last; i++) {
    const part = parts[i];
    let id = mapNL.get(part);
    if (id === undefined) {
      id = lines.length;
      lines.push(part + '\n');
      mapNL.set(part, id);
    }
    ids[i] = id;
  }
  if (hasLast) {
    const part = parts[last];
    let id = mapNoNL.get(part);
    if (id === undefined) {
      id = lines.length;
      lines.push(part);
      mapNoNL.set(part, id);
    }
    ids[last] = id;
  }
  return ids;
}

// ---------------------------------------------------------------- Myers search

/** The V rows, one flat buffer reused across run() calls: row d occupies
 *  V[d*d .. d*d + 2d]. _capD is the largest d whose row fits in it. It starts
 *  sized for d <= 4095 (the generator's band is ~3500-4000 edits), so the
 *  practice-like cases never grow it mid-search; larger draws grow it by
 *  doubling, keeping the rows already found. */
let _V = new Int32Array(1 << 24);
let _capD = 4095;

/** Grow _V so row d fits, keeping rows 0..d-1. Returns the buffer. */
function growV(d) {
  let len = _V.length;
  while (len < (d + 1) * (d + 1)) len *= 2;
  const nv = new Int32Array(len);
  nv.set(_V.subarray(0, d * d));
  _V = nv;
  _capD = Math.floor(Math.sqrt(len)) - 1;
  return nv;
}

/** The greedy search on the middle parts a[0..n), b[0..m) (int ids). Returns the
 *  edit distance D and the diagonal kEnd on which the ends are reached; the rows
 *  stay in _V for backtrack(). Positions are counts of lines consumed (x old, y
 *  new); a row entry is the furthest x after the snake, or -1 when no path of that
 *  many edits reaches the diagonal at all. */
function myers(a, n, b, m) {
  let V = _V;
  // d = 0: the snake from (0, 0).
  let x = 0;
  while (x < n && x < m && a[x] === b[x]) x++;
  V[0] = x;
  if (x === n && x === m) return { D: 0, kEnd: 0 };
  for (let d = 1; d <= n + m; d++) {
    if (d > _capD) V = growV(d);
    const base = d * d;
    const pbase = (d - 1) * (d - 1);
    // k = -d: only the insertion candidate (up is V_{d-1}[-d+1], at pbase + 0).
    let k = -d;
    const up0 = V[pbase];
    if (up0 >= 0 && up0 - (k + 1) < m) {
      let xx = up0;
      let y = xx - k;
      while (xx < n && y < m && a[xx] === b[y]) {
        xx++;
        y++;
      }
      V[base] = xx;
      if (xx === n && y === m) return { D: d, kEnd: k };
    } else {
      V[base] = -1;
    }
    // Interior k: both candidates; down is V_{d-1}[k-1] and up V_{d-1}[k+1],
    // read at sliding offsets di and di+2 while the write offset slides by 2.
    let di = 0;
    let wi = 2;
    for (k = -d + 2; k <= d - 2; k += 2, di += 2, wi += 2) {
      const down = V[pbase + di];
      const up = V[pbase + di + 2];
      const canDel = down >= 0 && down < n;
      const canIns = up >= 0 && up - (k + 1) < m;
      if (!canDel && !canIns) {
        V[base + wi] = -1;
        continue;
      }
      // Furthest into the old text; the deletion wins when both reach one point.
      let xx = canDel && canIns ? (down >= up - 1 ? down + 1 : up) : canDel ? down + 1 : up;
      let y = xx - k;
      while (xx < n && y < m && a[xx] === b[y]) {
        xx++;
        y++;
      }
      V[base + wi] = xx;
      if (xx === n && y === m) return { D: d, kEnd: k };
    }
    // k = d: only the deletion candidate (down is V_{d-1}[d-1], at pbase + 2d-2).
    k = d;
    const down = V[pbase + 2 * d - 2];
    if (down >= 0 && down < n) {
      let xx = down + 1;
      let y = xx - k;
      while (xx < n && y < m && a[xx] === b[y]) {
        xx++;
        y++;
      }
      V[base + 2 * d] = xx;
      if (xx === n && y === m) return { D: d, kEnd: k };
    } else {
      V[base + 2 * d] = -1;
    }
  }
  throw new Error('myers: the search ended without reaching both ends');
}

/** Walk the stored rows back from (D, kEnd) to (0, 0) and return the edit runs
 *  [{ kind, count }] in forward order, recomputing each step's choice with the
 *  same rule the forward pass used. */
function backtrack(D, kEnd, n, m) {
  const V = _V;
  const rev = []; // (kind, count) pairs in reverse order
  let d = D;
  let k = kEnd;
  let x = n;
  const push = (kind, count) => {
    if (count <= 0) return;
    const last = rev[rev.length - 1];
    if (last !== undefined && last.kind === kind) last.count += count;
    else rev.push({ kind, count });
  };
  while (d > 0) {
    const pbase = (d - 1) * (d - 1);
    const down = k > -d ? V[pbase + (k - 1) + (d - 1)] : -1;
    const up = k < d ? V[pbase + (k + 1) + (d - 1)] : -1;
    const canDel = down >= 0 && down < n;
    const canIns = up >= 0 && up - (k + 1) < m;
    const del = canDel && canIns ? down >= up - 1 : canDel;
    let xPre;
    let kPrev;
    if (del) {
      xPre = down + 1;
      kPrev = k - 1;
    } else {
      xPre = up;
      kPrev = k + 1;
    }
    push(KEEP, x - xPre); // the snake after this edit, walked backwards
    push(del ? DEL : INS, 1);
    x = del ? down : up;
    d--;
    k = kPrev;
  }
  push(KEEP, x); // the opening snake at d = 0 (x is V[0] now)
  rev.reverse();
  return rev;
}

// ---------------------------------------------------------------- the patch

/** make.fun's own patch of input.old into input.new, as one JSON string. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldText = input.old;
  const newText = input.new;
  if (oldText === newText) {
    // Identical texts are the first line alone.
    let n = 0;
    if (oldText.length > 0) {
      let c = 0;
      let p = -1;
      while ((p = oldText.indexOf('\n', p + 1)) !== -1) c++;
      n = c + (oldText.endsWith('\n') ? 0 : 1);
    }
    return `makefun-diff/1 old=${n} new=${n} hunks=0 deleted=0 inserted=0\n`;
  }

  const mapNL = new Map();
  const mapNoNL = new Map();
  const lines = []; // lines[id]: the line as the patch prints it
  const a = tokenize(oldText, mapNL, mapNoNL, lines);
  const b = tokenize(newText, mapNL, mapNoNL, lines);
  const n = a.length;
  const m = b.length;
  const oldNoNL = oldText.length > 0 && !oldText.endsWith('\n');
  const newNoNL = newText.length > 0 && !newText.endsWith('\n');

  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const n2 = n - prefix - suffix;
  const m2 = m - prefix - suffix;

  let runs;
  if (n2 === 0 && m2 === 0) {
    runs = [];
  } else {
    const { D, kEnd } = myers(a.subarray(prefix, prefix + n2), n2, b.subarray(prefix, prefix + m2), m2);
    runs = backtrack(D, kEnd, n2, m2);
  }
  if (prefix > 0) runs.unshift({ kind: KEEP, count: prefix });
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept
  // lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DEL) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * 3 kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 6) h.push(c);
    else hunks.push([c]);
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  // A line as the patch writes it: its op and the line; a line that ends its text
  // with no newline is written with one and followed by a line "%". Only the last
  // line of a text can lack its newline, so that test is two integer compares.
  const kept = (idx) => {
    const s = lines[a[idx]];
    if (idx === n - 1 && oldNoNL) out.push('=' + s + '\n%\n');
    else out.push('=', s);
  };
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) kept(at);
      for (let i = 0; i < c.dels; i++) {
        const s = lines[a[c.o + i]];
        if (c.o + i === n - 1 && oldNoNL) out.push('-' + s + '\n%\n');
        else out.push('-', s);
      }
      for (let i = 0; i < c.ins; i++) {
        const s = lines[b[c.p + i]];
        if (c.p + i === m - 1 && newNoNL) out.push('+' + s + '\n%\n');
        else out.push('+', s);
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) kept(at);
  }
  return out.join('');
}
