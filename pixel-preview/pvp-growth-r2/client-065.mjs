// Night Rift growth PvP — 0.1.65 CANDIDATE r2 browser socket client = ./client.mjs (0.1.55, retained unchanged for old cached
// pages) with exactly ONE difference: native commands are validated by cmdOutAim (./protocol-065.mjs), which keeps the optional
// press / release act `aim` and is otherwise exactly cmdOut. Everything below except that import / call is a verbatim copy.
// (0.1.55 header:)
// = the r1 client (../pvp-growth-r1/client.mjs, unchanged) — one-shot claimed ticket never in a URL / frame / log / storage,
// exact subprotocol echo, per-op state machine, pinned identities, consumed-ack checks — plus the r2 link:
//  - away(): page hidden during a fight -> {op:'away'} on the open socket (server zeroes input at once), commands are dropped
//    locally from that instant (no stale input can be replayed later), the 4 s inactivity check becomes the grace deadline.
//  - shown(): same socket still open -> {op:'back'}; socket gone -> resume.
//  - socket close / error / stall during a fight is NOT a leave: the seat is away; when the page is visible the client asks
//    the parent for a resume ticket (fresh ID token + the in-memory capability, KEPT until the resumed socket rotates it or
//    delivers authoritative state; a lost reply / failed handshake retries, bounded, inside the SAME local deadline) and opens
//    ONE new socket at a time (an older socket's late events are ignored by identity). The SAME
//    session object continues: same pinned identities, same seen-nonce set, same monotonic tick / ack checks, same command
//    seq — so a resumed stream can neither duplicate events nor move backwards, and no stale command is ever re-sent.
//  - leave(): explicit leave in a fight sends {op:'leave'} (server: forfeit) before closing.
//  - expiry: no fight frame by the grace deadline (+1.5 s slack) -> local 'offline' terminal (the server has forfeited).
import {TICKET_PREFIX, localSnapshot, toSnapshot, validTicket, validExpected} from '../pvp-growth/protocol.mjs?v=cache061-motion043';
import {R2_PROTOCOL, R2_WS_URL, R1_LIMITS, parseR2Packet, cmdOutAim} from './protocol-065.mjs?v=r2-065';
import {createLink, LINK} from './link.mjs?v=r2-055';

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const identity = p => JSON.stringify([p.kind, p.level, p.rank, p.mask, p.maxHp, p.loadout]);

/**
 * r2Arena({Socket, clock, now, wallNow, url, render, reset, resume, visible, onLink})
 *  resume(cap) -> Promise<{ticket, expiresAt}|null>  (parent bridge: fresh ID token + POST /growth/r2/ticket)
 *  visible()   -> boolean (page visible; a resume is only attempted while visible)
 *  onLink()    -> called whenever the link view may have changed (HUD poll)
 */
export function r2Arena({Socket = globalThis.WebSocket, clock = globalThis, now = () => performance.now(), wallNow = () => Date.now(),
  url = R2_WS_URL, render, reset = () => {}, resume = async () => null, visible = () => true, onLink = () => {}}) {
  let active = null, endView = '';
  function finish(s, snap = localSnapshot('offline')) {
    if (!s || active !== s) return;
    active = null;
    clock.clearTimeout(s.deadline);
    clock.clearTimeout(s.graceTimer);
    clock.clearTimeout(s.retry);
    s.link.finish(s.end);
    endView = s.end === 'forfeit' ? JSON.stringify({link: 'live', left: 0, peer: 0, end: 'forfeit'}) : '';
    reset();
    const ws = s.ws;
    s.ws = null;
    try { ws?.close(); } catch {}
    onLink();
    render(snap, null);
  }
  const open = s => !!s.ws && s.ws.readyState === 1;
  function send(s, m) {
    try {
      if (open(s) && s.ws.bufferedAmount <= 4096) { s.ws.send(JSON.stringify(m)); return true; }
    } catch {}
    if (s.phase === 'fight') lost(s, s.ws); else finish(s);
    return false;
  }
  function arm(s) {
    s.last = now();
    clock.clearTimeout(s.deadline);
    const ws = s.ws;
    s.deadline = clock.setTimeout(() => (s.phase === 'fight' ? lost(s, ws) : finish(s)), 4000);
  }
  /** Grace watchdog: no fight frame by the deadline (+ slack) = the server has forfeited this seat. */
  function watchGrace(s) {
    clock.clearTimeout(s.graceTimer);
    const until = s.link.deadline();
    if (until === null) return;
    s.graceTimer = clock.setTimeout(() => { if (active === s && s.link.away) finish(s, localSnapshot('offline')); }, Math.max(0, until - now()) + 1500);
  }
  function verify(s, f) {
    const me = f.players[f.me], peer = f.players[1 - f.me], x = s.expected;
    if (me.kind !== x.kind || me.level !== x.level || me.mask !== x.mask || !sameList(me.loadout, x.loadout)) return false;
    if (s.phase === 'fight') return s.me === f.me && s.mine === identity(me) && s.peer === identity(peer);
    s.me = f.me; s.mine = identity(me); s.peer = identity(peer);
    return true;
  }
  function ackOk(s, rp) {
    const prev = s.rp;
    if (prev && (rp.tick < prev.tick || rp.ack < prev.ack || rp.at < prev.at)) return false;
    if (rp.ack > s.cmdSeq) return false;
    if (rp.ack >= 0 && rp.ack !== prev?.ack) {
      const k = s.sentSeqs.indexOf(rp.ack);
      if (k < 0) return false;
      s.sentSeqs.splice(0, k + 1);
    }
    return true;
  }
  /** Socket `ws` is gone. Outside a fight: the r1 terminal. In a fight: away + resume when possible. A resumed socket that
   *  failed before delivering a fight frame (lost 101 / failed handshake / IP change) keeps the SAME local deadline and the
   *  SAME capability and retries after LINK.retryMs (bounded by LINK.attempts per absence). */
  function lost(s, ws) {
    if (active !== s || !ws || s.ws !== ws) return;
    s.ws = null;
    clock.clearTimeout(s.deadline);
    try { ws.close(); } catch {}
    if (s.phase !== 'fight') return finish(s);
    s.fighting = false;
    const failedResume = s.reattach;
    s.reattach = false; s.capFresh = false;
    s.link.absent(now());
    watchGrace(s);
    if (failedResume) { s.link.failResume(); onLink(); return scheduleResume(s, LINK.retryMs); }
    onLink();
    tryResume(s);
  }
  function scheduleResume(s, ms) {
    clock.clearTimeout(s.retry);
    if (active !== s || s.tries >= LINK.attempts) return;
    s.retry = clock.setTimeout(() => tryResume(s), ms);
  }
  async function tryResume(s) {
    if (active !== s || s.ws || s.busy || s.hidden || !visible()) return;
    clock.clearTimeout(s.retry);
    const t = now();
    if (!s.link.canResume(t) || s.tries >= LINK.attempts) return;   // no capability / expired / bound: the watchdog ends it
    s.tries++;
    s.busy = true;
    s.link.beginResume();
    onLink();
    let grant = null;
    try { grant = await resume(s.link.peekCap()); } catch { grant = null; }
    if (active !== s) return;
    s.busy = false;
    if (!grant || typeof grant !== 'object' || !validTicket(grant.ticket) || !Number.isFinite(grant.expiresAt) || wallNow() >= grant.expiresAt ||
        s.ws || !s.link.away) {
      s.link.failResume();
      onLink();
      return scheduleResume(s, LINK.retryMs);
    }
    // The capability is KEPT: it is replaced only by the rotated {r:2, cap} of the resumed socket (or dropped once that
    // socket delivered authoritative state without one).
    let ws;
    try { ws = new Socket(url, [R2_PROTOCOL, TICKET_PREFIX + grant.ticket]); } catch { ws = null; }
    grant = null;
    if (!ws) { s.link.failResume(); onLink(); return scheduleResume(s, LINK.retryMs); }
    s.ws = ws;
    s.reattach = true; s.capFresh = false;
    hook(s, ws);
    arm(s);
  }
  function hook(s, ws) {
    let opened = false;
    ws.onopen = () => {
      if (active !== s || s.ws !== ws) return;
      if (ws.protocol !== R2_PROTOCOL) return finish(s, localSnapshot('protocol'));
      opened = true;
      if (s.phase === 'opening') s.phase = 'open';
      // A resumed socket opened while the page is hidden again: tell the server at once (input zeroed, SAME deadline).
      if (s.phase === 'fight' && s.hidden) { try { ws.send('{"op":"away"}'); } catch {} }
      arm(s);
    };
    ws.onmessage = e => { if (!opened) return finish(s, localSnapshot('protocol')); receive(s, ws, e.data); };
    ws.onerror = ws.onclose = () => lost(s, ws);
  }
  function receive(s, ws, raw) {
    if (active !== s || s.ws !== ws) return;
    const t = now();
    const p = parseR2Packet(raw);
    if (!p) return finish(s, localSnapshot('protocol'));
    if (p.cap !== undefined) {
      if (!['open', 'queue', 'host', 'fight'].includes(s.phase)) return finish(s, localSnapshot('protocol'));
      if (s.link.setCap(p.cap) && s.reattach) s.capFresh = true;
      return;
    }
    if (s.seen.has(p.f.n)) return finish(s, localSnapshot('protocol'));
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
    s.link.setPeer(p.peer);
    if (['done', 'expired', 'closed'].includes(f.state)) {
      s.end = p.end === 'forfeit' ? 'forfeit' : '';
      s.link.finish(s.end);
      return finish(s, toSnapshot(f));
    }
    if (f.state === 'fight' && s.link.away && !s.hidden) {       // authoritative state flowing again on a visible page
      if (s.reattach) {
        if (!s.capFresh) s.link.dropCap();                       // no rotation on this socket: the old capability is dead
        s.link.attached(); s.reattach = false; s.capFresh = false; s.tries = 0;
      } else s.link.present();
      clock.clearTimeout(s.graceTimer);
    }
    s.phase = f.state;
    s.fighting = f.state === 'fight' && !s.link.away;
    const gap = s.lastRx === undefined ? 0 : t - s.lastRx;
    s.lastRx = t;
    if (rp) s.rp = rp;
    onLink();
    render(toSnapshot(f), rp ? {...rp, rx: t, gap: Math.round(gap)} : null);
  }

  async function start({op, code, expected, claim}) {
    if (active) return false;
    endView = '';
    if (!['quick', 'create', 'join'].includes(op) || (op === 'join') !== (code !== undefined) ||
        (op === 'join' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) || !validExpected(expected) || typeof claim !== 'function') {
      render(localSnapshot('disabled'), null);
      return false;
    }
    const s = active = {op, expected, phase: 'claim', seen: new Set(), last: now(), code: null, cmdSeq: -1, cmdTick: -1, sentSeqs: [], rp: null,
      link: createLink(), busy: false, tries: 0, reattach: false, capFresh: false, hidden: false, end: ''};
    render(localSnapshot('connecting'), null);
    let grant;
    try { grant = await claim(); } catch { grant = null; }
    if (active !== s) return false;
    if (!grant || typeof grant !== 'object' || !validTicket(grant.ticket) || !Number.isFinite(grant.expiresAt)) { finish(s, localSnapshot('offline')); return false; }
    if (wallNow() >= grant.expiresAt) { finish(s, localSnapshot('ticket-expired')); return false; }
    let ws;
    try { ws = new Socket(url, [R2_PROTOCOL, TICKET_PREFIX + grant.ticket]); } catch { finish(s, localSnapshot('offline')); return false; }
    grant = null;
    s.ws = ws;
    s.phase = 'opening';
    hook(s, ws);
    arm(s);
    return true;
  }
  function cmd(raw) {
    const s = active;
    if (!s?.fighting || s.link.away || !open(s)) return false;  // away: dropped here, never buffered for later
    const m = cmdOutAim(raw, {seq: s.cmdSeq, tick: s.cmdTick});   // 0.1.65: the only change (optional press / release aim)
    if (!m) return false;
    s.cmdSeq = m.seq; s.cmdTick = m.tick;
    s.sentSeqs.push(m.seq);
    if (s.sentSeqs.length > R1_LIMITS.sentWindow) s.sentSeqs.shift();
    return send(s, m);
  }
  /** Page hidden. Fight: away (input zeroed server side at once). Queue / host: the r1 cancel (nothing to keep). */
  function away() {
    const s = active;
    if (!s) return;
    s.hidden = true;
    if (s.phase !== 'fight') return cancel();
    s.fighting = false;
    s.link.absent(now());
    clock.clearTimeout(s.deadline);                              // no frames while away: the grace deadline rules now
    watchGrace(s);
    if (open(s)) { try { s.ws.send('{"op":"away"}'); } catch {} }
    onLink();
  }
  /** Page visible again. */
  function shown() {
    const s = active;
    if (!s) return;
    s.hidden = false;
    if (s.phase !== 'fight' || !s.link.away) return;
    if (open(s)) {
      try { s.ws.send('{"op":"back"}'); } catch { return lost(s, s.ws); }
      arm(s);                                                    // a frame must follow within 4 s, else it is a drop
    } else tryResume(s);
    onLink();
  }
  function cancel() {
    const s = active;
    if (!s) return;
    if ((s.phase === 'queue' || s.phase === 'host') && !send(s, {op: 'cancel'})) return;
    if (s.phase === 'fight') return leave();
    finish(s, localSnapshot(s.phase === 'fight' ? 'left' : 'cancelled'));
  }
  /** Explicit leave: forfeit in a fight (server side), then the local 'left' terminal. */
  function leave() {
    const s = active;
    if (!s) return;
    if (s.phase === 'fight' && open(s)) { try { s.ws.send('{"op":"leave"}'); } catch {} }
    finish(s, localSnapshot(s.phase === 'fight' ? 'left' : 'cancelled'));
  }
  function disconnect() { if (active) leave(); else reset(); }
  return {start, cmd, cancel, leave, away, shown, disconnect,
    linkView: () => (active ? (active.phase === 'fight' ? active.link.view(now()) : '') : endView),
    get active() { return !!active; }};
}
