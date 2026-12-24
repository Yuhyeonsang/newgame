// Night Rift growth PvP — 0.1.42 browser protocol (standalone static module: no imports, no server code, no I/O).
// Wire: `night-rift-growth-v3` ONLY (0.1.42 균열참: 1.3..2.6 u dashes, 1.9 capsule, press-reserved second dash; distinct
// /growth/v3/ticket + /growth/v3/ws routes). This client never negotiates the legacy v1 / v2 cohorts: a v1 or v2 echo, frame or
// DTO is a protocol error (refresh-required, fail closed). Strict, bounded validation of server frames (mirror of growth-c1/protocol.mjs parseFrame plus
// browser-side unit checks) and the sanitized C2 snapshot mapping (world units / .038 -> existing v4 arena pixels).
// The practice v4 module (../pvp-unity/protocol.mjs) is untouched; nothing here is shared with it at runtime.

/** Production safety flag: growth stays disabled until the C2 native build consumes ForestGrowth*. Tests inject their own. */
export const GROWTH_ENABLED = true;
export const GROWTH_PROTOCOL = 'night-rift-growth-v3';
export const FRAME_VERSION = 3;
// Existing v4 production Worker origin, used as a constant only (C1 performs no real network; tests mock fetch + sockets).
export const WORKER_ORIGIN = 'https://night-rift-pvp-alpha.dbgustkd9425.workers.dev';
export const PAGES_ORIGIN = 'https://yuhyeonsang.github.io';
export const TICKET_URL = WORKER_ORIGIN + '/growth/v3/ticket';
export const WS_URL = 'wss://' + WORKER_ORIGIN.slice(8) + '/growth/v3/ws';
export const TICKET_PREFIX = 't.';
export const TICKET_RE = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;      // B1: 32 random bytes, canonical unpadded base64url
export const TICKET_TTL_MAX_S = 120;
export const MAX_SERVER_FRAME = 16384;                                   // same receive bound as the v4 browser client
export const MAX_CLIENT_FRAME = 512;

// ---- static rule tables (asserted equal to growth-c1/rules.mjs + pinned F in tests) ---------------------------------------
export const PX = 0.038;                                                 // world units per v4 arena pixel
export const ARENA_PX = Object.freeze({w: 720, h: 450});
export const FIGHTER_PX = Object.freeze({x: Object.freeze([19, 701]), y: Object.freeze([19, 431])});
export const KIT = Object.freeze({
  sword: Object.freeze(['rift_cleave', 'star_fall', 'whirl_cut', 'guard_stance']),
  gun: Object.freeze(['break_shot', 'rapid_fire', 'pierce_shot', 'emergency_roll']),
});
export const HOLD = Object.freeze({rift_cleave: 'range', star_fall: 'range', break_shot: 'shot', rapid_fire: 'shot', pierce_shot: 'shot'});
export const LOCK = Object.freeze({rift_cleave: 480, star_fall: 780, whirl_cut: 1200, break_shot: 480, rapid_fire: 650, pierce_shot: 580,
  guard_stance: 620, emergency_roll: 420});
// Moving skills: |move| in world units and the dash window (ms after cast). 'range' holds scale travel 50%..100%.
// 0.1.42 v3: 균열참 travels 1.3 (tap) .. 2.6 u per dash, travel 80..320 ms (server rules RIFT3); the others are the unchanged v1 values.
export const DASH = Object.freeze({rift_cleave: Object.freeze({move: 2.6, from: 80, to: 320}), star_fall: Object.freeze({move: 4, from: 180, to: 520}),
  break_shot: Object.freeze({move: 2.2, from: 50, to: 220}), emergency_roll: Object.freeze({move: 2.4, from: 20, to: 220})});
export const WINDUP = Object.freeze({sword: 150, gun: 100});
export const TIMING = Object.freeze({matchMs: 75000, counterMs: 150, mobilityMs: 1500, readyMax: 750, cdMax: 12000, fxAge: 600,
  queueMs: 60000, hostMs: 300000, statusMax: 60000, maxHpMin: 20, leaseMs: 1200, holdMs: 1750});
const SHOT_IDS = ['break_shot', 'rapid_fire', 'pierce_shot'];
const FX_TYPES = ['cast', 'strike', 'hit', 'swing', 'block', 'perfect', 'counter', 'riposte', 'stun'];
const MAX_REACH = {range: 4, shot: 12};
const W = 27.36, H = 17.1;

// ---- primitives ------------------------------------------------------------------------------------------------------------
const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
export const exactKeys = (o, keys) => plain(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const ang = v => num(v, -3.142, 3.142);
const milli = v => num(v, 0, 1e6) && Math.abs(Math.round(v * 1000) - v * 1000) < 1e-6;
const travel = (id, ms) => DASH[id].move * (HOLD[id] === 'range' ? 0.5 + 0.5 * Math.max(0, Math.min(1, (ms - 120) / 380)) : 1);
export const validCode = v => typeof v === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(v);
export const validTicket = v => typeof v === 'string' && TICKET_RE.test(v);
const validLoadout = (kind, l) => Array.isArray(l) && l.length === 4 && l.every((id, i) => id === null || (KIT[kind].includes(id) && l.indexOf(id) === i));

// ---- strict server frame validator ------------------------------------------------------------------------------------------
const BASE = ['v', 'n', 'state', 'code', 'result', 'error', 'warn'];
const EXTRA = {queue: ['left'], host: ['left'], fight: ['left', 'me', 'players', 'shots'], done: ['reason', 'frac'], expired: [], closed: []};
const ERRORS = [null, 'full', 'unavailable', 'rate', 'cancel'];
const PLAYER = ['kind', 'level', 'rank', 'mask', 'hp', 'maxHp', 'x', 'y', 'face', 'aim', 'cap', 'stun', 'stunCd', 'lock', 'guard',
  'perfect', 'riposte', 'mana', 'special', 'charge', 'loadout', 'cd', 'fx', 'vis'];
// World position inside the fighter box once converted to pixels (r3 rounding: <= .0005 u = .013 px).
const inFighter = (x, y) => num(x, 0, W) && num(y, 0, H) && x / PX >= FIGHTER_PX.x[0] - 0.02 && x / PX <= FIGHTER_PX.x[1] + 0.02 &&
  y / PX >= FIGHTER_PX.y[0] - 0.02 && y / PX <= FIGHTER_PX.y[1] + 0.02;

function preview(p, c) {
  if (!exactKeys(c, ['kind', 'slot', 'ms', 'angle', 'fromX', 'fromY', 'x', 'y']) || !int(c.slot, 1, 4) || !int(c.ms, 0, 500) || !ang(c.angle)) return false;
  const id = p.loadout[c.slot - 1];
  if (!id || !HOLD[id] || c.kind !== HOLD[id]) return false;
  if (![c.fromX, c.x].every(v => num(v, 0, W)) || ![c.fromY, c.y].every(v => num(v, 0, H))) return false;
  if (!inFighter(c.fromX, c.fromY) || (c.kind === 'range' && !inFighter(c.x, c.y))) return false;
  const back = DASH[id]?.move ?? 0, eps = 0.002;
  if (c.kind === 'range' && (c.fromX !== p.x || c.fromY !== p.y)) return false;
  if (c.kind === 'shot' && Math.hypot(c.fromX - p.x, c.fromY - p.y) > back + eps) return false;
  return Math.hypot(c.x - c.fromX, c.y - c.fromY) <= MAX_REACH[c.kind] + eps;
}
function dashOk(id, d) {
  if (!DASH[id]) return d === null;
  if (!exactKeys(d, ['angle', 'dist', 'from', 'to']) || !ang(d.angle) || d.from !== DASH[id].from || d.to !== DASH[id].to) return false;
  return num(d.dist, travel(id, 0) - 0.0005, travel(id, 500) + 0.0005);
}
/**
 * v3 chain: null | {slot, dash 1|2, open 0..1200 (ms left to PRESS dash 2), hold 0..1750 (ms left of the reserved aim),
 * buffered}; rift slot only; open and hold exclusive, dash 1 only, never while a rift dash runs; cooldown held. With neither,
 * the chain's own dash is running (rift effect on that slot, same dash number). Mirrors worker growth-042 parseFrame.
 */
function chainOk(p, v) {
  const c = v.chain;
  if (c === null) return true;
  if (!exactKeys(c, ['slot', 'dash', 'open', 'hold', 'buffered']) || !int(c.slot, 1, 4) || p.loadout[c.slot - 1] !== 'rift_cleave' ||
      !int(c.dash, 1, 2) || !int(c.open, 0, TIMING.leaseMs) || !int(c.hold, 0, TIMING.holdMs) || typeof c.buffered !== 'boolean') return false;
  if ((c.open > 0 && c.hold > 0) || (c.buffered && c.hold === 0)) return false;
  if ((c.open > 0 || c.hold > 0) && (c.dash !== 1 || (v.effect && v.effect.id === 'rift_cleave'))) return false;
  if (c.open === 0 && c.hold === 0 && !(v.effect && v.effect.id === 'rift_cleave' && v.effect.slot === c.slot && v.effect.n === c.dash)) return false;
  return p.cd[c.slot - 1] > 0;
}
function visual(p, v) {
  if (!exactKeys(v, ['effect', 'wind', 'contact', 'ready', 'counter', 'mobility', 'chain']) || !chainOk(p, v)) return false;
  const e = v.effect, w = v.wind, c = v.contact, k = v.counter;
  if (e !== null && (!exactKeys(e, ['id', 'slot', 'angle', 'elapsed', 'left', 'dash', 'n']) || !int(e.slot, 1, 4) || p.loadout[e.slot - 1] !== e.id ||
    (e.id === 'rift_cleave' ? !int(e.n, 1, 2) : e.n !== 0) ||
    e.id === 'guard_stance' || !ang(e.angle) || !int(e.left, 1, LOCK[e.id]) || e.elapsed !== LOCK[e.id] - e.left || !(p.cd[e.slot - 1] > 0) ||
    !dashOk(e.id, e.dash))) return false;
  if (w !== null && (!exactKeys(w, ['angle', 'elapsed', 'left']) || !ang(w.angle) || !int(w.left, 1, WINDUP[p.kind]) ||
    w.elapsed !== WINDUP[p.kind] - w.left)) return false;
  if (c !== null && (!exactKeys(c, ['angle', 'age', 'special']) || !ang(c.angle) || !int(c.age, 0, TIMING.fxAge - 1) || typeof c.special !== 'boolean')) return false;
  if (k !== null && (!exactKeys(k, ['angle', 'left']) || !ang(k.angle) || !int(k.left, 1, TIMING.counterMs) || !p.loadout.includes('guard_stance'))) return false;
  return int(v.ready, 0, TIMING.readyMax) && int(v.mobility, 0, p.kind === 'gun' ? TIMING.mobilityMs : 0) && (!e || !w) && (!k || (!e && !w));
}
function player(p) {
  if (!exactKeys(p, PLAYER) || !['sword', 'gun'].includes(p.kind) || !int(p.level, 1, 100) || !int(p.rank, 0, 10) || !int(p.mask, 0, 7)) return false;
  if (!milli(p.maxHp) || p.maxHp < TIMING.maxHpMin || !milli(p.hp) || p.hp > p.maxHp) return false;
  if (!inFighter(p.x, p.y) || !ang(p.face) || !ang(p.aim) || !num(p.cap, 0, 10)) return false;
  if (![p.stun, p.stunCd, p.lock, p.guard, p.perfect, p.riposte, p.special].every(v => int(v, 0, TIMING.statusMax)) || !int(p.mana, 0, 599)) return false;
  if (!validLoadout(p.kind, p.loadout)) return false;
  if (!Array.isArray(p.cd) || p.cd.length !== 4 || !p.cd.every((v, i) => int(v, 0, TIMING.cdMax) && (p.loadout[i] !== null || v === 0))) return false;
  if (p.charge !== null && !preview(p, p.charge)) return false;
  if (!visual(p, p.vis)) return false;
  return Array.isArray(p.fx) && p.fx.length <= 16 && p.fx.every(e => exactKeys(e, ['n', 'age', 'id', 'type', 'angle', 'x', 'y']) &&
    int(e.n, 1, Number.MAX_SAFE_INTEGER) && int(e.age, 0, TIMING.fxAge - 1) && typeof e.id === 'string' && e.id.length <= 16 &&
    FX_TYPES.includes(e.type) && ang(e.angle) && inFighter(e.x, e.y));
}
const shot = s => exactKeys(s, ['i', 'id', 'x', 'y', 'dx', 'dy', 'special', 'left']) && int(s.i, 0, 1) &&
  (s.id === null || SHOT_IDS.includes(s.id)) && num(s.x, 0, W) && num(s.y, 0, H) && num(s.dx, -1, 1) && num(s.dy, -1, 1) &&
  typeof s.special === 'boolean' && (!s.special || s.id === null) && num(s.left, 0, 12);

/** Strict, bounded validator of one raw server frame string. Returns the frame object, or null (caller fails closed). */
export function parseServerFrame(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_SERVER_FRAME) return null;
  let f;
  try { f = JSON.parse(raw); } catch { return null; }
  if (!plain(f) || !Object.hasOwn(EXTRA, f.state) || !exactKeys(f, [...BASE, ...EXTRA[f.state]])) return null;
  if (f.v !== FRAME_VERSION || typeof f.n !== 'string' || !/^[0-9a-f-]{36}$/.test(f.n) || ![null, 'disparity'].includes(f.warn)) return null;
  if (!ERRORS.includes(f.error) || (f.state !== 'closed' && f.error !== null)) return null;
  if (f.state !== 'done' ? f.result !== null : !['win', 'loss', 'draw', 'void'].includes(f.result)) return null;
  if (f.state === 'host' ? !validCode(f.code) : f.code !== null) return null;
  switch (f.state) {
    case 'queue': return int(f.left, 0, TIMING.queueMs) ? f : null;
    case 'host': return int(f.left, 0, TIMING.hostMs) ? f : null;
    case 'fight': return int(f.left, 0, TIMING.matchMs) && int(f.me, 0, 1) && Array.isArray(f.players) && f.players.length === 2 &&
      f.players.every(player) && Array.isArray(f.shots) && f.shots.length <= 64 && f.shots.every(shot) &&
      f.shots.every(s => f.players[s.i].kind === 'gun' && (s.id === null || f.players[s.i].loadout.includes(s.id))) ? f : null;
    case 'done': {
      const reasons = {void: ['void'], draw: ['ko', 'timeout'], win: ['ko', 'timeout'], loss: ['ko', 'timeout']};
      if (!reasons[f.result].includes(f.reason)) return null;
      if (f.reason === 'void') return f.frac === null ? f : null;
      return Array.isArray(f.frac) && f.frac.length === 2 && f.frac.every(v => num(v, 0, 1)) ? f : null;
    }
    default: return f;
  }
}

// ---- C2 snapshot mapping ----------------------------------------------------------------------------------------------------
/** World units -> v4 arena pixels (3 decimals). Fighter-anchored values are clamped into [19,701] x [19,431] (validated within .02). */
const pxr = v => Math.round(v / PX * 1000) / 1000;
const fx = v => Math.min(FIGHTER_PX.x[1], Math.max(FIGHTER_PX.x[0], pxr(v)));
const fy = v => Math.min(FIGHTER_PX.y[1], Math.max(FIGHTER_PX.y[0], pxr(v)));
const ax = v => Math.min(ARENA_PX.w, Math.max(0, pxr(v)));
const ay = v => Math.min(ARENA_PX.h, Math.max(0, pxr(v)));
const effectOut = e => e && {id: e.id, slot: e.slot, angle: e.angle, elapsed: e.elapsed, left: e.left,
  dash: e.dash && {angle: e.dash.angle, dist: pxr(e.dash.dist), from: e.dash.from, to: e.dash.to}, n: e.n};
function playerOut(p) {
  const c = p.charge;
  return {
    kind: p.kind, level: p.level, rank: p.rank, mask: p.mask, hp: p.hp, maxHp: p.maxHp, x: fx(p.x), y: fy(p.y), face: p.face, aim: p.aim,
    stun: p.stun, stunCd: p.stunCd, lock: p.lock, guard: p.guard, perfect: p.perfect, riposte: p.riposte, mana: p.mana, special: p.special,
    charge: c && {kind: c.kind, slot: c.slot, ms: c.ms, angle: c.angle, fromX: fx(c.fromX), fromY: fy(c.fromY),
      x: c.kind === 'range' ? fx(c.x) : ax(c.x), y: c.kind === 'range' ? fy(c.y) : ay(c.y)},
    loadout: [...p.loadout], cd: [...p.cd],
    fx: p.fx.map(e => ({n: e.n, age: e.age, id: e.id, type: e.type, angle: e.angle, x: fx(e.x), y: fy(e.y)})),
    vis: {effect: effectOut(p.vis.effect), wind: p.vis.wind && {...p.vis.wind}, contact: p.vis.contact && {...p.vis.contact},
      ready: p.vis.ready, counter: p.vis.counter && {...p.vis.counter}, mobility: p.vis.mobility, chain: p.vis.chain && {...p.vis.chain}},
  };
}
/**
 * Sanitized C2 snapshot of a validated server frame (fresh object; no frame nonce, no ticket, no identity).
 *  fight:   {mode:'growth', v:3, state:'fight', left, me, warn, players:[P, P], shots:[S]}   (P.vis.chain: v3 chain + hold state)
 *  queue:   {mode, v, state:'queue', left}       host: {mode, v, state:'host', left, code}
 *  done:    {mode, v, state:'done', result, reason, frac}   expired: {mode, v, state:'expired'}   closed: {mode, v, state:'closed', error}
 */
export function toSnapshot(f) {
  const head = {mode: 'growth', v: FRAME_VERSION, state: f.state};
  switch (f.state) {
    case 'fight': return {...head, left: f.left, me: f.me, warn: f.warn, players: f.players.map(playerOut),
      shots: f.shots.map(s => ({i: s.i, id: s.id, x: ax(s.x), y: ay(s.y), dx: s.dx, dy: s.dy, special: s.special, left: pxr(s.left)}))};
    case 'queue': return {...head, left: f.left};
    case 'host': return {...head, left: f.left, code: f.code};
    case 'done': return {...head, result: f.result, reason: f.reason, frac: f.frac && [...f.frac]};
    case 'closed': return {...head, error: f.error};
    default: return head;
  }
}
/** Local (client-generated) states handed to the native renderer as {mode:'growth', v:3, state}. */
export const LOCAL_STATES = Object.freeze(['connecting', 'offline', 'disabled', 'left', 'cancelled', 'ticket-expired', 'mismatch', 'protocol']);
export const localSnapshot = state => ({mode: 'growth', v: FRAME_VERSION, state});

// ---- expected identity (verification only; the server never receives it) -------------------------------------------------
const PART_OF_BASE = Object.freeze({pants_leather: 1, shoes_leather: 2, torso_leather: 4});
/**
 * What the B1 server will derive for the selected character of a decoded save `state` (F.decode shape), using the page's own
 * forest.js functions F = {slotOf, kindOf, baseOf, snapshot, validLayout, skillAllowed}. Returns a frozen
 * {kind, level, mask, slots, loadout} or null. Used ONLY to verify the server's frames (fail closed on mismatch).
 */
export function expectedGrowth(F, state, characterId) {
  try {
    const c = state?.roster?.characters?.find(x => x.characterId === characterId);
    if (!c || state.roster.selectedId !== characterId || !Number.isInteger(c.level)) return null;
    const weaponId = c.equipped.find(id => F.slotOf(id) === 'weapon');
    const job = weaponId === undefined ? undefined : F.kindOf(weaponId);
    if (job !== 'greatsword' && job !== 'gun') return null;
    const kind = job === 'gun' ? 'gun' : 'sword';
    let mask = 0;
    for (const id of c.equipped) mask |= PART_OF_BASE[F.baseOf(id)] ?? 0;
    const saved = F.snapshot(state, characterId)[kind === 'gun' ? 'pvpGun' : 'pvpSword'];
    const layout = saved === '' ? '1234' : saved;
    if (typeof layout !== 'string' || !/^[0-4]{4}$/.test(layout) || !F.validLayout(layout)) return null;
    const slots = [...layout].map(d => F.skillAllowed(job, 'pve', c.level, d) ? d : '0').join('');
    const loadout = Object.freeze([...slots].map(d => d === '0' ? null : KIT[kind][Number(d) - 1]));
    return Object.freeze({kind, level: c.level, mask, slots, loadout});
  } catch { return null; }
}
export const validExpected = e => exactKeys(e, ['kind', 'level', 'mask', 'slots', 'loadout']) && ['sword', 'gun'].includes(e.kind) &&
  int(e.level, 1, 100) && int(e.mask, 0, 7) && typeof e.slots === 'string' && /^[0-4]{4}$/.test(e.slots) && validLoadout(e.kind, e.loadout) &&
  e.loadout.every((id, i) => (id === null) === (e.slots[i] === '0') && (id === null || KIT[e.kind][Number(e.slots[i]) - 1] === id));

// ---- ticket request / reply (POST /growth/v3/ticket; same body and replies as the B1 ticket route) --------------------------------------------------------------------------
const CHARACTER_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
/** Exact B1 body {op, characterId, expectedRevision[, code only for join]} — never stats, kind, gear or slots. */
export function ticketBody(op, characterId, expectedRevision, code) {
  if (!['quick', 'create', 'join'].includes(op) || typeof characterId !== 'string' || !CHARACTER_ID_RE.test(characterId) ||
      !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) return null;
  if (op === 'join') return validCode(code) ? {op, characterId, expectedRevision, code} : null;
  return code === undefined ? {op, characterId, expectedRevision} : null;
}
export const SERVER_ERRORS = Object.freeze(['method', 'origin', 'content-type', 'body', 'request', 'auth', 'save-unauthorized', 'no-save',
  'stale', 'not-selected', 'normalized', 'schema', 'weapon', 'busy', 'save-invalid', 'stats', 'rate', 'owner-rate', 'daily', 'full',
  'upstream', 'timeout', 'internal']);
/** Parse the ticket reply text: {ok:true, ticket, ttlMs} for an exact 200 {ticket, expiresIn}, else {ok:false, code}. */
export function parseTicketReply(status, text) {
  let b = null;
  if (typeof text === 'string' && text.length <= 1024) { try { b = JSON.parse(text); } catch {} }
  if (status === 200) {
    if (exactKeys(b, ['ticket', 'expiresIn']) && validTicket(b.ticket) && int(b.expiresIn, 1, TICKET_TTL_MAX_S)) {
      return {ok: true, ticket: b.ticket, ttlMs: b.expiresIn * 1000};
    }
    return {ok: false, code: 'reply'};
  }
  if (exactKeys(b, ['error']) && SERVER_ERRORS.includes(b.error)) return {ok: false, code: b.error};
  return {ok: false, code: status === 403 ? 'forbidden' : status === 503 ? 'closed' : 'http'};
}

/** Korean UI messages for every failure code (lobby + frame). Never includes a token, ticket or uid. */
export const MESSAGES = Object.freeze({
  disabled: '성장 대전은 아직 준비 중입니다 · 1대1 연습을 이용해 주세요.',
  guest: '성장 대전은 Google 로그인 후 이용할 수 있습니다 · 게스트는 1대1 연습만 가능합니다.',
  busyLocal: '성장 대전 입장을 이미 요청하는 중입니다.',
  saveFailed: '저장을 마치지 못해 성장 대전에 입장하지 않았습니다 · 연결을 확인한 뒤 다시 시도하세요.',
  stale: '저장된 기록이 최신이 아닙니다 · 새로고침한 뒤 다시 시도하세요.',
  identity: '선택한 캐릭터나 로그인 상태가 바뀌어 입장을 취소했습니다 · 다시 시도하세요.',
  expected: '캐릭터 장비·스킬 배치를 확인할 수 없습니다 · 무기를 장착하고 스킬 배치를 저장해 주세요.',
  code: '방 코드는 영문 대문자와 숫자 8자입니다 (I·O·0·1 제외, 예: ABCD2345).',
  auth: '로그인이 만료되었습니다 · 다시 로그인한 뒤 시도하세요.',
  'save-unauthorized': '이 계정의 저장 기록을 확인할 수 없습니다 · 다시 로그인해 주세요.',
  'no-save': '서버에 저장된 기록이 없습니다 · 사냥 기록을 한 번 저장한 뒤 다시 시도하세요.',
  'not-selected': '선택한 캐릭터가 서버 기록과 다릅니다 · 새로고침한 뒤 다시 시도하세요.',
  normalized: '장비 기록을 확인할 수 없습니다 · 무기를 장착하고 저장한 뒤 다시 시도하세요.',
  schema: '저장 기록 형식이 맞지 않습니다 · 새로고침한 뒤 다시 시도하세요.',
  weapon: '무기를 장착해야 성장 대전에 참가할 수 있습니다.',
  busy: '이미 다른 창이나 기기에서 성장 대전에 참가 중입니다 · 잠시 후 다시 시도하세요.',
  'save-invalid': '저장 기록을 확인할 수 없습니다 · 새로고침한 뒤 다시 시도하세요.',
  stats: '능력치를 확인할 수 없습니다 · 장비를 확인한 뒤 다시 시도하세요.',
  rate: '요청이 너무 많습니다 · 잠시 후 다시 시도하세요.',
  'owner-rate': '요청이 너무 많습니다 · 1분 뒤 다시 시도하세요.',
  daily: '오늘의 성장 대전 테스트 인원이 가득 찼습니다 · 내일 다시 시도하세요.',
  full: '대전 서버가 가득 찼습니다 · 잠시 후 다시 시도하세요.',
  closed: '성장 대전 서버가 아직 열리지 않았습니다 · 1대1 연습을 이용해 주세요.',
  network: '대전 서버에 연결하지 못했습니다 · 연결을 확인한 뒤 다시 시도하세요.',
  timeout: '서버 응답이 늦어 입장하지 못했습니다 · 다시 시도하세요.',
  cancelled: '성장 대전 입장을 취소했습니다.',
  'ticket-expired': '입장권이 만료되었습니다 · 로비로 돌아가 다시 시도하세요.',
  mismatch: '서버의 캐릭터 정보가 이 기기와 다릅니다 · 대전을 종료했습니다. 새로고침한 뒤 다시 시도하세요.',
  protocol: '대전 서버 버전이 맞지 않습니다 · 새로고침한 뒤 다시 시도하세요.',
  generic: '성장 대전에 입장하지 못했습니다 · 다시 시도하세요.',
});
export const messageFor = code => (Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : MESSAGES.generic);
