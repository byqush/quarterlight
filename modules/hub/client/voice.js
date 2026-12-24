// What the city says: the great sign, the screens, the tape, and the light that comes towards whoever arrives. Owner: W12.3.
import { PROP } from '../shared/ids.js';
import { createArrival } from './voice/arrival.js';
import { createBoards } from './voice/boards.js';

export function create(hub) {
  const { app } = hub;
  // These things have no body of their own: all of one kind are drawn together by boards.js, with one call.
  for (const type of [PROP.greatSign, PROP.screen, PROP.tape]) app.props.model(type, { build: kit => kit.group() });
  const boards = createBoards(hub), arrival = createArrival(hub, boards);
  hub.whileInCity(() => {
    const offBoards = boards.enter(), offArrival = arrival.enter();
    return () => { offArrival(); offBoards(); };
  });
  app.provide('hub.voice', { boards, arrival });          // for the tests of this part
  return {};
}
