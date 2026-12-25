// Night Rift growth PvP — 0.1.65 CANDIDATE r2 explicit skill edge heading (browser side). NEW versioned module: the 0.1.55
// ./protocol.mjs, ./client.mjs, ./transport.mjs and ../pvp-growth-r1/* are retained byte-for-byte (an old cached hunt.html keeps
// loading them and keeps the old wire). Only the 0.1.65 hunt.html imports ./transport-065.mjs, which uses this module.
//
// Wire addition (r2 only; worker growth-055 parseR2Client): a press / release act MAY carry ONE `aim` = finite radians,
// |aim| <= AIM_MAX (server-axes atan2 of the native edge heading, 1e-6 rad). Never on cancel, never on the cmd itself.
// Every old command shape is produced exactly as the r1 cmdOut.
import {exactKeys} from '../pvp-growth/protocol.mjs?v=cache061-motion043';
import {cmdOut, R1_LIMITS} from './protocol.mjs?v=r2-055';

export * from './protocol.mjs?v=r2-055';
/** = worker growth-042 AIM_MAX (pi rounded up at 1e-4: a 1e-6-rounded atan2 of +-pi still passes). */
export const AIM_MAX = 3.1416;
/** Native opt-in string of a 0.1.65+ build: r1 replay + mob anticipation + explicit edge aim. A pre-0.1.65 native build compares
 *  its boot strings exactly, refuses this one and never calls ForestReplayDiag (the transport fails closed before any claim). */
export const R2_AIM_BOOT = '{"replay":"r1","mob":1,"aim":1}';
/** Native command JSON with an aim is at most ~30 bytes longer than the r1 bound. */
export const AIM_LIMITS = Object.freeze({maxCmdIn: R1_LIMITS.maxCmdIn + 32});

const aimOk = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= AIM_MAX;

/**
 * cmdOut + the optional act aim. No aim anywhere = exactly cmdOut(raw, last). An aim on a press / release act (finite, bounded)
 * is kept; an aim on cancel, an out-of-range / non-number aim or any other extra key = null (fail closed, nothing sent).
 */
export function cmdOutAim(raw, last) {
  if (typeof raw !== 'string' || raw.length > AIM_LIMITS.maxCmdIn) return null;
  let m;
  try { m = JSON.parse(raw); } catch { return null; }
  const a = m !== null && typeof m === 'object' && !Array.isArray(m) ? m.act : undefined;
  if (!(a !== null && typeof a === 'object' && !Array.isArray(a) && Object.hasOwn(a, 'aim'))) return raw.length > R1_LIMITS.maxCmdIn ? null : cmdOut(raw, last);
  if (!exactKeys(a, ['k', 'slot', 'aim']) || a.k === 'cancel' || !aimOk(a.aim)) return null;
  const {aim, ...plainAct} = a;
  const base = cmdOut(JSON.stringify({...m, act: plainAct}), last);
  return base && base.act ? {...base, act: {...base.act, aim}} : null;
}
