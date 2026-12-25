// Night Rift growth PvP — 0.1.55 CANDIDATE r2 client link state (pure; no imports, no network, no storage, no logging).
// Tracks, for ONE match, the in-memory resume capability and the local view of an absence. The server is authoritative:
// this only decides when the client may try, and what the HUD shows. The capability lives in this closure only (never in a
// URL, frame, log, storage, DOM or postMessage). It is KEPT across resume attempts of one absence (the server does not consume
// it on a resume POST, so a lost reply / failed handshake can retry) and replaced only by the server's rotated {r:2, cap}, or
// dropped (dropCap) once a resumed socket delivered authoritative state without a rotation (resume bound reached).
// attempts = resume POSTs per absence (= server RESUME.claimsPerAbsence).
export const LINK = Object.freeze({graceMs: 10000, maxResumes: 2, retryMs: 700, attempts: 4});
const CAP_RE = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
export const capOk = v => typeof v === 'string' && CAP_RE.test(v);

export function createLink({graceMs = LINK.graceMs, maxResumes = LINK.maxResumes} = {}) {
  let cap = null, away = null, resuming = false, resumes = 0, ended = false, peer = 0, end = '';
  return Object.freeze({
    /** Server {r:2, cap}: the newest capability replaces any older one (the server rotates on every attach). */
    setCap(v) { if (!ended && capOk(v)) cap = v; return cap === v; },
    /** For one resume POST. Kept for a retry inside the same deadline (the server refuses it once a resumed socket has
     *  acknowledged the rotated capability, so a retry can never resume twice). */
    peekCap: () => cap,
    /** Forget the capability (resumed without a rotation: nothing left to present). */
    dropCap() { cap = null; },
    hasCap: () => cap !== null,
    /** Hidden page or lost socket: one local deadline per absence (never extended by a later signal). */
    absent(t) { if (ended) return false; if (!away) away = {until: t + graceMs}; return true; },
    /** Same socket visible again, or a resumed socket delivered a fight frame: present. */
    present() { away = null; resuming = false; },
    beginResume() { resuming = true; },
    failResume() { resuming = false; },
    attached() { resumes++; away = null; resuming = false; },
    canResume(t) { return !ended && !!away && t < away.until && cap !== null && resumes < maxResumes; },
    expired(t) { return !!away && t >= away.until; },
    get away() { return away !== null; },
    get resuming() { return resuming; },
    deadline: () => (away ? away.until : null),
    setPeer(ms) { peer = Number.isInteger(ms) && ms >= 0 && ms <= graceMs ? ms : 0; },
    finish(why = '') { ended = true; cap = null; away = null; resuming = false; end = why === 'forfeit' ? 'forfeit' : ''; },
    /** HUD JSON for ForestGrowthLink (bounded integers only). */
    view(t) {
      const left = away ? Math.max(0, Math.min(graceMs, Math.round(away.until - t))) : 0;
      return JSON.stringify({link: away ? (resuming ? 'resuming' : 'away') : 'live', left, peer, end});
    },
  });
}
