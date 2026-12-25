// Night Rift growth PvP — 0.1.65 CANDIDATE r2 Unity bridge = ./transport.mjs (0.1.55, retained unchanged: an old cached
// hunt.html still imports it and still boots the native with R1_BOOT) with the explicit-edge-aim capability:
//  - ForestReplayBootstrap answers R2_AIM_BOOT ({"replay":"r1","mob":1,"aim":1}) instead of R1_BOOT;
//  - capability fence: a 0.1.65+ native build accepts that exact string and then (same ReplayBoot call, before its first
//    ForestGrowthPoll) calls ForestReplayDiag. A pre-0.1.65 build (stale cached Build/ with a new hunt.html) compares its boot
//    strings exactly, refuses this one and never calls ForestReplayDiag -> ForestGrowthPoll fails closed ('protocol') BEFORE any
//    ticket claim / socket (no admission spent, no fight that the native could not drive);
//  - commands go through client-065 (cmdOutAim: optional press / release aim, otherwise exactly cmdOut).
// Everything else (lifecycle away / back / leave, wake lock, HUD link) is a verbatim copy of ./transport.mjs.
import {r2Arena} from './client-065.mjs?v=r2-065';
import {R2_AIM_BOOT} from './protocol-065.mjs?v=r2-065';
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
    prepared = Object.seal({config, claim, resume, boot, armed: false, replay: false, aim: false});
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
  return R2_AIM_BOOT;
};
globalThis.ForestGrowthPoll = () => {
  if (prepared?.armed) {
    if (!prepared.replay || !prepared.aim) {      // no replay bridge, or a native build that refused the aim boot: refuse BEFORE any claim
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
// Called by the native ONLY after it accepted the replay boot (ForestReplay.cs ReplayBoot: replay && ForestReplayDiag()). Here it
// doubles as the aim-capability acknowledgement (see the header); the answer itself is unchanged.
globalThis.ForestReplayDiag = () => {
  if (prepared?.armed && prepared.replay && !session) prepared.aim = true;
  return diag === true;
};
globalThis.ForestGrowthInput = () => {};
globalThis.ForestGrowthLeave = leave;
globalThis.ForestGrowthLink = () => { try { return last?.client.linkView() ?? ''; } catch { return ''; } };
