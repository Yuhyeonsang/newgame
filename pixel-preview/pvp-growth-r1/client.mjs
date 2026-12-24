// Night Rift growth PvP — 0.1.48 r1 browser socket client (OPT-IN ONLY). Transport + validation only: no prediction, no
// sampling, no game rules (the native ReplaySim / ForestReplay side samples, predicts and reconciles).
// Same discipline as the v3 client (../pvp-growth/client.mjs, unchanged): one WSS per explicit start, the one-shot ticket is
// claimed from an injected closure, used once for the constructor and dropped (never in a URL, frame, log or storage); the
// server must echo ONLY night-rift-growth-replay-1; the same per-op state machine; the server-registered fighter must equal
// the locally derived selection (kind, level, mask, loadout) and both identities stay pinned for the whole fight.
// r1 specifics: every packet is {r:1, f, rp}; f is ACKed by its nonce (transport flow control); rp.ack is the seq the server
// actually CONSUMED: it must be -1, the previous ack, or a seq this client really sent; tick / ack / at never go back.
// Client ops: cmd (from the native sampler only) / cancel / ack.
import {TICKET_PREFIX, localSnapshot, toSnapshot, validTicket, validExpected} from '../pvp-growth/protocol.mjs?v=cache061-motion043';
import {R1_PROTOCOL, R1_WS_URL, R1_LIMITS, parseReplayPacket, cmdOut} from './protocol.mjs?v=r1-048';

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const identity = p => JSON.stringify([p.kind, p.level, p.rank, p.mask, p.maxHp, p.loadout]);

/**
 * replayArena({Socket, clock, now, wallNow, url, render, reset})
 *  render(snapshot, rp) — sanitized v3 snapshot (+ the packet's rp block with rx / gap, or null).
 *  start({op, code, expected, claim}) — claim(): Promise<{ticket, expiresAt}|null>, called exactly once.
 *  cmd(rawJson) — one native sampler command; validated, sent as {op:'cmd', ...}. Returns true when sent.
 */
export function replayArena({Socket = globalThis.WebSocket, clock = globalThis, now = () => performance.now(), wallNow = () => Date.now(),
  url = R1_WS_URL, render, reset = () => {}}) {
  let active = null;
  function finish(s, snap = localSnapshot('offline')) {
    if (!s || active !== s) return;
    active = null;
    clock.clearTimeout(s.deadline);
    reset();
    try { s.ws?.close(); } catch {}
    render(snap, null);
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
    if (me.kind !== x.kind || me.level !== x.level || me.mask !== x.mask || !sameList(me.loadout, x.loadout)) return false;
    if (s.phase === 'fight') return s.me === f.me && s.mine === identity(me) && s.peer === identity(peer);
    s.me = f.me; s.mine = identity(me); s.peer = identity(peer);
    return true;
  }
  /** Consumed-ack and monotonic checks of one fight rp against what this client sent. */
  function ackOk(s, rp) {
    const prev = s.rp;
    if (prev && (rp.tick < prev.tick || rp.ack < prev.ack || rp.at < prev.at)) return false;
    if (rp.ack > s.cmdSeq) return false;                                   // never consumed what was never sent
    if (rp.ack >= 0 && rp.ack !== prev?.ack) {
      const k = s.sentSeqs.indexOf(rp.ack);
      if (k < 0) return false;
      s.sentSeqs.splice(0, k + 1);                                         // retire it and every older sent seq
    }
    return true;
  }
  function receive(s, raw) {
    if (active !== s) return;
    const t = now();
    if (t - s.last >= 4000) return finish(s);
    const p = parseReplayPacket(raw);
    if (!p || s.seen.has(p.f.n)) return finish(s, localSnapshot('protocol'));
    const {f, rp} = p;
    s.seen.add(f.n);
    if (s.seen.size > 4096) s.seen.delete(s.seen.values().next().value);
    const {phase, op} = s;
    if (f.state === 'fight') {
      if (!['open', 'queue', 'host', 'fight'].includes(phase) || (phase === 'open' && op === 'create') ||
          (phase === 'queue' && op !== 'quick') || (phase === 'host' && op !== 'create')) return finish(s, localSnapshot('protocol'));
      if (!verify(s, f)) return finish(s, localSnapshot('mismatch'));
      if (!ackOk(s, rp)) return finish(s, localSnapshot('protocol'));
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
    const gap = s.lastRx === undefined ? 0 : t - s.lastRx;
    s.lastRx = t;
    if (rp) s.rp = rp;
    render(toSnapshot(f), rp ? {...rp, rx: t, gap: Math.round(gap)} : null);
  }

  async function start({op, code, expected, claim}) {
    if (active) return false;
    if (!['quick', 'create', 'join'].includes(op) || (op === 'join') !== (code !== undefined) ||
        (op === 'join' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) || !validExpected(expected) || typeof claim !== 'function') {
      render(localSnapshot('disabled'), null);
      return false;
    }
    const s = active = {op, expected, phase: 'claim', seen: new Set(), last: now(), code: null, cmdSeq: -1, cmdTick: -1, sentSeqs: [], rp: null};
    render(localSnapshot('connecting'), null);
    let grant;
    try { grant = await claim(); } catch { grant = null; }
    if (active !== s) return false;
    if (!grant || typeof grant !== 'object' || !validTicket(grant.ticket) || !Number.isFinite(grant.expiresAt)) { finish(s, localSnapshot('offline')); return false; }
    if (wallNow() >= grant.expiresAt) { finish(s, localSnapshot('ticket-expired')); return false; }
    try { s.ws = new Socket(url, [R1_PROTOCOL, TICKET_PREFIX + grant.ticket]); } catch { finish(s, localSnapshot('offline')); return false; }
    grant = null;
    s.phase = 'opening';
    s.ws.onopen = () => {
      if (active !== s) return;
      if (s.ws.protocol !== R1_PROTOCOL) return finish(s, localSnapshot('protocol'));
      s.phase = 'open';
      arm(s);
    };
    s.ws.onmessage = e => { if (s.phase === 'opening') return finish(s, localSnapshot('protocol')); receive(s, e.data); };
    s.ws.onerror = s.ws.onclose = () => finish(s);
    arm(s);
    return true;
  }
  function cmd(raw) {
    const s = active;
    if (!s?.fighting) return false;
    const m = cmdOut(raw, {seq: s.cmdSeq, tick: s.cmdTick});
    if (!m) return false;
    s.cmdSeq = m.seq; s.cmdTick = m.tick;
    s.sentSeqs.push(m.seq);
    if (s.sentSeqs.length > R1_LIMITS.sentWindow) s.sentSeqs.shift();
    return send(s, m);
  }
  function cancel() {
    const s = active;
    if (!s) return;
    if ((s.phase === 'queue' || s.phase === 'host') && !send(s, {op: 'cancel'})) return;
    finish(s, localSnapshot(s.phase === 'fight' ? 'left' : 'cancelled'));
  }
  function disconnect() { if (active) finish(active); else reset(); }
  return {start, cmd, cancel, disconnect, get active() { return !!active; }};
}
