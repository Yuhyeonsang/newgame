// Night Rift growth PvP — 0.1.55 CANDIDATE r2 Unity bridge (OPT-IN ONLY: hunt.html loads it instead of the r1 / v3 bridge only
// when the parent lobby opened with ?growth=r2 minted the ticket). ../pvp-growth-r1/transport.mjs and ../pvp-growth/transport.mjs
// are unchanged. Same native ABI as r1 (ForestGrowth.jslib + ForestReplay.jslib, unchanged; native boot = the r1 string, the
// browser <-> native wire is identical) plus ForestLifecycle.jslib ForestGrowthLink (HUD only).
// Differences from r1 (whose blur / pagehide / hidden handler CANCELS the match):
//  - hidden / pagehide / freeze during a fight -> client.away() (server zeroes input at once; grace), never a cancel;
//  - visible again -> client.shown() (same socket: back; dead socket: resume through the parent's RiftGrowthResume);
//  - blur alone (still visible) is NOT away: the native focus path already drops local input (CancelPvp, unchanged);
//  - Screen Wake Lock while a session is connecting / queued / hosting / fighting; released on any terminal and on leave;
//  - ForestGrowthLeave (the launcher's back / home = explicit leave) -> client.leave() = forfeit in a fight.
import {r2Arena} from './client.mjs?v=r2-055';
import {R1_BOOT} from './protocol.mjs?v=r2-055';
import {PAGES_ORIGIN, exactKeys, validExpected, validCode, localSnapshot, PX, FRAME_VERSION} from '../pvp-growth/protocol.mjs?v=cache061-motion043';
import {createScreenLifecycle} from '../lifecycle/screen.mjs?v=055';

let prepared = null, session = null, last = null, bootstrap = '', latest = '', latestRp = null, shownRp = '', diag = false, wasHidden = false;
const sentinel = '{}';
const nowMs = () => performance.now();
const lc = createScreenLifecycle({onChange: () => sync()});
const hiddenNow = () => { const s = lc.state(); return s.hidden || s.gone || s.frozen; };

function sync() {
  const h = hiddenNow();
  if (h === wasHidden) return;
  wasHidden = h;
  if (!session) return;
  if (h) session.client.away(); else session.client.shown();
}
function leave() {
  prepared = null;
  const old = session;
  session = null;
  latest = bootstrap = shownRp = '';
  latestRp = null;
  lc.setActive(false);
  old?.client.leave();
}
function prepare(config, claim, opts, resume) {
  try {
    if (prepared || session || latest || globalThis.location.origin !== PAGES_ORIGIN || typeof claim !== 'function' || typeof resume !== 'function') return false;
    if (opts !== undefined && !(exactKeys(opts, ['diag']) && typeof opts.diag === 'boolean')) return false;
    const join = config?.op === 'join';
    if (!exactKeys(config, ['op', 'expected', ...(join ? ['code'] : [])]) || !['quick', 'create', 'join'].includes(config.op) ||
        (join && !validCode(config.code)) || !validExpected(config.expected)) return false;
    const {kind, mask, loadout} = config.expected;
    const boot = JSON.stringify({version: FRAME_VERSION, mode: 'growth', kind, mask, loadout, width: 720, height: 450, pixelsPerUnit: 1 / PX});
    prepared = Object.seal({config, claim, resume, boot, armed: false, replay: false});
    diag = opts?.diag === true;
    return true;
  } catch { return false; }
}
function connect() {
  const {config, claim, resume, boot} = prepared;
  prepared = null;
  try {
    const s = {};
    s.client = r2Arena({
      resume: cap => resume(cap),
      visible: () => !hiddenNow(),
      render(snap, rp) {
        if (session !== s) return;
        latest = JSON.stringify(snap);
        latestRp = rp;
        if (!['connecting', 'queue', 'host', 'fight'].includes(snap.state)) {
          session = null;
          lc.setActive(false);
        }
      },
    });
    session = last = s;
    bootstrap = boot;
    lc.setActive(true);
    wasHidden = hiddenNow();
    void s.client.start({op: config.op, ...(config.op === 'join' ? {code: config.code} : {}), expected: config.expected, claim});
    return true;
  } catch {}
  leave();
  return false;
}

globalThis.NightRiftGrowth = Object.freeze({prepare});
globalThis.ForestGrowthBootstrap = () => {
  if (prepared && !session) { prepared.armed = true; bootstrap = prepared.boot; }
  return bootstrap || sentinel;
};
globalThis.ForestReplayBootstrap = () => {
  if (!prepared?.armed || session) return '';
  prepared.replay = true;
  return R1_BOOT;
};
globalThis.ForestGrowthPoll = () => {
  if (prepared?.armed) {
    if (!prepared.replay) {                       // native build without the replay bridge: refuse BEFORE any ticket claim / socket
      prepared = null;
      bootstrap = '';
      latest = JSON.stringify(localSnapshot('protocol'));
      latestRp = null;
    } else if (!connect()) latest = JSON.stringify(localSnapshot('offline'));
  }
  const packet = latest;
  shownRp = packet && latestRp ? JSON.stringify({...latestRp, rx: undefined, age: Math.round(nowMs() - latestRp.rx)}) : '';
  latest = ''; latestRp = null;
  if (!session) bootstrap = '';
  return packet;
};
globalThis.ForestReplayState = () => shownRp;
globalThis.ForestReplayCmd = raw => { session?.client.cmd(raw); };
globalThis.ForestReplayDiag = () => diag === true;
globalThis.ForestGrowthInput = () => {};
globalThis.ForestGrowthLeave = leave;
globalThis.ForestGrowthLink = () => { try { return last?.client.linkView() ?? ''; } catch { return ''; } };
