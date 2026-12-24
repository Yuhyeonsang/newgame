// Night Rift growth PvP — 0.1.48 r1 Unity bridge (OPT-IN ONLY; loaded by hunt.html instead of ../pvp-growth/transport.mjs only
// when the lobby page was opened with ?growth=r1 AND the ticket was minted by the r1 lobby). ../pvp-growth/transport.mjs is unchanged.
// Same native growth ABI as v3 (ForestGrowth.jslib, unchanged) + the native r2 replay bridge (ForestReplay.jslib):
//   NightRiftGrowth.prepare(config, claim, opts) -> boolean   config {op[, code], expected} exactly as v3; opts {diag:boolean}
//   ForestGrowthBootstrap() -> the SAME version-3 growth boot (kind/mask/loadout from the real selected gear) or '{}'
//   ForestReplayBootstrap() -> '{"replay":"r1","mob":1}' while the prepared boot is armed, else ''
//   ForestGrowthPoll()      -> latest sanitized v3 snapshot or ''. The socket (and the one-shot ticket claim) starts on the first
//                              poll ONLY if the native build answered ForestReplayBootstrap; a build without the r1 bridge gets a
//                              'protocol' (refresh-required) state and the ticket is never claimed or sent (fail closed).
//   ForestReplayState()     -> rp of the packet the LAST poll returned, + {gap, age} ms; or ''
//   ForestReplayCmd(json)   -> native sampler command; strictly validated by ./client.mjs, sent as {op:'cmd', ...}
//   ForestReplayDiag()      -> true only with the explicit ?diag=1 opt-in (local on-device overlay; nothing is uploaded)
//   ForestGrowthInput()     -> ignored (r1 edges travel inside commands)          ForestGrowthLeave() -> close
import {replayArena} from './client.mjs?v=r1-048';
import {R1_BOOT} from './protocol.mjs?v=r1-048';
import {PAGES_ORIGIN, exactKeys, validExpected, validCode, localSnapshot, PX, FRAME_VERSION} from '../pvp-growth/protocol.mjs?v=cache061-motion043';

let prepared = null, session = null, bootstrap = '', latest = '', latestRp = null, shownRp = '', diag = false;
const sentinel = '{}';
const nowMs = () => performance.now();

function leave() {
  prepared = null;
  const old = session;
  session = null;
  latest = bootstrap = shownRp = '';
  latestRp = null;
  old?.client.disconnect();
}
function prepare(config, claim, opts) {
  try {
    if (prepared || session || latest || globalThis.location.origin !== PAGES_ORIGIN || typeof claim !== 'function') return false;
    if (opts !== undefined && !(exactKeys(opts, ['diag']) && typeof opts.diag === 'boolean')) return false;
    const join = config?.op === 'join';
    if (!exactKeys(config, ['op', 'expected', ...(join ? ['code'] : [])]) || !['quick', 'create', 'join'].includes(config.op) ||
        (join && !validCode(config.code)) || !validExpected(config.expected)) return false;
    const {kind, mask, loadout} = config.expected;
    const boot = JSON.stringify({version: FRAME_VERSION, mode: 'growth', kind, mask, loadout, width: 720, height: 450, pixelsPerUnit: 1 / PX});
    prepared = Object.seal({config, claim, boot, armed: false, replay: false});
    diag = opts?.diag === true;
    return true;
  } catch { return false; }
}
function connect() {
  const {config, claim, boot} = prepared;
  prepared = null;
  try {
    const s = {fighting: false};
    s.client = replayArena({
      render(snap, rp) {
        if (session !== s) return;
        s.fighting = snap.state === 'fight';
        latest = JSON.stringify(snap);
        latestRp = rp;
        if (!['connecting', 'queue', 'host', 'fight'].includes(snap.state)) {
          session = null;
          s.client.disconnect();
        } else if (s.fighting && unfocused()) interrupt();
      },
    });
    session = s;
    bootstrap = boot;
    void s.client.start({op: config.op, ...(config.op === 'join' ? {code: config.code} : {}), expected: config.expected, claim});
    return true;
  } catch {}
  leave();
  return false;
}
const unfocused = () => document.hidden || document.hasFocus?.() === false;
function interrupt() {
  if (prepared) { prepared = null; bootstrap = ''; }
  session?.client.cancel();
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
    if (!prepared.replay) {                       // native build without the r1 bridge: refuse BEFORE any ticket claim / socket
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
globalThis.addEventListener('blur', interrupt);
globalThis.addEventListener('pagehide', interrupt);
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
