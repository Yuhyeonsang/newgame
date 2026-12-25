// Night Rift growth PvP — 0.1.55 CANDIDATE r2 (rejoin grace) browser protocol. OPT-IN ONLY (index.html?growth=r2); the
// default page path stays v3 and ?growth=r1 stays the unchanged r1 modules. No network, no storage, no logging here.
// Reused BY REFERENCE: the v3 frame validator / origins / ticket shape (../pvp-growth/protocol.mjs) and the r1 rp validator,
// native command validator and native boot string (../pvp-growth-r1/protocol.mjs). New: r2 routes / subprotocol, the
// {r:2, f, rp, peer, end} packet and {r:2, cap} control validators, the resume POST body / reply, the r2 opt-in.
import {WORKER_ORIGIN, TICKET_URL, MAX_SERVER_FRAME, exactKeys, parseServerFrame, validTicket} from '../pvp-growth/protocol.mjs?v=cache061-motion043';
import {rpOk, rpMatchesFrame, cmdOut, R1_LIMITS, R1_BOOT} from '../pvp-growth-r1/protocol.mjs?v=r1-048';
import {capOk, LINK} from './link.mjs?v=r2-055';

export {cmdOut, R1_LIMITS, R1_BOOT};
export const R2_PROTOCOL = 'night-rift-growth-replay-2';          // = worker growth-055 R2_PROTOCOL
export const R2_TICKET_URL = WORKER_ORIGIN + '/growth/r2/ticket';
export const R2_WS_URL = 'wss://' + WORKER_ORIGIN.slice(8) + '/growth/r2/ws';
export const R2_LIMITS = Object.freeze({maxPacket: MAX_SERVER_FRAME + 1024, graceMs: LINK.graceMs, resumeTimeoutMs: 6000});

const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;

/**
 * Strict r2 packet. Returns {cap} for a control message, {f, rp, peer, end} for a frame packet, or null (fail closed).
 * f = exact v3 frame; rp present iff fight (r1 rules); peer = integer ms 0..graceMs (0 outside a fight); end = null or
 * 'forfeit' (only on a done win/loss frame).
 */
export function parseR2Packet(raw) {
  if (typeof raw !== 'string' || raw.length > R2_LIMITS.maxPacket) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!plain(o) || o.r !== 2) return null;
  if (exactKeys(o, ['r', 'cap'])) return capOk(o.cap) ? {cap: o.cap} : null;
  if (!exactKeys(o, ['r', 'f', 'rp', 'peer', 'end']) || !plain(o.f)) return null;
  const f = parseServerFrame(JSON.stringify(o.f));
  if (!f || (f.state === 'fight') !== (o.rp !== null)) return null;
  if (o.rp !== null && (!rpOk(o.rp) || !rpMatchesFrame(f, o.rp))) return null;
  if (!Number.isInteger(o.peer) || o.peer < 0 || o.peer > LINK.graceMs || (f.state !== 'fight' && o.peer !== 0)) return null;
  if (o.end !== null && !(o.end === 'forfeit' && f.state === 'done' && (f.result === 'win' || f.result === 'loss'))) return null;
  return {f, rp: o.rp, peer: o.peer, end: o.end};
}

/** Same lobby, ticket URL re-targeted to /growth/r2/ticket (exactly like r1TicketFetch). */
export function r2TicketFetch(fetchImpl) {
  if (typeof fetchImpl !== 'function') throw Error('r2 lobby: invalid fetch');
  return (url, init) => (url === TICKET_URL ? fetchImpl(R2_TICKET_URL, init) : Promise.reject(Error('r2 lobby: unexpected url')));
}

/** Resume reply {ticket, expiresIn:1..8} -> {ok, ticket, ttlMs} | {ok:false}. */
export function parseResumeReply(status, text) {
  if (status !== 200 || typeof text !== 'string' || text.length > 256) return {ok: false};
  let o;
  try { o = JSON.parse(text); } catch { return {ok: false}; }
  if (!exactKeys(o, ['ticket', 'expiresIn']) || !validTicket(o.ticket) || !Number.isInteger(o.expiresIn) || o.expiresIn < 1 || o.expiresIn > 8) {
    return {ok: false};
  }
  return {ok: true, ticket: o.ticket, ttlMs: o.expiresIn * 1000};
}

/** Exactly one growth=r2 (and optional exactly one diag=1). Anything else = not r2 (r1 / v3 decide for themselves). */
const OFF = Object.freeze({r2: false, diag: false});
export function r2OptIn(search) {
  try {
    const q = new URLSearchParams(search), g = q.getAll('growth'), d = q.getAll('diag');
    if (g.length !== 1 || g[0] !== 'r2') return OFF;
    return Object.freeze({r2: true, diag: d.length === 1 && d[0] === '1'});
  } catch { return OFF; }
}
