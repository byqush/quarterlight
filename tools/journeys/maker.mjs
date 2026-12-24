// Somebody makes a game without writing a line: a button that opens a door, a course against the clock, and a friend whose time stands on the board.
import { makeWorld, openTheDoors, throughTheAtlas } from './kit.mjs';

const NAME = 'Nine Lamps', GAME = 'ONCE ACROSS', FLOOR = 8, LANE = 44;       // the Studio is an open floor at height 8; the course runs north along x = 44
const START = [LANE, 54], GATE = [LANE, 47], FINISH = [LANE, 38], CABINET = [LANE - 6, 56];

let ann, bob, dot, home, shelfOpened = false;

/** Takes a machine from the shelf, puts it down where it belongs, and puts the rest away. Answers the saved thing. */
async function machine(j, type, title, [x, z]) {
  await ann.do(`key ${shelfOpened ? 'q' : 'n'}`, 'until "Machines and games" 5000', 'wait 500');
  shelfOpened = true;
  await ann.write('Search machines and games', title);
  await ann.do('wait 500', `press "${title}"`, 'wait 500', `face ${x} ${FLOOR} ${z}`, 'wait 250', 'click', 'wait 500', 'click right', 'wait 500');
  return j.expect(p => `${title} is saved at ${p.x} ${p.y} ${p.z}`, () => j.truth.props(home.id, type).find(p => Math.hypot(p.x - x, p.z - z) < 1));
}

export default {
  id: 'maker', title: '3. Game maker',
  steps: [
    {
      id: 'floor', title: 'Makes an empty floor to build a game on',
      async run(j) {
        ann = await j.person('Ann', { as: true });
        await ann.arrives('overglass');
        j.a = j.truth.user('Ann').id;
        await makeWorld(ann, 'Studio', NAME);
        home = await j.expect(`${NAME} belongs to Ann`, () => { const w = j.truth.world(NAME); return w?.owner_id === j.a && w; });
        await ann.do('wait 1200');
        await ann.ownEyes();
      },
    },
    {
      id: 'wire', title: 'Wires a button to a door',
      async run(j) {
        j.button = await machine(j, 'logic:button', 'Button', [62, 58]);
        j.door = await machine(j, 'logic:door', 'Sliding door', [65, 57]);
        await ann.do(`face 62 ${FLOOR + 0.6} 58`, 'wait 400', 'click', 'wait 400', `face 65 ${FLOOR + 1} 57`, 'wait 500', 'click');
        await j.expect(w => `a wire is saved: ${w.o} at the button leads to ${w.i} at the door`, () => j.truth.props(home.id, 'logic:button')[0]?.data.wires?.find(w => w.to === j.door.id && w.o === 'pressed'));
        await ann.do('wait 500');
        await ann.picture('wired');
      },
    },
    {
      id: 'course', title: 'Sets up a course against the clock',
      async run(j) {
        // From the far end to the near one, so that she never walks through a gate that already counts.
        await ann.do('key n', 'wait 400', `walk ${LANE} 49`, 'key n', 'wait 500');
        await machine(j, 'logic:finish', 'Finish line', FINISH);
        await ann.do('key n', 'wait 300', `walk ${LANE} 56`, 'key n', 'wait 500');
        await machine(j, 'logic:checkpoint', 'Checkpoint', GATE);
        await ann.do('key n', 'wait 300', `walk ${LANE} 62`, 'key n', 'wait 500');
        await machine(j, 'logic:start', 'Start line', START);
        j.cabinet = await machine(j, 'logic:game', 'Game cabinet', CABINET);
        await ann.do(`face ${CABINET[0]} ${FLOOR + 1} ${CABINET[1]}`, 'wait 500', 'key e', 'wait 900');
        await ann.write('Name', GAME);
        await ann.do('key Enter', 'wait 300');
        await j.expect(`the cabinet is saved as a run against the clock with the name ${GAME}`, () => { const p = j.truth.props(home.id, 'logic:game')[0]; return p?.data.title === GAME && p.data.kind === 'run'; });
        await ann.clear();
        await ann.do('key n', 'wait 300', `walk ${LANE + 5} 62`, `face ${LANE - 1} ${FLOOR + 1.5} 48`, 'wait 600');
        await ann.picture('the course');
      },
    },
    {
      id: 'open', title: 'Opens the doors to everybody',
      async run(j) {
        await openTheDoors(ann);
        await j.expect(`${NAME} is open to everybody`, () => j.truth.world(home.id).visibility === 'public');
        await ann.clear();
      },
    },
    {
      id: 'visitor', title: 'A stranger finds it and opens the door',
      async run(j) {
        bob = await j.person('Bob', { as: true });
        await bob.arrives('overglass');
        j.b = j.truth.user('Bob').id;
        await bob.do('wait 800');
        await throughTheAtlas(bob, NAME);
        await bob.arrives(NAME, 45000);
        await j.expect(`Bob is counted as a visitor of ${NAME}`, () => j.truth.visited(home.id, j.b));
        dot = await j.witness('Dot', { keepChunks: false });
        await dot.enter(home.id);
        dot.clear();
        await bob.do('wait 500', 'walk logic:button', 'face logic:button', 'wait 400', 'key e');
        await j.expect('the server tells everybody in the room that the door is open', () => dot.next('state', d => d.key.endsWith(j.door.id) && d.value?.open === true, 3000));
        await bob.do('wait 1000', `face 65 ${FLOOR + 1} 57`, 'wait 300');
        await bob.picture('the door is open');
      },
    },
    {
      id: 'run', title: 'The stranger runs the course and lands on the board',
      async run(j) {
        await bob.do(`walk ${LANE} 60`, `walk ${CABINET[0]} ${CABINET[1] + 1.8}`, 'face logic:game', 'wait 300', 'key e', 'wait 700', `walk ${LANE} 57`, `walk ${LANE} 35`);
        const row = await j.expect(r => `the board of ${GAME} holds Bob with ${(r / 1000).toFixed(2)} s`, () => j.truth.score(`logic:${j.cabinet.id}`, j.b));
        if (row < 1500 || row > 60000) throw new Error(`Bob ran 20 metres and the board says ${row} ms`);
        await bob.do('wait 700');
        await bob.picture('the ticket');
        await j.expect('the cabinet shows the time of Bob as the best one to everybody', () => dot.next('state', d => d.key.endsWith(j.cabinet.id) && d.value?.best?.id === j.b && d.value.best.s === row, 3000).catch(() => dot.got('state').some(d => d.key.endsWith(j.cabinet.id) && d.value?.best?.s === row)));
      },
    },
  ],
};
