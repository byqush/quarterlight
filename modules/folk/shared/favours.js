// The small favours people of the city ask for. Each leads into another part of the platform, and the server alone sees whether it is done
// (server/favours.js counts, `key` says what). Owner after the skeleton: W19.4.
//
//   who    who asks                      title  four words at most, stands in the list          ask    what they say when they ask, in their own voice
//   own    the same for somebody who has a world: {world} is the name of their newest one
//   hint   the line under the title: what to do, plain. Names no key and no [[action]]: the list shows it as it is. True in every world it sends people to
//   thanks what they say when it is done                                                        coins  paid once, through the economy
//   key    what is counted, goal how often. `each: true`: every one must be a different one
//   needs  modules without which it is never offered       carry  person ids: something is brought to them, done by speaking to them ('any' = whoever is not the asker)
//   where  the goal mark in the city: { mark }, or { prop } for the nearest thing of that type, or both: the mark as long as there is none (door: a meter without a door does not count); with { world } the favour is only offered while that system world exists
//   home   done in a world the player may build in: the mark is their own door, or the place where worlds are made as long as they have none
//   hard   nothing to begin with: whoever has not done a favour yet is asked for something else, as long as there is something else
//   first  the first world of somebody: whoever has one is asked for something else
//   thing  what is carried: { title, icon }, shown in the list for as long as it is carried
//   props  things that must exist on this server, otherwise it is never offered

export const FAVOURS = [
  { id: 'folk:odile-lamps', who: 'odile', title: 'Three more lamps', key: 'light', goal: 3, coins: 20, home: true, needs: ['build', 'worlds'],
    ask: 'Dark patches reported behind the doors. Put up three lamps in a world of yours. Any three. Light does not mind.', hint: 'Place 3 lamps or glowing blocks in a world you may build in.', thanks: 'Three lamps up. Brighter spells from the west. That was you.' },
  { id: 'folk:odile-meter', who: 'odile', title: 'One meter less', key: 'meter', goal: 1, coins: 25, hard: true, props: ['folk:bell', 'folk:meter'], where: { prop: 'folk:meter', door: true, mark: 'amalgam-office' },
    ask: 'Grey front moving in from the Amalgam office. When it hangs a meter on a door, take it off again.', hint: 'Take a meter off a door. The bell in the Amalgam office brings the Collectors out.', thanks: 'Door lit. Outlook: good. I will note your name on the lamp.' },
  { id: 'folk:juno-plants', who: 'juno', title: 'Something green', key: 'plant', goal: 5, coins: 20, home: true, needs: ['build', 'worlds'],
    ask: 'Do you know what a world without a single leaf is? A waiting room. Would you plant five things for me?', hint: 'Place 5 plants, bushes or trees in a world you may build in.', thanks: 'Five! And did you see how they lean towards the lamps?' },
  { id: 'folk:juno-bouquet', who: 'juno', title: 'A bouquet, by hand', key: 'carry', goal: 1, coins: 12, thing: { title: 'A bouquet', icon: 'flower-2' }, carry: ['any'],
    ask: 'Would you carry this to somebody for me? They will say they do not like flowers. Do you believe that?', hint: 'Bring the bouquet to the person with the mark.', thanks: 'They kept it, did they not? They always do.' },
  { id: 'folk:osric-visit', who: 'osric', title: 'Eyes for a map', key: 'visit', goal: 2, each: true, coins: 20, needs: ['worlds'], where: { mark: 'portal' },
    ask: 'Two blank spots on my map, both behind doors. Go and look for me, would you? I would, but. Doors.', hint: 'Step through 2 doors into worlds you did not make yourself.', thanks: 'A hill, you say. Left of the lamp. Splendid. I have been there now, in a way.' },
  { id: 'folk:osric-sign', who: 'osric', title: 'Proof you were there', key: 'signed', goal: 1, coins: 15, needs: ['worlds'], where: { mark: 'portal' },
    ask: 'A traveller signs the guest book. That is how the rest of us know the place is real.', hint: 'Visit a world and write a line in its guest book. You find the book on its page in the atlas.', thanks: 'In ink! I shall draw that one with a firm line.' },
  { id: 'folk:lull-float', who: 'lull', title: 'Across to The Float', key: 'place:float', goal: 1, coins: 10, needs: ['club'], where: { mark: 'club-door', world: 'float' },
    ask: 'There is a round house where the floor lets go of you. Best swell in the city. Go aboard.', hint: 'Go into The Float.', thanks: 'Felt it, did you. The swell. Aye.' },
  { id: 'folk:lull-light', who: 'lull', title: 'Across to First Light', key: 'place:first-light', goal: 1, coins: 10, needs: ['terrain'], where: { mark: 'light-door', world: 'first-light' },
    ask: 'Dark harbour out there called First Light. Not a lamp awake. Somebody ought to land. With a spark.', hint: 'Go to First Light. You find it in the atlas.', thanks: 'You found the pier in the dark. That is all sailing is.' },
  { id: 'folk:ansel-course', who: 'ansel', title: 'Against the clock', key: 'course', goal: 1, coins: 20, hard: true, needs: ['motion'], where: { mark: 'stairs-door', world: 'proving-stairs' },
    ask: 'Four flights of stairs, one stopwatch. I need a time I can believe. Any time. Preferably a good one.', hint: 'Finish one course on The Proving Stairs.', thanks: 'Written down to the hundredth. You have no idea how happy that makes one of us.' },
  { id: 'folk:ansel-race', who: 'ansel', title: 'One honest lap', key: 'race', goal: 1, coins: 20, needs: ['race'], where: { mark: 'race-door', world: 'chutes' },
    ask: 'Drivers tell me their times. All 40 of them lie. Finish one race and I will have a first number.', hint: 'Finish a race in The Chutes. The place does not matter.', thanks: 'Finished. That is 1 more than most people manage.' },
  { id: 'folk:imani-sit', who: 'imani', title: 'Sit down, please', key: 'use:core:bench', goal: 1, coins: 8, props: ['core:bench'], where: { prop: 'core:bench' },
    ask: 'You have been on your feet since you got here. There is a bench. Use it. That is the whole favour.', hint: 'Sit down on a bench.', thanks: 'Better. See? The city did not fall over.' },
  { id: 'folk:imani-tea', who: 'imani', title: 'Tea for the lamplighter', key: 'carry', goal: 1, coins: 12, thing: { title: 'A cup of tea', icon: 'coffee' }, carry: ['odile'],
    ask: 'Odile has not had anything warm since the last bulb. Take her this. She will say she is fine. She is not.', hint: 'Bring the tea to Odile Wick.', thanks: 'She drank it? All of it? Good. You can go off duty.' },
  { id: 'folk:pell-grain', who: 'pell', title: 'Breakfast for the staff', key: 'use:folk:grain', goal: 1, coins: 10, props: ['folk:grain'], where: { prop: 'folk:grain' },
    ask: 'Staff breakfast is late. The box is right there. Throw it wide, the young ones have no manners.', hint: 'Throw some grain from the box beside Old Pell.', thanks: 'Number four says thank you. Number four never says thank you.' },
  { id: 'folk:pell-look', who: 'pell', title: 'Look out for number one', key: 'use:core:telescope', goal: 1, coins: 8, props: ['core:telescope'], where: { prop: 'core:telescope' },
    ask: 'My best one left with a letter for Ida and has not reported back. Have a look from the terrace, will you?', hint: 'Look through the telescope on the terrace.', thanks: 'Nothing? No. Well. She was always thorough.' },
  { id: 'folk:coco-dress', who: 'coco', title: 'Wear it on purpose', key: 'dress', goal: 1, coins: 12, needs: ['avatars'], where: { mark: 'mirror' },
    ask: 'You are dressed by accident, darling. Put on one thing because you mean it. A hat. A sin. Anything.', hint: 'Put on a piece from your closet, at the mirror.', thanks: 'Now THAT walked in. The rest of you merely came along.' },
  { id: 'folk:coco-dye', who: 'coco', title: 'Anything but grey', key: 'dye', goal: 1, coins: 15, needs: ['avatars'], where: { mark: 'mirror' },
    ask: 'Colours cost nothing and still people come to me in porridge. Dye one thing. Surprise the cloth.', hint: 'Change the colour of something you own, at the mirror.', thanks: 'Loud. Wrong. Perfect. Do not let anybody wash it out.' },
  { id: 'folk:tam-soup', who: 'tam', title: 'One bowl to go', key: 'carry', goal: 1, coins: 12, thing: { title: 'A bowl of noodles', icon: 'soup' }, carry: ['lull'],
    ask: 'One bowl, hot, for the captain! He will not leave his post, there is no post, just take it to him! Go!', hint: 'Bring the bowl to Captain Lull.', thanks: 'He ate? He ATE! One more for the brave waiter!' },
  { id: 'folk:tam-market', who: 'tam', title: 'Keep the market alive', key: 'buy', goal: 1, coins: 10, needs: ['economy'], where: { mark: 'market' },
    ask: 'Six stalls, good people, nobody buys! Buy one thing! Small thing! Then come back and be hungry!', hint: 'Buy one thing at a stall of the market. The cheapest costs 4 coins.', thanks: 'That is how a market sounds! You heard it? CLINK! Beautiful.' },
  { id: 'folk:dot-score', who: 'dot', title: 'Three letters, any score', key: 'arcade', goal: 1, coins: 15, needs: ['arcade'], where: { mark: 'arcade-door', world: 'tuppenny' },
    ask: 'Go and put your letters on a cabinet, sweetheart. Bottom of the list is fine. I need somebody to look down on.', hint: 'Finish a game on any cabinet in The Tuppenny.', thanks: 'I saw it. I have seen worse. From better people, too.' },
  { id: 'folk:dot-waves', who: 'dot', title: 'Stand your ground', key: 'wave', goal: 1, coins: 20, hard: true, needs: ['arena'], where: { mark: 'arena-door', world: 'breakers' },
    ask: 'In the yard they send machines at you in rows. In rows! That is an arcade game with weather. Hold one wave.', hint: 'Survive a wave in The Breakers.', thanks: 'Still have both arms? Then you did it right.' },
  { id: 'folk:fitch-round', who: 'fitch', title: 'The paper round', key: 'carry', goal: 3, coins: 20, thing: { title: 'The evening paper', icon: 'newspaper' }, carry: ['any', 'any', 'any'],
    ask: 'EXTRA! Paper boy has only two legs! Three papers, three people, all of them pretend they do not read it!', hint: 'Bring a paper to each of the 3 people with a mark.', thanks: 'ALL PAPERS DELIVERED! Correction: one was folded. Still counts!' },
  { id: 'folk:fitch-like', who: 'fitch', title: 'A kind review', key: 'like', goal: 1, coins: 12, needs: ['worlds'], where: { mark: 'portal' },
    ask: 'The critics page is empty and I may not make things up. Find a world you honestly like, and say so.', hint: 'Visit a world you have not liked yet, and give it a heart. You find the heart on its page in the atlas.', thanks: 'WRIGHT PLEASED BY STRANGER! Finally some news.' },
  { id: 'folk:teodor-band', who: 'teodor', title: 'Wind up the band', key: 'use:club:busker', goal: 1, coins: 8, needs: ['club'], props: ['club:busker'], where: { prop: 'club:busker' },
    ask: 'It is so quiet over there. The little suitcase band has stopped between two notes. It hurts. Would you?', hint: 'Start the suitcase band on the promenade.', thanks: 'There. The city breathes out in A. Thank you.' },
  { id: 'folk:teodor-drop', who: 'teodor', title: 'Hear the silence', key: 'drop', goal: 1, coins: 15, needs: ['club'], where: { mark: 'club-door', world: 'float' },
    ask: 'In The Float there is one beat of nothing before the floor lets go. It is the best note in the city. Go and hear it.', hint: 'Be in The Float when gravity lets go. It happens about every two minutes.', thanks: 'You heard it. I can tell. You are standing differently.' },
  { id: 'folk:gus-sign', who: 'gus', title: 'Say it with a sign', key: 'sign', goal: 1, coins: 15, home: true, needs: ['build', 'worlds'],
    ask: 'Put up one sign in a world of yours. Few words. If you need a full stop, it was too long.',
    own: '{world}. That one is yours. I have practised the letters. Now put up one sign in it. Few words. If you need a full stop, it was too long.', hint: 'Place a sign, a marquee or a notice board in a world you may build in.', thanks: 'Readable. From across the street. I have nothing to add, which is rare.' },
  { id: 'folk:gus-world', who: 'gus', title: 'A name worth painting', key: 'world', goal: 1, coins: 25, first: true, needs: ['worlds'], where: { mark: 'create-door' },
    ask: 'I have paint for one more good name. Make a world and call it something short. I will practise the letters.', hint: 'Make a world of your own. The cabinet for it stands on the terrace.', thanks: 'Good name. I counted it twice, for pleasure.' },
  { id: 'folk:wren-wire', who: 'wren', title: 'Make something move', key: 'machine', goal: 2, coins: 20, home: true, needs: ['build', 'logic', 'worlds'],
    ask: 'A door. A lift. A lamp with an opinion. Put two machines into a world. Wire them. Or do not. You will.', hint: 'Place 2 machines in a world you may build in. The menu has them under Machines and games.', thanks: 'It clicks? Good. Things that click are alive enough for me.' },
  { id: 'folk:wren-bolts', who: 'wren', title: 'Three brass bolts', key: 'bolt', goal: 3, coins: 20, props: ['folk:bell', 'folk:meter'], where: { prop: 'folk:meter', mark: 'amalgam-office' },
    ask: 'Amalgam uses lovely brass. Terrible company. Lovely brass. Bring me three bolts off their meters. Keep them, I only want to know they are off.', hint: 'Loosen 3 bolts on the meters of the Collectors.', thanks: 'Fine thread, left turn. Knew it. Keep them, they are worth something here.' },
];

export const PAID_A_DAY = 6;                  // favours that pay on one day; more can be done the next day
export const OPEN_AT_ONCE = 3;
export const POINTS = 12;                     // friendship for a favour
