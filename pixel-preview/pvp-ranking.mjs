// Night Rift growth PvP — 0.1.67 ranked quick match + public leaderboard (launcher side). Pure helpers + one small board
// controller; no storage, no logging, no Firebase, no writes. Origins / ticket URL are reused BY REFERENCE (no copies):
//  growthMode:        page query -> cohort. No growth= at all -> r2 RANKED quick (the new default). Explicit ?growth=r2 ->
//                     the same. Explicit ?growth=r1 / ?growth=v3 (or any other growth= value) -> old compatibility, UNRANKED.
//  rankedTicketFetch: fetch adapter placed UNDER createR2Lobby's r2 adapter: exactly R2_TICKET_URL with a body op 'quick'
//                     goes to /growth/r2/ranked-ticket with the SAME init (auth, body, signal…); create / join / anything
//                     else is passed through unchanged. Resume uses createResumer directly and never passes through here.
//  parseLeaderboard:  strict GET /growth/r2/leaderboard reply -> frozen rows | null (fail closed).
//  rankingHtml:       escaped table HTML (순위 | 티어 | 아이디 | 점수 | 승 | 패 | 승률); 아이디 = in-game nickname only.
//  createRankBoard:   one GET at a time; the caller decides when (social entry / back from a match = forced / manual refresh).
import {WORKER_ORIGIN} from './pvp-growth/protocol.mjs?v=cache061-motion043';
import {R2_TICKET_URL, r2OptIn} from './pvp-growth-r2/protocol.mjs?v=r2-055';
import {r1OptIn} from './pvp-growth-r1/protocol.mjs?v=r1-048';

export const LEADERBOARD_URL = WORKER_ORIGIN + '/growth/r2/leaderboard';
export const RANKED_TICKET_URL = WORKER_ORIGIN + '/growth/r2/ranked-ticket';
export const RANK_LIMITS = Object.freeze({maxRows: 100, maxText: 65536, minNick: 2, maxNick: 12, timeoutMs: 8000, minGapMs: 2000});

const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const exact = (o, keys) => plain(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/** {cohort:'r2'|'r1'|'v3', ranked, diag}. Ranked only for the r2 cohort (default page or explicit growth=r2). */
export function growthMode(search) {
  const r1 = r1OptIn(search), r2 = r2OptIn(search);
  if (r1.r1) return Object.freeze({cohort: 'r1', ranked: false, diag: r1.diag});
  if (r2.r2) return Object.freeze({cohort: 'r2', ranked: true, diag: r2.diag});
  try {
    const q = new URLSearchParams(search), d = q.getAll('diag');
    if (q.getAll('growth').length === 0) return Object.freeze({cohort: 'r2', ranked: true, diag: d.length === 1 && d[0] === '1'});
  } catch {}
  return Object.freeze({cohort: 'v3', ranked: false, diag: false});
}

/** op of a JSON string body ('' when absent / not JSON / not a plain object). */
export function bodyOp(init) {
  if (!init || typeof init.body !== 'string' || init.body.length > 4096) return '';
  try { const o = JSON.parse(init.body); return plain(o) && typeof o.op === 'string' ? o.op : ''; } catch { return ''; }
}

/** Wraps the real fetch for createR2Lobby: only the r2 quick ticket is re-targeted to the ranked ticket route. */
export function rankedTicketFetch(fetchImpl) {
  if (typeof fetchImpl !== 'function') throw Error('ranked lobby: invalid fetch');
  return (url, init) => fetchImpl(url === R2_TICKET_URL && bodyOp(init) === 'quick' ? RANKED_TICKET_URL : url, init);
}

// Nickname: the backend's exact allowlist — 2..12 of Hangul syllables (U+AC00..U+D7A3) / ASCII letters / ASCII digits.
// Built from numeric code points so the pattern source stays pure ASCII: no literal line-separator / bidi / invisible
// characters can break the regex syntax or hide in it.
const NICK_RE = new RegExp('^[' + String.fromCharCode(0xAC00) + '-' + String.fromCharCode(0xD7A3) + 'A-Za-z0-9]{2,12}$', 'u');
const nickOk = v => typeof v === 'string' && NICK_RE.test(v);
// Tier: exactly one of the six backend tiers (lowercase, as the server emits them).
const TIER_KEYS = Object.freeze(['bronze', 'silver', 'gold', 'platinum', 'diamond', 'challenger']);
const tierOk = v => typeof v === 'string' && TIER_KEYS.includes(v);
const ROW_KEYS = ['rank', 'tier', 'nickname', 'points', 'wins', 'losses', 'winRate'];

/** Strict reply: exactly {ok:true, rows:[≤100 exact rows]}, row i has rank i+1 (1..N). Returns frozen rows or null. */
export function parseLeaderboard(status, text) {
  if (status !== 200 || typeof text !== 'string' || text.length > RANK_LIMITS.maxText) return null;
  let o;
  try { o = JSON.parse(text); } catch { return null; }
  if (!exact(o, ['ok', 'rows']) || o.ok !== true || !Array.isArray(o.rows) || o.rows.length > RANK_LIMITS.maxRows) return null;
  const out = [];
  for (const [i, r] of o.rows.entries()) {
    if (!exact(r, ROW_KEYS) || r.rank !== i + 1 || !tierOk(r.tier) || !nickOk(r.nickname) ||
        !int(r.points, 0, 1e9) || !int(r.wins, 0, 1e9) || !int(r.losses, 0, 1e9) ||
        typeof r.winRate !== 'number' || !Number.isFinite(r.winRate) || r.winRate < 0 || r.winRate > 100) return null;
    out.push(Object.freeze({rank: r.rank, tier: r.tier, nickname: r.nickname, points: r.points, wins: r.wins, losses: r.losses, winRate: r.winRate}));
  }
  return Object.freeze(out);
}

export const esc = v => String(v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

const TIERS = Object.freeze({bronze: '브론즈', silver: '실버', gold: '골드', platinum: '플래티넘', diamond: '다이아', challenger: '챌린저'});
/** {label, cls}: known English keys (any case) -> Korean label + color class; anything else -> escaped as-is, neutral class. */
export function tierView(t) {
  const k = String(t).toLowerCase();
  return Object.hasOwn(TIERS, k) ? {label: TIERS[k], cls: 'pr-t-' + k} : {label: String(t), cls: 'pr-t-other'};
}

/** Win rate from the server's authoritative `winRate` percentage (one decimal). Never derived from wins/losses: draws are
 *  counted server-side in the denominator but not exposed. '-' only for a non-number (direct rankingHtml misuse). */
export const winRateText = r => {
  const w = r?.winRate;
  return typeof w === 'number' && Number.isFinite(w) ? (Math.round(Math.min(100, Math.max(0, w)) * 10) / 10) + '%' : '-';
};

/** Display-only copy of the server's score rule (the server alone computes points; nothing here affects scoring). */
export const RANK_POLICY = Object.freeze({win: 16, loss: 12, draw: 0, repeatWin: 12, repeatAfter: 3});
// Static, state-independent markup placed between the header and the fixed-height body: identical in every load state,
// so it never shifts on the async swap. Collapsed by default; only a user tap expands it.
const POLICY_HTML = '<details class="pr-policy"><summary>점수 규칙</summary><p>일반전 승리 +' + RANK_POLICY.win +
  ' · 패배 −' + RANK_POLICY.loss + ' · 무승부 ' + RANK_POLICY.draw + '. 같은 상대 계정과 한국시간(KST) 하루 정상 승패 ' +
  RANK_POLICY.repeatAfter + '판 이후부터 승리 +' + RANK_POLICY.repeatWin + '. 기권 승리 +' + RANK_POLICY.repeatWin +
  ', 기권·무승부는 횟수에서 제외. 점수는 0 아래로 내려가지 않습니다.</p></details>';

/** state = {status:'idle'|'loading'|'ready'|'error', rows}. Bounded to RANK_LIMITS.maxRows rows. */
export function rankingHtml(state) {
  const st = state?.status, rows = Array.isArray(state?.rows) ? state.rows.slice(0, RANK_LIMITS.maxRows) : [];
  const busy = st === 'loading' || st === 'idle';
  let body;
  if (rows.length) {
    body = '<div class="pr-scroll" role="region" aria-label="PvP 랭킹 표" tabindex="0"><table class="pr-table"><thead><tr>' +
      '<th scope="col">순위</th><th scope="col">티어</th><th scope="col">아이디</th><th scope="col">점수</th><th scope="col">승</th><th scope="col">패</th><th scope="col">승률</th>' +
      '</tr></thead><tbody>' + rows.map(r => {
        const t = tierView(r.tier);
        return '<tr><td>' + esc(r.rank) + '</td><td><span class="pr-tier ' + t.cls + '">' + esc(t.label) + '</span></td>' +
          '<td class="pr-nick" title="' + esc(r.nickname) + '"><bdi>' + esc(r.nickname) + '</bdi></td><td>' + esc(r.points) + '</td><td>' + esc(r.wins) +
          '</td><td>' + esc(r.losses) + '</td><td>' + winRateText(r) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  } else {
    body = busy ? '' : '<p class="pr-msg">' + (st === 'error' ? '랭킹을 불러오지 못했습니다' : '아직 랭크 기록이 없습니다 · 빠른 대전으로 첫 순위에 도전하세요') + '</p>';
  }
  const note = busy ? '<p class="pr-msg pr-note" role="status">랭킹 불러오는 중…</p>' :
    st === 'error' && rows.length ? '<p class="pr-msg pr-note" role="status">새로고침 실패 · 이전 랭킹을 표시합니다</p>' : '';
  // .pr-body has a fixed CSS height in every state (loading/empty/error/populated) so the async swap never moves
  // content below the card (e.g. the quick-match button) under a finger; the table scrolls inside it.
  return '<section class="pvp-rank" aria-labelledby="prTitle"><div class="pr-head"><h3 id="prTitle">PvP 랭킹</h3>' +
    '<button id="rankRefresh" type="button"' + (busy ? ' disabled' : '') + '>새로고침</button></div>' + POLICY_HTML +
    '<div class="pr-body">' + note + body + '</div></section>';
}

/**
 * Board controller. load(): one strict GET (no credentials, no auth header) unless one is in flight or the last start was
 * < minGapMs ago; sets 'loading' synchronously (the caller's next render shows it) and calls onChange() only when it settles,
 * so rendering never starts another fetch. A failed refresh keeps the previous rows.
 */
export function createRankBoard({fetch: fetchImpl, onChange = () => {}, now = () => Date.now(), clock = globalThis, timeoutMs = RANK_LIMITS.timeoutMs}) {
  if (typeof fetchImpl !== 'function') throw Error('rank board: invalid fetch');
  const state = {status: 'idle', rows: []};
  let inFlight = false, pending = false, last = -Infinity;
  // load({force:true}) (back from a match) skips the minGapMs throttle; while a GET is in flight it queues exactly ONE
  // follow-up GET (repeated forces coalesce), started right after the current one settles. Never loops.
  async function load(opts) {
    const force = opts?.force === true;
    if (inFlight) { if (force) pending = true; return false; }
    if (!force && now() - last < RANK_LIMITS.minGapMs) return false;
    inFlight = true; last = now(); state.status = 'loading';
    const ctl = new AbortController(), timer = clock.setTimeout(() => ctl.abort(), timeoutMs);
    let rows = null;
    try {
      const res = await fetchImpl(LEADERBOARD_URL, {method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: ctl.signal});
      rows = parseLeaderboard(res.status, await res.text());
    } catch { rows = null; } finally { clock.clearTimeout(timer); inFlight = false; }
    if (rows) { state.rows = rows; state.status = 'ready'; } else state.status = 'error';
    if (pending) { pending = false; return load({force: true}); } // the queued fresh GET; its settle calls onChange
    try { onChange(); } catch {}
    return true;
  }
  return {state, load, html: () => rankingHtml(state)};
}
