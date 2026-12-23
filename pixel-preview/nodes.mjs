// Night Rift passive-node PURE PROTOTYPE (illustrative only, not integrated).
// - No I/O, no network, no server payload: resolve() returns local modifiers only.
// - Mirrored 1:1 by Nodes.cs (declarative rows are cross-checked by test.mjs).
// - All values are integer "points" (percent points / flat HP), additive, per named target stat.
//   There is intentionally NO global damage / global cooldown stat.
// Notes (not enforced here, for eventual integration only):
//   - riftTravel scales travel distance only: 2.6 baseline cap * (1 + 8/100) = 2.808 max range.
//     Strike radius and cooldowns are unchanged.
//   - blockPP adds guard percentage points; final ordinary guard cap stays 95% once integrated.
//   - Saved `nodes` field: absence is represented here as `undefined` (JS) / `null` (C#).
//     A supplied JSON `null` is INVALID (JS: 'malformed'). C# cannot tell the two apart with a
//     plain string, so the enclosing save wrapper/envelope MUST separate "field missing" (pass
//     null / undefined) from "field present but null or non-string" (reject before calling
//     Resolve). No representation change in this prototype.
//   - Serialized text is bounded: > MAX_CANONICAL_LENGTH (512) UTF-16 code units -> 'malformed'.

const deepFreeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 100;
export const POINTS_PER_LEVELS = 5;
export const BUDGET_MAX = 20;
export const MAX_NODES = 18;
export const MAX_CANONICAL_LENGTH = 512;
export const MODES = deepFreeze(['pve', 'pvp']);
export const WEAPONS = deepFreeze(['gun', 'sword']);
export const LETTERS = deepFreeze(['A', 'B', 'C', 'D', 'E', 'F']);

// Graph shared by every branch (branch total cost 8, board 24 > budget cap 20).
// D needs A and (B or C); E needs A,B,C,D; F (major) needs A,B,C,D,E.
// Encoded as: allOf = required letters, anyOf = at least one of (empty = none).
export const GRAPH = deepFreeze({
  A: { cost: 1, allOf: [], anyOf: [] },
  B: { cost: 1, allOf: ['A'], anyOf: [] },
  C: { cost: 1, allOf: ['A'], anyOf: [] },
  D: { cost: 1, allOf: ['A'], anyOf: ['B', 'C'] },
  E: { cost: 1, allOf: ['A', 'B', 'C', 'D'], anyOf: [] },
  F: { cost: 3, allOf: ['A', 'B', 'C', 'D', 'E'], anyOf: [] },
});

// Post-sum hard caps (applied once, after additive summation).
export const CAPS = deepFreeze({ hpFlat: 8, rollCooldownReduction: 8 });

// Declarative rows: [weapon, branch, letter, [[stat, points], ...]]
export const ROWS = deepFreeze([
  ['sword', 'destruction', 'A', [['riftDamage', 3]]],
  ['sword', 'destruction', 'B', [['riftDamage', 4]]],
  ['sword', 'destruction', 'C', [['leapDamage', 4]]],
  ['sword', 'destruction', 'D', [['leapDamage', 3]]],
  ['sword', 'destruction', 'E', [['riftDamage', 2], ['leapDamage', 2]]],
  ['sword', 'destruction', 'F', [['riftDamage', 3], ['leapDamage', 3]]],
  ['sword', 'frenzy', 'A', [['whirlDamage', 3]]],
  ['sword', 'frenzy', 'B', [['whirlDamage', 4]]],
  ['sword', 'frenzy', 'C', [['riftTravel', 3]]],
  ['sword', 'frenzy', 'D', [['whirlDamage', 3]]],
  ['sword', 'frenzy', 'E', [['riftTravel', 2]]],
  ['sword', 'frenzy', 'F', [['riftTravel', 3]]],
  ['sword', 'ward', 'A', [['hpFlat', 2]]],
  ['sword', 'ward', 'B', [['hpFlat', 2]]],
  ['sword', 'ward', 'C', [['blockPP', 3]]],
  ['sword', 'ward', 'D', [['riposteDamage', 5]]],
  ['sword', 'ward', 'E', [['hpFlat', 2]]],
  ['sword', 'ward', 'F', [['hpFlat', 2]]],
  ['gun', 'burst', 'A', [['rapidDamage', 3]]],
  ['gun', 'burst', 'B', [['rapidDamage', 4]]],
  ['gun', 'burst', 'C', [['breakDamage', 4]]],
  ['gun', 'burst', 'D', [['breakDamage', 3]]],
  ['gun', 'burst', 'E', [['rapidDamage', 2], ['breakDamage', 2]]],
  ['gun', 'burst', 'F', [['rapidDamage', 3], ['breakDamage', 3]]],
  ['gun', 'pierce', 'A', [['pierceDamage', 3]]],
  ['gun', 'pierce', 'B', [['pierceDamage', 4]]],
  ['gun', 'pierce', 'C', [['pierceDamage', 3]]],
  ['gun', 'pierce', 'D', [['pierceDamage', 2]]],
  ['gun', 'pierce', 'E', [['pierceDamage', 2]]],
  ['gun', 'pierce', 'F', [['pierceDamage', 3]]],
  ['gun', 'survival', 'A', [['hpFlat', 2]]],
  ['gun', 'survival', 'B', [['hpFlat', 2]]],
  ['gun', 'survival', 'C', [['hpFlat', 2]]],
  ['gun', 'survival', 'D', [['hpFlat', 1]]],
  ['gun', 'survival', 'E', [['hpFlat', 1]]],
  ['gun', 'survival', 'F', [['rollCooldownReduction', 8]]],
]);

export const nodeId = (weapon, branch, letter) => `${weapon}-${branch}-${letter}`;

const ordinal = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // UTF-16 code unit order == C# CompareOrdinal for ASCII

export const NODES = deepFreeze(
  ROWS.map(([weapon, branch, letter, effects]) => ({
    id: nodeId(weapon, branch, letter),
    weapon,
    branch,
    letter,
    cost: GRAPH[letter].cost,
    requires: GRAPH[letter].allOf.map((l) => nodeId(weapon, branch, l)),
    requiresAnyOf: GRAPH[letter].anyOf.map((l) => nodeId(weapon, branch, l)),
    effects: effects.map(([stat, points]) => [stat, points]),
  })).sort((a, b) => ordinal(a.id, b.id)),
);

export const NODE_BY_ID = deepFreeze(Object.fromEntries(NODES.map((n) => [n.id, n])));

export const nodesForWeapon = (weapon) => NODES.filter((n) => n.weapon === weapon);

export function budgetForLevel(level) {
  if (!Number.isInteger(level) || level < LEVEL_MIN || level > LEVEL_MAX) return -1;
  return Math.min(BUDGET_MAX, Math.floor(level / POINTS_PER_LEVELS));
}

// Strict canonical form: ["id","id",...] compact, no whitespace, ids [A-Za-z0-9-]+,
// unique and strictly ascending (ordinal), length <= MAX_CANONICAL_LENGTH. Anything else -> null.
export function parseCanonical(text) {
  if (typeof text !== 'string') return null;
  const n = text.length;
  if (n > MAX_CANONICAL_LENGTH) return null; // bounded before any scanning
  if (n < 2 || text[0] !== '[' || text[n - 1] !== ']') return null;
  const ids = [];
  let i = 1;
  if (i === n - 1) return ids;
  for (;;) {
    if (text[i] !== '"') return null;
    i++;
    const start = i;
    while (i < n - 1 && /[A-Za-z0-9-]/.test(text[i])) i++;
    if (i === start || text[i] !== '"') return null;
    const id = text.slice(start, i);
    if (ids.length > 0 && ordinal(ids[ids.length - 1], id) >= 0) return null; // dup or misordered
    ids.push(id);
    if (ids.length > MAX_NODES) return null;
    i++;
    if (i === n - 1) return ids;
    if (text[i] !== ',') return null;
    i++;
  }
}

export const serializeCanonical = (ids) =>
  '[' + [...ids].sort(ordinal).map((id) => `"${id}"`).join(',') + ']';

// Legal iff every selected node has its prerequisites inside the selection.
function pathError(idSet) {
  for (const id of idSet) {
    const node = NODE_BY_ID[id];
    if (!node.requires.every((r) => idSet.has(r))) return 'path';
    if (node.requiresAnyOf.length > 0 && !node.requiresAnyOf.some((r) => idSet.has(r))) return 'path';
  }
  return null;
}

export function computeModifiers(ids) {
  const sums = new Map();
  for (const id of ids) {
    for (const [stat, pts] of NODE_BY_ID[id].effects) sums.set(stat, (sums.get(stat) ?? 0) + pts);
  }
  const out = [];
  for (const stat of [...sums.keys()].sort(ordinal)) {
    const cap = Object.prototype.hasOwnProperty.call(CAPS, stat) ? CAPS[stat] : Infinity;
    out.push([stat, Math.min(cap, sums.get(stat))]);
  }
  return deepFreeze(out);
}

const fail = (error) => deepFreeze({ ok: false, error, nodes: [], spent: 0, budget: 0, modifiers: [] });

// input: { weapon, level, mode, nodes } where nodes is the canonical string,
// or undefined for an absent optional legacy field (=> empty selection).
// A supplied bare null (or any non-string) is invalid -> 'malformed' (PvE).
export function resolve(input) {
  if (input === null || typeof input !== 'object') return fail('input');
  const { weapon, level, mode, nodes } = input;
  if (!MODES.includes(mode)) return fail('mode');
  if (!WEAPONS.includes(weapon)) return fail('weapon');
  const budget = budgetForLevel(level);
  if (budget < 0) return fail('level');
  if (mode === 'pvp') {
    // PvP: nodes ignored entirely, no modifiers.
    return deepFreeze({ ok: true, error: null, nodes: [], spent: 0, budget, modifiers: [] });
  }
  let ids;
  if (nodes === undefined) ids = [];
  else {
    ids = parseCanonical(nodes);
    if (ids === null) return fail('malformed');
  }
  let spent = 0;
  for (const id of ids) {
    const node = Object.prototype.hasOwnProperty.call(NODE_BY_ID, id) ? NODE_BY_ID[id] : null;
    if (node === null) return fail('unknown');
    if (node.weapon !== weapon) return fail('crossWeapon');
    spent += node.cost;
  }
  if (pathError(new Set(ids)) !== null) return fail('path');
  if (spent > budget) return fail('overspend');
  return deepFreeze({ ok: true, error: null, nodes: [...ids], spent, budget, modifiers: computeModifiers(ids) });
}
