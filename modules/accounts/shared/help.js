// Pages of the handbook. An empty line starts a new paragraph, "- " a line of a list, [[action.id]] becomes the key of that action.

export const HELP = [
  {
    id: 'accounts:name', title: 'Keeping your name', group: 'You',
    body: 'You came in with nothing but a name, and that is enough to play. But only this browser knows you. Open the menu, choose You, then Sign-in, and give the name a password: now it is yours, on every browser that can reach this place.\n\n'
      + 'Nobody can send you a forgotten password, because nobody here knows your e-mail address. Print a recovery code instead and keep the paper. If the password is ever gone, type the code in its place. It works once, then you choose a new password and print a new code. Without the paper, ask whoever runs this place: they can give your name a new password on their computer.\n\n'
      + 'The same page shows every browser in which you are signed in. Sign out the ones you do not want. A new password signs out all the others at once, and ends the recovery code you had printed. Print a new one then.\n\n'
      + 'You can also leave for good. Before anything happens you read exactly what goes and what stays.',
  },
  {
    id: 'accounts:card', title: 'Your card and your badges', group: 'You',
    body: 'Press [[interact.use]] beside somebody and choose Look at the card. You see who they are, where they are, and the worlds they made. A marquee on the card is a door: press it.\n\n'
      + 'You make your own card under You, Your card: the name, three initials for the score boards, a colour, a few words.\n\n'
      + 'Badges are pins for things you really did. None can be bought and none comes from waiting. The page Badges shows how far you are, and lets you put three of them on your card. A few badges are secret.',
  },
  {
    id: 'accounts:block', title: 'Blocking, and who may reach you', group: 'Peace and quiet',
    body: 'Somebody spoils your evening? Press [[interact.use]] beside them, then choose More and Block. They disappear from your screen, and neither of you hears the other any more. They are not told, and in public places they can still see you.\n\n'
      + 'To undo it, open You, then Privacy. The same page decides who may whisper to you, invite you, offer you a trade, and see which world you are in: everyone, friends, or nobody.\n\n'
      + 'Moderators and admins stay visible when you block them, so that they can do their work. Only whispers and letters between you stop.',
  },
  {
    id: 'accounts:report', title: 'Reporting somebody', group: 'Peace and quiet',
    body: 'If blocking is not enough, choose Report. It is under More too, beside Block. Pick what happened and send it. There is no need to copy what was said: the server adds what you heard from that person in the last ten minutes, and nobody can invent a quote. Something else happened later? Report them again: it is added to what you have sent.\n\n'
      + 'The report lands on the Front desk, where the people who look after this place decide. You hear when it was looked at, but not what was done.\n\n'
      + 'Nobody is ever shown a report about themselves, or told that there was one, not even whoever runs this place. If nobody else could read yours, the form says so before you send it.\n\n'
      + 'Whoever is warned, muted, sent out or banned always reads the reason, and until when. Somebody who is muted can go on playing and building, but not write: no chat, no letters, no new words on a card, a sign or a world.',
  },
  {
    id: 'accounts:desk', title: 'Looking after this place', group: 'Peace and quiet',
    body: 'Whoever makes the first account on the computer that runs this place looks after it, as its admin. Accounts made on other computers never get that by themselves. An admin can make others moderators: open the Front desk in the menu, look somebody up under People, and choose a role at the bottom of their page. A guest needs a password first.\n\n'
      + '- Reports shows what is waiting, with what the server heard, and suggests what you could do.\n'
      + '- People finds anybody by name: what happened so far, their worlds, and what can be done.\n'
      + '- Running lists every mute and ban that still holds. Lift ends it early.\n'
      + '- Log keeps everything staff have done. Nobody can change or delete a line, not even an admin. Going back to an earlier copy of this place takes back what was written after it, and the log says when that happened.\n\n'
      + 'A report about yourself is not on your desk, not in your count and not in your log, whatever your role. So do not do this alone: make somebody you trust a moderator.\n\n'
      + 'Moderators cannot act against each other. Only an admin can, and nobody can act on themselves.',
  },
];
