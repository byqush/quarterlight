// Pages for the handbook. Plain text: an empty line starts a paragraph, '- ' a list line, [[action.id]] becomes a key cap.

export const HELP = [
  {
    id: 'avatars:look', title: 'Be somebody', group: 'You',
    body: 'Press [[panel.avatars]], or use a dressing mirror, to choose who you are: a person, an alley cat, a robot, a star diver, a block golem or a paper lantern. Faces, hair and everyday clothes are free, all of them, always.\n\n'
      + 'Nobody sees anything before you press Done. Until then you can undo every step, or throw all of it away. If you reload the page in between, your unfinished look is still there.\n\n'
      + 'Outfits keeps six whole looks, clothes included, and puts any of them on in one go.',
  },
  {
    id: 'avatars:closet', title: 'Clothes and dyes', group: 'You',
    body: 'Closet shows what you own, and below it what you could own. Try on anything for as long as you like: you only pay when you press Buy.\n\n'
      + '- New colours cost nothing. Pick a thing you own and press Dye.\n- A finish, such as velvet or chrome, takes one pot. You can buy it right there.\n- Colours and finish belong to the thing. Give it away and they go with it.\n\n'
      + 'Some things cannot be worn by every body. A helmet does not go on over a helmet. They wait in the closet until you change.',
  },
  {
    id: 'avatars:hand', title: 'Something in your hand', group: 'You',
    body: 'A lantern, a sparkler, a megaphone: choose it in the Closet under In the hand, then press [[avatars.use]]. Everybody close by sees and hears it.\n\n'
      + 'Did you put something from your bag in your pocket? If it uses the same key, it goes first.',
  },
  {
    id: 'avatars:emotes', title: 'Say it without typing', group: 'People',
    body: 'Hold [[avatars.emotes]], point at a move and let go. A short tap repeats the last one. Four rings: Say it, Act, Dance, Together. On a phone, tap Emotes at the end of the keys on the right.\n\n'
      + 'High five, handshake, hug and swing dance take two. Stand close to somebody and offer one. It only starts when the other person says yes.\n\n'
      + 'When somebody asks you: [[avatars.yes]] is yes, [[avatars.no]] is no, and saying nothing is a no as well.\n\n'
      + 'Dances go on until you walk away. If holding a key is uncomfortable, Settings has a wheel that stays open.',
  },
];
