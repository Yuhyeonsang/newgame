// Night Rift growth PvP — 0.1.48 r1 (owner-input replay) browser protocol. OPT-IN ONLY (index.html?growth=r1); the default
// page path stays the unchanged v3 modules in ../pvp-growth/. No network, no storage, no logging here.
// Everything that already exists is reused BY REFERENCE from ../pvp-growth/protocol.mjs: the Worker / Pages origins, the
// ticket shape, the strict v3 frame validator (parseServerFrame), the sanitized snapshot mapping, expected-identity checks.
// New here: the r1 routes / subprotocol, the strict {r:1, f, rp} packet validator (f = exact v3 frame, rp = replay block
// whose poses must equal the frame's own poses), the native command validator and the r1 ticket URL adapter.
import {WORKER_ORIGIN, TICKET_URL, MAX_SERVER_FRAME, exactKeys, parseServerFrame} from '../pvp-growth/protocol.mjs?v=cache061-motion043';

export const R1_PROTOCOL = 'night-rift-growth-replay-1';             // = worker growth-045 REPLAY_PROTOCOL
export const R1_TICKET_URL = WORKER_ORIGIN + '/growth/r1/ticket';
export const R1_WS_URL = 'wss://' + WORKER_ORIGIN.slice(8) + '/growth/r1/ws';
/** Native opt-in string: r1 + the verified 0.1.47 own gun-mobility anticipation (ForestReplay.cs ReplayMobBoot). */
export const R1_BOOT = '{"replay":"r1","mob":1}';
export const R1_LIMITS = Object.freeze({
  maxPacket: MAX_SERVER_FRAME + 1024,   // wrapped packet: v3 frame bound + the small rp block
  maxCmdIn: 160,                        // native command JSON
  maxJump: 40,                          // = server REPLAY.maxSeqJump / maxTickJump
  lane: 8,                              // = server REPLAY.lane
  maxTick: 1600,                        // 75 s match / 50 ms + slack
  poseTol: 0.001,                       // rp is 1e-6 u, the v3 frame is 1e-3 u: the two must agree within rounding
  sentWindow: 64,                       // sent seqs remembered for the consumed-ack check
});

const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const W = 27.36, H = 17.1;
export const RP_KEYS = Object.freeze(['tick', 'ack', 'at', 'q', 'starve', 'drop', 'x', 'y', 'px', 'py', 'spd']);

/** Shape of one rp block (same bounds as the verified local transport). */
export const rpOk = r => exactKeys(r, RP_KEYS) && int(r.tick, 0, R1_LIMITS.maxTick) && int(r.ack, -1, Number.MAX_SAFE_INTEGER) &&
  int(r.at, -1, r.tick) && int(r.q, 0, R1_LIMITS.lane) && int(r.starve, 0, 1e6) && int(r.drop, 0, 1e9) &&
  [r.x, r.px].every(v => num(v, 0, W)) && [r.y, r.py].every(v => num(v, 0, H)) && num(r.spd, 1, 10) && (r.ack < 0) === (r.at < 0);
/** rp poses must be the frame's own fighter poses (own = players[me], peer = the other). */
export function rpMatchesFrame(f, r) {
  const me = f.players[f.me], peer = f.players[1 - f.me], tol = R1_LIMITS.poseTol;
  return Math.abs(r.x - me.x) <= tol && Math.abs(r.y - me.y) <= tol && Math.abs(r.px - peer.x) <= tol && Math.abs(r.py - peer.y) <= tol;
}

/** Strict wrapped packet {r:1, f, rp}: f is an exact v3 frame; rp present iff fight. Returns {f, rp} or null (fail closed). */
export function parseReplayPacket(raw) {
  if (typeof raw !== 'string' || raw.length > R1_LIMITS.maxPacket) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!exactKeys(o, ['r', 'f', 'rp']) || o.r !== 1 || !plain(o.f)) return null;
  const f = parseServerFrame(JSON.stringify(o.f));
  if (!f || (f.state === 'fight') !== (o.rp !== null)) return null;
  if (o.rp !== null && (!rpOk(o.rp) || !rpMatchesFrame(f, o.rp))) return null;
  return {f, rp: o.rp};
}

/**
 * Native sampler command -> exact wire object {op:'cmd', seq, tick, x, y[, act:{k, slot}]}, or null. `last` = {seq, tick} of the
 * previous SENT command (-1 initially): both strictly increasing, by at most R1_LIMITS.maxJump (the server refuses more).
 */
export function cmdOut(raw, last) {
  if (typeof raw !== 'string' || raw.length > R1_LIMITS.maxCmdIn) return null;
  let m;
  try { m = JSON.parse(raw); } catch { return null; }
  const act = plain(m) && Object.hasOwn(m, 'act');
  if (!exactKeys(m, ['seq', 'tick', 'x', 'y', ...(act ? ['act'] : [])])) return null;
  if (!int(m.seq, last.seq + 1, last.seq + R1_LIMITS.maxJump) || !int(m.tick, last.tick + 1, last.tick + R1_LIMITS.maxJump)) return null;
  if (!num(m.x, -1, 1) || !num(m.y, -1, 1) || Math.hypot(m.x, m.y) > 1 + 1e-9) return null;
  if (act && (!exactKeys(m.act, ['k', 'slot']) || !['press', 'release', 'cancel'].includes(m.act.k) || !int(m.act.slot, 1, 4))) return null;
  return {op: 'cmd', seq: m.seq, tick: m.tick, x: m.x, y: m.y, ...(act ? {act: {k: m.act.k, slot: m.act.slot}} : {})};
}

/**
 * The EXISTING lobby (../pvp-growth/lobby.mjs) posts to the v3 TICKET_URL. For r1 the same lobby is used unchanged with this
 * fetch adapter: exactly that URL is re-targeted to R1_TICKET_URL with the SAME init (method, headers, body, credentials,
 * redirect, signal); any other URL is refused. Same Firebase ID token, same body, same server validation.
 */
export function r1TicketFetch(fetchImpl) {
  if (typeof fetchImpl !== 'function') throw Error('r1 lobby: invalid fetch');
  return (url, init) => (url === TICKET_URL ? fetchImpl(R1_TICKET_URL, init) : Promise.reject(Error('r1 lobby: unexpected url')));
}

/** Explicit opt-in of the hosting page: exactly one `growth=r1` (and optional exactly one `diag=1`). Anything else = v3. */
const OFF = Object.freeze({r1: false, diag: false});
export function r1OptIn(search) {
  try {
    const q = new URLSearchParams(search), g = q.getAll('growth'), d = q.getAll('diag');
    if (g.length !== 1 || g[0] !== 'r1') return OFF;
    return Object.freeze({r1: true, diag: d.length === 1 && d[0] === '1'});
  } catch { return OFF; }
}
