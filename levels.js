'use strict';

// Progressive algebra & balance levels plus pure math / URL helpers.
const LEVELS = Object.freeze([
  // Stage 1: Balance Intuition (add brass weights to make the beam level)
  { id: 'lvl-01', stage: 1, kind: 'balance', lx: 0, ln: 3, rx: 0, rn: 0, target: 3, x: 0 },
  { id: 'lvl-02', stage: 1, kind: 'balance', lx: 0, ln: 2, rx: 0, rn: 7, target: 5, x: 0 },
  { id: 'lvl-03', stage: 1, kind: 'balance', lx: 0, ln: 8, rx: 0, rn: 3, target: 5, x: 0 },

  // Stage 2: Subtract Equally (keep both sides balanced)
  { id: 'lvl-04', stage: 2, kind: 'solve', lx: 1, ln: 2, rx: 0, rn: 5, x: 3 },
  { id: 'lvl-05', stage: 2, kind: 'solve', lx: 1, ln: 3, rx: 0, rn: 7, x: 4 },
  { id: 'lvl-06', stage: 2, kind: 'solve', lx: 1, ln: 5, rx: 0, rn: 12, x: 7 },

  // Stage 3: Split Equally (divide both sides into equal groups)
  { id: 'lvl-07', stage: 3, kind: 'solve', lx: 2, ln: 0, rx: 0, rn: 6, x: 3 },
  { id: 'lvl-08', stage: 3, kind: 'solve', lx: 2, ln: 0, rx: 0, rn: 10, x: 5 },
  { id: 'lvl-09', stage: 3, kind: 'solve', lx: 3, ln: 0, rx: 0, rn: 12, x: 4 },

  // Stage 4: Two-Step & Variables on Both Sides
  { id: 'lvl-10', stage: 4, kind: 'solve', lx: 2, ln: 3, rx: 0, rn: 11, x: 4 },
  { id: 'lvl-11', stage: 4, kind: 'solve', lx: 3, ln: 2, rx: 0, rn: 11, x: 3 },
  { id: 'lvl-12', stage: 4, kind: 'solve', lx: 2, ln: 5, rx: 0, rn: 15, x: 5 },
  { id: 'lvl-13', stage: 4, kind: 'solve', lx: 2, ln: 3, rx: 1, rn: 8, x: 5 },
  { id: 'lvl-14', stage: 4, kind: 'solve', lx: 3, ln: 4, rx: 1, rn: 12, x: 4 }
]);

const WEIGHT_DENOMS = Object.freeze([10, 5, 2, 1]);

function computeTotals(state, xOverride) {
  const xv = Number.isFinite(xOverride) ? xOverride : (Number.isFinite(state.x) ? state.x : 4);
  return {
    left: state.lx * xv + state.ln,
    right: state.rx * xv + state.rn
  };
}

function decomposeWeights(amount) {
  let rem = Math.max(0, Math.round(amount));
  const out = [];
  if (rem === 0) return out;
  // Prefer compact yet countable brass weights: keep 5s, 2s, 1s readable before 10s
  const denoms = rem <= 12 ? [5, 2, 1] : WEIGHT_DENOMS;
  for (const d of denoms) {
    while (rem >= d) {
      out.push(d);
      rem -= d;
    }
  }
  return out;
}

function decomposeWeightsGrouped(amount, groups) {
  if (groups <= 1 || amount % groups !== 0) return decomposeWeights(amount);
  const perGroup = amount / groups;
  const single = decomposeWeights(perGroup);
  const all = [];
  for (let i = 0; i < groups; i++) all.push(...single);
  return all;
}

function canDivideEqually(state, d) {
  if (!Number.isInteger(d) || d < 2 || d > 8) return false;
  if (state.lx === 0 && state.ln === 0 && state.rx === 0 && state.rn === 0) return false;
  return state.lx % d === 0 && state.ln % d === 0 && state.rx % d === 0 && state.rn % d === 0;
}

function applyBothSidesOp(state, op, val) {
  const next = { lx: state.lx, ln: state.ln, rx: state.rx, rn: state.rn, x: state.x };
  if (op === 'sub') {
    const n = Number(val);
    if (!Number.isInteger(n) || n <= 0) return { ok: false, reason: 'invalid' };
    if (next.ln < n) return { ok: false, reason: 'leftTooLow', side: 'left', have: next.ln, need: n };
    if (next.rn < n) return { ok: false, reason: 'rightTooLow', side: 'right', have: next.rn, need: n };
    next.ln -= n;
    next.rn -= n;
    return { ok: true, state: next, delta: { kind: 'sub', val: n } };
  }
  if (op === 'subX') {
    if (next.lx < 1) return { ok: false, reason: 'leftNoX', side: 'left' };
    if (next.rx < 1) return { ok: false, reason: 'rightNoX', side: 'right' };
    next.lx -= 1;
    next.rx -= 1;
    return { ok: true, state: next, delta: { kind: 'subX', val: 1 } };
  }
  if (op === 'add') {
    const n = Number(val);
    if (!Number.isInteger(n) || n <= 0) return { ok: false, reason: 'invalid' };
    if (next.ln + n > 40 || next.rn + n > 40) return { ok: false, reason: 'panFull' };
    next.ln += n;
    next.rn += n;
    return { ok: true, state: next, delta: { kind: 'add', val: n } };
  }
  if (op === 'addX') {
    if (next.lx >= 8 || next.rx >= 8) return { ok: false, reason: 'panFull' };
    next.lx += 1;
    next.rx += 1;
    return { ok: true, state: next, delta: { kind: 'addX', val: 1 } };
  }
  if (op === 'div') {
    const d = Number(val);
    if (!Number.isInteger(d) || d < 2 || d > 8) return { ok: false, reason: 'invalid' };
    if (!canDivideEqually(next, d)) {
      const badTerms = [];
      if (next.lx % d !== 0) badTerms.push(next.lx + 'x');
      if (next.ln % d !== 0) badTerms.push(String(next.ln));
      if (next.rx % d !== 0) badTerms.push(next.rx + 'x');
      if (next.rn % d !== 0) badTerms.push(String(next.rn));
      return { ok: false, reason: 'notDivisible', div: d, bad: badTerms[0] || '' };
    }
    next.lx /= d;
    next.ln /= d;
    next.rx /= d;
    next.rn /= d;
    return { ok: true, state: next, delta: { kind: 'div', val: d } };
  }
  return { ok: false, reason: 'invalid' };
}

function solveState(state, kind) {
  const totals = computeTotals(state, state.x);
  if (totals.left !== totals.right) return false;
  if (kind === 'balance') {
    return totals.left > 0;
  }
  const leftSolved = state.lx === 1 && state.ln === 0 && state.rx === 0 && state.rn > 0;
  const rightSolved = state.rx === 1 && state.rn === 0 && state.lx === 0 && state.ln > 0;
  return leftSolved || rightSolved;
}

function getSolvedValue(state) {
  if (state.lx === 1 && state.ln === 0 && state.rx === 0) return state.rn;
  if (state.rx === 1 && state.rn === 0 && state.lx === 0) return state.ln;
  return null;
}

function formatSide(xCount, num) {
  const parts = [];
  if (xCount === 1) parts.push('x');
  else if (xCount > 1) parts.push(xCount + 'x');
  if (num > 0 || parts.length === 0) parts.push(String(num));
  return parts.join(' + ');
}

function formatEquation(state, xVal) {
  const totals = computeTotals(state, xVal);
  const diff = totals.left - totals.right;
  return {
    leftText: formatSide(state.lx, state.ln),
    rightText: formatSide(state.rx, state.rn),
    op: diff === 0 ? '=' : (diff > 0 ? '>' : '<'),
    diff,
    leftTotal: totals.left,
    rightTotal: totals.right,
    solvedValue: solveState(state, 'solve') ? getSolvedValue(state) : null
  };
}

function suggestHint(state, kind) {
  if (kind === 'balance') {
    const { left, right } = computeTotals(state, state.x);
    const diff = right - left;
    if (diff === 0) return null;
    const absDiff = Math.abs(diff);
    const side = diff > 0 ? 'left' : 'right';
    const w = WEIGHT_DENOMS.find(d => d <= absDiff) || 1;
    return { op: 'addSide', side, val: w };
  }
  if (solveState(state, 'solve')) return null;
  if (state.lx > 0 && state.rx > 0) return { op: 'subX', val: 1 };
  const xSideNum = state.lx > 0 ? state.ln : state.rn;
  if (xSideNum > 0) {
    const fit = Math.min(state.ln, state.rn);
    const w = [5, 2, 1].find(d => d <= fit) || 1;
    return { op: 'sub', val: w };
  }
  const coef = Math.max(state.lx, state.rx);
  if (coef > 1) {
    for (const d of [2, 3, 4, 5, 6, 7, 8]) {
      if (canDivideEqually(state, d)) return { op: 'div', val: d };
    }
  }
  return null;
}

function solveExactX(lx, ln, rx, rn) {
  const dx = lx - rx;
  const dn = rn - ln;
  if (dx === 0) return null;
  if (dn % dx !== 0) return null;
  const x = dn / dx;
  if (!Number.isInteger(x) || x < 1 || x > 20) return null;
  return x;
}

function buildLevelHash(index) {
  const safe = Math.max(0, Math.min(LEVELS.length - 1, Math.round(index)));
  return '#level=' + (safe + 1);
}

function buildPuzzleHash(state) {
  const lx = Math.max(0, Math.min(8, Math.round(state.lx)));
  const ln = Math.max(0, Math.min(40, Math.round(state.ln)));
  const rx = Math.max(0, Math.min(8, Math.round(state.rx)));
  const rn = Math.max(0, Math.min(40, Math.round(state.rn)));
  const x = Math.max(1, Math.min(20, Math.round(state.x || 4)));
  return '#mode=custom&lx=' + lx + '&ln=' + ln + '&rx=' + rx + '&rn=' + rn + '&x=' + x;
}

function parsePuzzleHash(hash) {
  if (!hash || typeof hash !== 'string') return null;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  if (params.has('level')) {
    const n = Number(params.get('level'));
    if (Number.isInteger(n) && n >= 1 && n <= LEVELS.length) {
      return { mode: 'level', levelIndex: n - 1 };
    }
    return null;
  }
  if (params.get('mode') === 'custom') {
    const lx = Number(params.get('lx'));
    const ln = Number(params.get('ln'));
    const rx = Number(params.get('rx'));
    const rn = Number(params.get('rn'));
    const xRaw = params.has('x') ? Number(params.get('x')) : NaN;
    if (![lx, ln, rx, rn].every(Number.isInteger)) return null;
    if (lx < 0 || lx > 8 || rx < 0 || rx > 8 || ln < 0 || ln > 40 || rn < 0 || rn > 40) return null;
    const solved = solveExactX(lx, ln, rx, rn);
    if (solved === null) {
      if (Number.isInteger(xRaw) && xRaw >= 1 && xRaw <= 20 && lx * xRaw + ln === rx * xRaw + rn && lx !== rx) {
        return { mode: 'custom', lx, ln, rx, rn, x: xRaw };
      }
      return null;
    }
    return { mode: 'custom', lx, ln, rx, rn, x: solved };
  }
  return null;
}

if (typeof module !== 'undefined') {
  module.exports = {
    LEVELS,
    WEIGHT_DENOMS,
    computeTotals,
    decomposeWeights,
    decomposeWeightsGrouped,
    canDivideEqually,
    applyBothSidesOp,
    solveState,
    getSolvedValue,
    formatSide,
    formatEquation,
    suggestHint,
    solveExactX,
    buildLevelHash,
    buildPuzzleHash,
    parsePuzzleHash
  };
}
