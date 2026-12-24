// Somebody who wants to know who Ida was. The Hunt comes with wave 3: until then this is the list of what will be played, and what has to be
// known to write it. Whoever builds the Hunt turns "todo" into "run". The answers must never be readable in a browser, so no step may look there.
let ann;

export default {
  id: 'seeker', title: '5. Seeker',
  steps: [
    {
      id: 'arrival', title: 'Arrives in the city Ida left behind',
      async run(j) {
        ann = await j.person('Ann', { as: true });
        await ann.arrives('overglass');
        await j.expect('Ann is counted as a visitor of Overglass', () => j.truth.visited(j.truth.world('overglass').id, j.truth.user('Ann').id));
        await ann.do('wait 1500');
        await ann.picture('arrival');
      },
    },
    { id: 'trace', title: 'Finds a trace of Ida', needs: ['hunt'], todo: 'Not written: where the first trace lies. The proof has to be hunt:clue for Ann, once and never twice.' },
    { id: 'journal', title: 'Opens the journal and reads it there', needs: ['hunt'], todo: 'Not written: what the journal (key J) shows of a clue.' },
    { id: 'nerve', title: 'Solves the trial of nerve', needs: ['hunt', 'race', 'world:chutes'], todo: 'Not written: how it is solved. The proof has to be hunt:quarter for Ann, after a race:mile.' },
    { id: 'memory', title: 'Solves the trial of memory', needs: ['hunt', 'world:repair-shop'], todo: 'Not written: how it is solved. The proof has to be hunt:quarter for Ann.' },
    { id: 'craft', title: 'Solves the trial of craft', needs: ['hunt', 'world:unfinished'], todo: 'Not written: how it is solved. The proof has to be hunt:quarter for Ann.' },
    { id: 'fourth', title: 'Is given the fourth quarter by somebody else', needs: ['hunt'], todo: 'Not written: how it is handed over. The proof has to be hunt:given from Bob to Ann, and that Ann could not use her own.' },
    { id: 'finale', title: 'Starts the last cabinet', needs: ['hunt'], todo: 'Not written: where it stands. The proof has to be hunt:finale for Ann, and refused with three quarters.' },
  ],
};
