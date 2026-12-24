// Night Rift growth PvP — Stage C1 Unity bridge for the growth mode (separate from ../pvp-unity/transport.mjs, which is unchanged).
// C2 native contract (not consumed by the current native build; hunt.html keeps growth disabled until C2):
//   NightRiftGrowth.prepare(config, claim) -> boolean   config {op[, code], expected}, claim() -> Promise<{ticket, expiresAt}|null>
//   ForestGrowthBootstrap() -> '{"version":3,"mode":"growth","kind",..}' once prepared ('{}' otherwise; never '' = PvE).
//   0.1.42: version 3 = the night-rift-growth-v3 snapshot contract (vis.chain hold, vis.effect.n); a native build expecting another version
//   refuses the boot (refresh-required) instead of rendering a mismatched contract.
//   ForestGrowthPoll()      -> latest sanitized snapshot JSON (protocol.toSnapshot / localSnapshot) or ''
//   ForestGrowthInput(raw)  -> same edges as v4: {"x","y","edge":"move"|"press"|"release"|"cancel"[,"slot"]} (Unity y up)
//   ForestGrowthLeave()
import {growthArena} from './client.mjs?v=cache061-motion043';
import {PAGES_ORIGIN, exactKeys, validExpected, validCode, localSnapshot, PX, FRAME_VERSION} from './protocol.mjs?v=cache061-motion043';

let prepared = null, session = null, bootstrap = '', latest = '';
const sentinel = '{}';

function reset() {
  if (!session) return;
  session.move = {x: 0, y: 0};
  session.hold = null;
}
function leave() {
  prepared = null;
  cancelHold();
  const old = session;
  session = null;
  latest = bootstrap = '';
  old?.client.disconnect();
}
function prepare(config, claim) {
  try {
    if (prepared || session || latest || globalThis.location.origin !== PAGES_ORIGIN || typeof claim !== 'function') return false;
    const join = config?.op === 'join';
    if (!exactKeys(config, ['op', 'expected', ...(join ? ['code'] : [])]) || !['quick', 'create', 'join'].includes(config.op) ||
        (join && !validCode(config.code)) || !validExpected(config.expected)) return false;
    const {kind, mask, loadout} = config.expected;
    const boot = JSON.stringify({version: FRAME_VERSION, mode: 'growth', kind, mask, loadout, width: 720, height: 450, pixelsPerUnit: 1 / PX});
    prepared = Object.seal({config, claim, boot, armed: false});
    return true;
  } catch { return false; }
}
function connect() {
  const {config, claim, boot} = prepared;
  prepared = null;
  try {
    const s = {move: {x: 0, y: 0}, hold: null, fighting: false};
    s.client = growthArena({
      controls: () => s.move,
      reset: () => { if (session === s) reset(); },
      render(snap) {
        if (session !== s) return;
        s.fighting = snap.state === 'fight';
        latest = JSON.stringify(snap);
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
  cancelHold();
  session?.client.cancel();
}
function cancelHold() {
  const s = session;
  if (!s) return;
  const hold = s.hold;
  s.move = {x: 0, y: 0};
  s.hold = null;
  if (hold) s.client.release(hold.token, true);
}
function input(raw) {
  const s = session;
  if (!s?.fighting || typeof raw !== 'string' || raw.length > 512) return;
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m) return;
  const {x, y, edge, slot} = m, slotted = Object.hasOwn(m, 'slot');
  if (!exactKeys(m, ['x', 'y', 'edge', ...(slotted ? ['slot'] : [])]) || ![x, y].every(v => Number.isFinite(v) && Math.abs(v) <= 1) ||
      !['move', 'press', 'release', 'cancel'].includes(edge) ||
      (slotted ? edge === 'move' || !Number.isInteger(slot) || slot < 1 || slot > 4 : edge !== 'move' && edge !== 'cancel')) return;
  if (edge === 'cancel') { if (!slotted || slot === s.hold?.slot) cancelHold(); return; }
  if (unfocused()) return;
  if ((edge === 'release' && s.hold?.slot !== slot) || (edge === 'press' && s.hold)) return;
  s.move = {x, y: -y};
  if (edge === 'press') {
    const token = s.client.action(slot);
    if (token !== undefined) s.hold = {token, slot};
  } else if (edge === 'release') {
    const {token} = s.hold;
    s.hold = null;
    s.client.release(token);
  }
}

globalThis.NightRiftGrowth = Object.freeze({prepare});
globalThis.ForestGrowthBootstrap = () => {
  if (prepared && !session) { prepared.armed = true; bootstrap = prepared.boot; }
  return bootstrap || sentinel;
};
globalThis.ForestGrowthPoll = () => {
  if (prepared?.armed && !connect()) latest = JSON.stringify(localSnapshot('offline'));
  const packet = latest;
  latest = '';
  if (!session) bootstrap = '';
  return packet;
};
globalThis.ForestGrowthInput = input;
globalThis.ForestGrowthLeave = leave;
globalThis.addEventListener('blur', interrupt);
globalThis.addEventListener('pagehide', interrupt);
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
