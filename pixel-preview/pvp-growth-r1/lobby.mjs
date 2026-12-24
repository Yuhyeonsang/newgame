// Night Rift growth PvP — 0.1.48 r1 lobby = the EXISTING growth lobby (../pvp-growth/lobby.mjs, unchanged, by reference) with
// only its ticket URL re-targeted to POST /growth/r1/ticket (./protocol.mjs r1TicketFetch). Same flush + exact re-read,
// same identity checks, same Firebase ID token in a local only, same body {op, characterId, expectedRevision[, code]}.
import {createGrowthLobby, socialModel} from '../pvp-growth/lobby.mjs?v=cache061-motion043';
import {r1TicketFetch} from './protocol.mjs?v=r1-048';

export {socialModel};
export function createR1Lobby({fetch: fetchImpl, ...rest}) {
  return createGrowthLobby({...rest, fetch: r1TicketFetch(fetchImpl)});
}
