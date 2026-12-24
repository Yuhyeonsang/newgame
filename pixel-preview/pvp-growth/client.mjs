// Night Rift growth PvP — Stage C1 browser socket client (standalone; imports only ./protocol.mjs).
// One WSS per explicit start: Sec-WebSocket-Protocol = [night-rift-growth-v3, t.<opaque ticket>]; the server must echo ONLY
// night-rift-growth-v3 (0.1.42; never the legacy v1 / v2 cohorts). The ticket is claimed at connect time from an injected closure, used once for the constructor and
// dropped; it never enters a URL, frame, log or storage. Client ops: input / action / charge / release / abort / cancel / ack.
import {GROWTH_PROTOCOL, TICKET_PREFIX, WS_URL, HOLD, parseServerFrame, toSnapshot, localSnapshot, validTicket, validExpected} from './protocol.mjs?v=cache061-motion043';

const integer = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
function axes(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return {x: 0, y: 0};
  const n = Math.max(1, Math.hypot(x, y));
  return {x: x / n, y: y / n};
}
const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
// Identity of one fighter that must never change during a match (server-registered, real level/rank/maxHP).
const identity = p => JSON.stringify([p.kind, p.level, p.rank, p.mask, p.maxHp, p.loadout]);

/**
 * growthArena({Socket, clock, now, wallNow, url, render, controls, reset})
 *  render(snapshot)   — sanitized C2 snapshot ({mode:'growth', ...}); local states via localSnapshot().
 *  controls()         — {x, y} current move axes.
 *  start({op, code, expected, claim}) — claim(): Promise<{ticket, expiresAt}|null>, called exactly once.
 */
export function growthArena({Socket = globalThis.WebSocket, clock = globalThis, now = () => performance.now(), wallNow = () => Date.now(),
  url = WS_URL, render, controls, reset = () => {}}) {
  let active = null;
  function finish(s, snap = localSnapshot('offline')) {
    if (!s || active !== s) return;
    active = null;
    clock.clearInterval(s.loop);
    clock.clearTimeout(s.deadline);
    reset();
    try { s.ws?.close(); } catch {}
    render(snap);
  }
  function send(s, m) {
    try {
      if (s.ws.readyState === 1 && s.ws.bufferedAmount <= 4096) { s.ws.send(JSON.stringify(m)); return true; }
    } catch {}
    finish(s);
    return false;
  }
  function arm(s) {
    s.last = now();
    clock.clearTimeout(s.deadline);
    s.deadline = clock.setTimeout(() => finish(s), 4000);
  }
  function verify(s, f) {
    const me = f.players[f.me], peer = f.players[1 - f.me], x = s.expected;
    // The server's registered fighter must be exactly the locally derived selection (kind, level, appearance, four slots).
    if (me.kind !== x.kind || me.level !== x.level || me.mask !== x.mask || !sameList(me.loadout, x.loadout)) return false;
    if (s.phase === 'fight') return s.me === f.me && s.mine === identity(me) && s.peer === identity(peer);
    s.me = f.me; s.mine = identity(me); s.peer = identity(peer); s.loadout = [...me.loadout];
    return true;
  }
  function receive(s, raw) {
    if (active !== s) return;
    if (now() - s.last >= 4000) return finish(s);
    const f = parseServerFrame(raw);
    if (!f || s.seen.has(f.n)) return finish(s, localSnapshot('protocol'));
    s.seen.add(f.n);
    if (s.seen.size > 4096) s.seen.delete(s.seen.values().next().value);
    const {phase, op} = s;
    // State machine per explicit op: quick -> [queue ->] fight (an instant pair announces fight first); create -> host -> fight;
    // join -> fight (or closed).
    if (f.state === 'fight') {
      if (!['open', 'queue', 'host', 'fight'].includes(phase) || (phase === 'open' && op === 'create') ||
          (phase === 'queue' && op !== 'quick') || (phase === 'host' && op !== 'create')) return finish(s, localSnapshot('protocol'));
      if (!verify(s, f)) return finish(s, localSnapshot('mismatch'));
    } else if (f.state === 'queue' || f.state === 'host') {
      const want = f.state === 'queue' ? 'quick' : 'create';
      if (op !== want || (phase !== 'open' && phase !== f.state) || (s.code && s.code !== f.code)) return finish(s, localSnapshot('protocol'));
      s.code = f.code;
    } else if (f.state === 'done' && phase !== 'fight') {
      return finish(s, localSnapshot('protocol'));
    }
    if (!send(s, {op: 'ack', n: f.n})) return;
    arm(s);
    if (['done', 'expired', 'closed'].includes(f.state)) return finish(s, toSnapshot(f));
    s.phase = f.state;
    s.fighting = f.state === 'fight';
    render(toSnapshot(f));
  }

  async function start({op, code, expected, claim}) {
    if (active) return false;
    if (!['quick', 'create', 'join'].includes(op) || (op === 'join') !== (code !== undefined) ||
        (op === 'join' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) || !validExpected(expected) || typeof claim !== 'function') {
      render(localSnapshot('disabled'));
      return false;
    }
    const s = active = {op, expected, phase: 'claim', seq: 0, seen: new Set(), lastInput: -Infinity, last: now(), code: null};
    render(localSnapshot('connecting'));
    let grant;
    try { grant = await claim(); } catch { grant = null; }
    if (active !== s) return false;                                     // cancelled / left while claiming
    if (!grant || typeof grant !== 'object' || !validTicket(grant.ticket) || !Number.isFinite(grant.expiresAt)) { finish(s, localSnapshot('offline')); return false; }
    if (wallNow() >= grant.expiresAt) { finish(s, localSnapshot('ticket-expired')); return false; }
    try { s.ws = new Socket(url, [GROWTH_PROTOCOL, TICKET_PREFIX + grant.ticket]); } catch { finish(s, localSnapshot('offline')); return false; }
    grant = null;                                                        // the ticket is not kept anywhere after the constructor
    s.phase = 'opening';
    s.ws.onopen = () => {
      if (active !== s) return;
      if (s.ws.protocol !== GROWTH_PROTOCOL) return finish(s, localSnapshot('protocol'));   // echo exactly the version only
      s.phase = 'open';
      arm(s);
    };
    s.ws.onmessage = e => { if (s.phase === 'opening') return finish(s, localSnapshot('protocol')); receive(s, e.data); };
    s.ws.onerror = s.ws.onclose = () => finish(s);
    arm(s);
    s.loop = clock.setInterval(() => {
      if (active !== s) return;
      const t = now();
      if (t - s.last >= 4000 || s.ws.bufferedAmount > 4096) return finish(s);
      if (!s.fighting || s.ws.bufferedAmount || t - s.lastInput < 56) return;
      const {x, y} = controls();
      s.lastInput = t;
      send(s, {op: 'input', seq: s.seq++, ...axes(x, y), attack: true});
    }, 60);
    return true;
  }
  /** Press of a server-registered physical slot: charge for hold skills, action otherwise. Returns the hold token. */
  function action(slot) {
    const s = active;
    if (!s?.fighting || s.hold !== undefined || !integer(slot, 1, 4) || !s.loadout[slot - 1] || s.ws.bufferedAmount || now() - s.last >= 300) return;
    const {x, y} = controls();
    s.lastInput = now();
    if (!send(s, {op: 'input', seq: s.seq++, ...axes(x, y), attack: true})) return;
    const seq = s.seq++, hold = Object.hasOwn(HOLD, s.loadout[slot - 1]);
    if (send(s, {op: hold ? 'charge' : 'action', seq, slot}) && hold) return (s.hold = seq);
  }
  function release(start, abort = false) {
    const s = active;
    if (start === undefined || s?.hold !== start) return;
    s.hold = undefined;
    const t = now();
    if (!abort && t - s.last < 300 && t - s.lastInput < 300 && s.ws.bufferedAmount <= 512) {
      const {x, y} = controls();
      s.lastInput = t;
      if (!send(s, {op: 'input', seq: s.seq++, ...axes(x, y), attack: true})) return;
      return send(s, {op: 'release', seq: s.seq++, start});
    }
    send(s, {op: 'abort', seq: s.seq++, start});
  }
  /** Leave: queue/host send the cancel op first; any phase closes locally. */
  function cancel() {
    const s = active;
    if (!s) return;
    if ((s.phase === 'queue' || s.phase === 'host') && !send(s, {op: 'cancel'})) return;
    finish(s, localSnapshot(s.phase === 'fight' ? 'left' : 'cancelled'));
  }
  function disconnect() { if (active) finish(active); else reset(); }
  return {start, action, release, cancel, disconnect, get active() { return !!active; }};
}
