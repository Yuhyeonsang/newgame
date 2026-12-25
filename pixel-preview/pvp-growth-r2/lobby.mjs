// Night Rift growth PvP — 0.1.55 CANDIDATE r2 lobby + resume request (launcher side).
//  createR2Lobby: the EXISTING growth lobby (../pvp-growth/lobby.mjs, unchanged) with its ticket URL re-targeted to
//                 /growth/r2/ticket — same flush + exact re-read, identity checks, Firebase ID token, body (like r1).
//  createResumer: one resume POST {op:'resume', cap} with a FRESH ID token of the same signed-in user (the existing auth
//                 mechanism: auth.token(uid), no account / save read, no flush). The capability and the bearer live only in
//                 this call's locals; the minted ticket is returned once to the caller. Nothing is logged or stored.
import {createGrowthLobby, socialModel} from '../pvp-growth/lobby.mjs?v=cache061-motion043';
import {r2TicketFetch, R2_TICKET_URL, R2_LIMITS, parseResumeReply} from './protocol.mjs?v=r2-055';
import {capOk} from './link.mjs?v=r2-055';

export {socialModel};
export function createR2Lobby({fetch: fetchImpl, ...rest}) {
  return createGrowthLobby({...rest, fetch: r2TicketFetch(fetchImpl)});
}

const MARGIN_MS = 1000;   // a resume grant is treated as expired 1 s early (its TTL is <= 8 s)

export function createResumer({fetch: fetchImpl, wallNow = () => Date.now(), clock = globalThis, timeoutMs = R2_LIMITS.resumeTimeoutMs}) {
  if (typeof fetchImpl !== 'function') throw Error('r2 resume: invalid fetch');
  let busy = false;
  /** request({cap, token}) -> {ticket, expiresAt} | null. token(): Promise<string> = current user's fresh ID token. */
  return async function request({cap, token}) {
    if (busy || !capOk(cap) || typeof token !== 'function') return null;
    busy = true;
    const ctl = new AbortController();
    let timer;
    try {
      let bearer;
      try { bearer = await token(); } catch { bearer = null; }
      if (typeof bearer !== 'string' || bearer.length < 16 || bearer.length > 4096 || /[\s,]/.test(bearer)) return null;
      timer = clock.setTimeout(() => ctl.abort(), timeoutMs);
      let res, text;
      try {
        res = await fetchImpl(R2_TICKET_URL, {
          method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
          headers: {Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json'}, body: JSON.stringify({op: 'resume', cap}),
          signal: ctl.signal,
        });
        bearer = null;
        text = await res.text();
      } catch { return null; } finally { bearer = null; }
      const r = parseResumeReply(res.status, text);
      return r.ok ? Object.freeze({ticket: r.ticket, expiresAt: wallNow() + r.ttlMs - MARGIN_MS}) : null;
    } finally {
      clock.clearTimeout(timer);
      busy = false;
    }
  };
}
