// Pages for the handbook. A body is plain text: an empty line starts a new paragraph, "- " a line of a list,
// and [[action.id]] becomes the key of that action on the device in use.

export default function (reg) {
  reg.kind('help').addAll([
    {
      id: 'shell:start', title: 'Getting around', group: 'Start here',
      body: 'Walk with the four walking keys and look around with the mouse. [[jump]] jumps; keep it held in the air and you glide. [[sprint]] runs.\n\n'
        + 'Look at something close by. If it can be used, a sign names the key, usually [[interact.use]].\n\n'
        + 'The strip at the top is a compass. It shows doors, friends, and where you are headed.',
    },
    {
      id: 'shell:screen', title: 'What is on the screen', group: 'Start here',
      body: '- Top left: the world you are in, and the people you travel with.\n- Top: the compass and what to do next.\n- Top right: your coins.\n- Bottom: the thing you can use right now.\n\n'
        + 'Hold [[shell.people]] to see everybody who is here. [[ui.hide]] hides the whole interface, and shows it again.',
    },
    {
      id: 'shell:comfort', title: 'Make it comfortable', group: 'Start here',
      body: 'Open the menu and choose Settings. You can change the size of the text, the colours, the captions for sounds, how much the picture moves, and every single key.',
    },
  ]);
}
