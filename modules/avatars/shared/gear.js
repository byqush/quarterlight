// Twelve things to carry in the hand, slot `held`. The shape of each is in client/gear/shapes.js, what it does in client/gear/effects.js, all under the same id.
// data.use: what the button says. data.ms: how long one use lasts; the server lets nobody start the next one earlier, so a crowd cannot be drowned out.

const gear = (id, title, blurb, rarity, price, use, ms, colors, data = {}) =>
  ({ id: `avatars:${id}`, kind: 'gear', slot: 'held', title, blurb, rarity, price, tradable: !data.starter, stack: 1, icon: 'wand-sparkles', color: colors[0], data: { colors, use, ms, ...data } });

export const GEAR = [
  gear('hand-lantern', 'Hand lantern', 'Warm light for cold corners. Open the shutter and it reaches the other side of the street.', 'common', 0, 'Open the shutter', 8000, ['#7a4a32', '#ffd27a'], { starter: true }),
  gear('paper-fan', 'Paper fan', 'Folded from a fairground poster. The date on it is long gone.', 'common', 30, 'Fan', 1700, ['#f5ecdd', '#d9483b', '#4a2c2a']),
  gear('bulb-balloon', 'Bulb balloon', 'The only marquee bulb that has ever wanted to leave.', 'common', 35, 'Let a small one go', 2400, ['#ffd27a', '#8d8799', '#f5ecdd']),
  gear('wind-wheel', 'Wind wheel', 'Turns when you run. Turns faster when you blow.', 'common', 40, 'Blow', 2600, ['#ff7a3d', '#f5ecdd', '#38d6c4']),
  gear('bubble-wand', 'Bubble wand', 'Dip, breathe, and look important.', 'common', 45, 'Blow bubbles', 3400, ['#38d6c4', '#ff4f7b']),
  gear('ticket-spool', 'Roll of tickets', 'Admits everybody, once, to nothing in particular.', 'uncommon', 70, 'Let it run', 1900, ['#ff7a3d', '#4b3b52', '#f5ecdd']),
  gear('sparkler', 'Sparkler', 'Write your name fast, or have a short name.', 'uncommon', 80, 'Light it', 7000, ['#4b3b52', '#fff0c8', '#a43f5f']),
  gear('party-horn', 'Confetti horn', 'One honest note and a great deal of paper.', 'uncommon', 95, 'Blow the horn', 1500, ['#e8a33d', '#ff4f7b', '#f5ecdd']),
  gear('stop-umbrella', 'Tram-stop umbrella', 'Left behind on the night service. Give it a twirl and it rains on the others.', 'uncommon', 120, 'Twirl', 2100, ['#d9483b', '#f5ecdd', '#4a2c2a']),
  gear('megaphone', 'Barker\'s megaphone', 'Step right up. Nobody can tell what it says, everybody comes.', 'rare', 240, 'Call out', 2000, ['#2f8f83', '#f5ecdd', '#ffd27a']),
  gear('signal-flag', 'Signal flag', 'Wave it and a line of light stands over you. Here, says the flag.', 'rare', 260, 'Signal', 2600, ['#ff4f7b', '#f5ecdd', '#6a4a3a']),
  gear('pocket-radio', 'Pocket radio', 'Finds one station, and that station finds it back.', 'epic', 620, 'Switch it on', 9000, ['#7a2f45', '#e0cfa8', '#ffd27a']),
];

/** How far away others see and hear it, metres. */
export const REACH = 60;
