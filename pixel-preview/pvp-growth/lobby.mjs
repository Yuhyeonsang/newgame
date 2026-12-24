// Night Rift growth PvP — Stage C1 lobby ticket flow (standalone; imports only ./protocol.mjs). All I/O is injected.
// Order: enabled + signed in -> exact saved revision flush (prepare) -> identity unchanged -> current-user ID token ->
// one transient HTTPS POST /growth/v3/ticket {op, characterId, expectedRevision[, code]} -> identity unchanged again -> grant.
// The bearer token lives only in this call's locals; the ticket is returned once to the caller's closure. Nothing is logged,
// stored, or put in a URL. Never falls back to stale data: any mismatch is a Korean error and a fresh retry.
import {GROWTH_ENABLED, TICKET_URL, ticketBody, parseTicketReply, validExpected, validCode, messageFor} from './protocol.mjs?v=cache061-motion043';

export const TICKET_TIMEOUT_MS = 15000;
export const EXPIRY_MARGIN_MS = 10000;          // a grant is treated as expired 10 s early (clock skew + Unity boot)

/** Social page model: signed-in users get growth first (default); practice stays an explicit option. Guests: practice only. */
export function socialModel({signedIn, enabled = GROWTH_ENABLED}) {
  return Object.freeze({
    growth: signedIn ? (enabled ? 'open' : 'disabled') : 'hidden',
    practice: 'optional',
    note: signedIn ? (enabled ? null : messageFor('disabled')) : messageFor('guest'),
  });
}

/**
 * createGrowthLobby({fetch, wallNow, enabled, timeoutMs, clock})
 * enter({op, code, signedIn, prepare, token, current}) ->
 *   {ok:true, grant:{ticket, expiresAt}, config:{op[, code], expected}, characterId, revision} | {ok:false, code, message}
 *  prepare(): Promise<{ok:true, characterId, revision, expected} | {ok:false, code}>  (flush + exact re-read + derivation)
 *  token():   Promise<string>  current-user ID token for the same signed-in user
 *  current(): {characterId, revision} | null — the live lobby identity (selected character + committed revision, nothing pending)
 */
export function createGrowthLobby({fetch: fetchImpl, wallNow = () => Date.now(), enabled = GROWTH_ENABLED, timeoutMs = TICKET_TIMEOUT_MS,
  clock = globalThis}) {
  let gen = 0, pending = null;
  const fail = code => ({ok: false, code, message: messageFor(code)});
  const same = (a, b) => !!a && !!b && a.characterId === b.characterId && a.revision === b.revision;

  async function enter({op, code, signedIn, prepare, token, current}) {
    if (!enabled) return fail('disabled');
    if (!signedIn) return fail('guest');
    if (pending) return fail('busyLocal');
    if (!['quick', 'create', 'join'].includes(op) || (op === 'join' ? !validCode(code) : code !== undefined)) return fail('code');
    const my = ++gen, ctl = new AbortController();
    pending = ctl;
    const live = () => gen === my;
    try {
      let prep;
      try { prep = await prepare(); } catch { prep = {ok: false, code: 'saveFailed'}; }
      if (!live()) return fail('cancelled');
      if (!prep?.ok) return fail(prep?.code === 'stale' || prep?.code === 'expected' ? prep.code : 'saveFailed');
      if (!validExpected(prep.expected)) return fail('expected');
      if (!same(prep, current())) return fail('identity');
      const body = ticketBody(op, prep.characterId, prep.revision, code);
      if (!body) return fail('expected');
      let bearer;
      try { bearer = await token(); } catch { bearer = null; }
      if (!live()) return fail('cancelled');
      if (typeof bearer !== 'string' || bearer.length < 16 || bearer.length > 4096 || /[\s,]/.test(bearer)) return fail('auth');
      if (!same(prep, current())) return fail('identity');
      let timer, res, text;
      try {
        timer = clock.setTimeout(() => ctl.abort(), timeoutMs);
        res = await fetchImpl(TICKET_URL, {
          method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
          headers: {Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json'}, body: JSON.stringify(body), signal: ctl.signal,
        });
        bearer = null;
        text = await res.text();
      } catch {
        return fail(!live() ? 'cancelled' : ctl.signal.aborted ? 'timeout' : 'network');
      } finally { bearer = null; clock.clearTimeout(timer); }
      if (!live()) return fail('cancelled');
      const reply = parseTicketReply(res.status, text);
      if (!reply.ok) return fail(reply.code);
      // Race guard after the await: same session/character/revision and still the newest request, else the ticket is dropped
      // (it expires server-side; B1 also revokes an owner's older pending ticket on the next request).
      if (!same(prep, current())) return fail('identity');
      const config = Object.freeze({op, ...(op === 'join' ? {code} : {}), expected: prep.expected});
      return {ok: true, grant: Object.freeze({ticket: reply.ticket, expiresAt: wallNow() + reply.ttlMs - EXPIRY_MARGIN_MS}), config,
        characterId: prep.characterId, revision: prep.revision};
    } finally {
      if (pending === ctl) pending = null;
    }
  }
  /** Safe cancel: invalidates the in-flight request (any later result is discarded) and aborts the POST. */
  function cancel() {
    gen++;
    const p = pending;
    pending = null;
    try { p?.abort(); } catch {}
  }
  return Object.freeze({enter, cancel, get pending() { return pending !== null; }});
}
