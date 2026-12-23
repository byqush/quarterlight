// The sixty wearables. data.colors are the colours it is made in (one to three, all of them can be dyed), data.starter: everybody owns one from the first day.
// The shape of each is registered under the same id in client/wear.

const wearable = (id, slot, title, blurb, rarity, price, colors, data = {}) =>
  ({ id: `avatars:${id}`, kind: 'wearable', slot, title, blurb, rarity, price, tradable: !data.starter, stack: 1, icon: 'shirt', color: colors[0], data: { colors, ...data } });

export const WEARABLES = [
  // ── hats ──
  wearable('lamp-cap', 'hat', 'Lamplighter\'s cap', 'The bulb on the brim still works.', 'common', 0, ['#33466b', '#f5ecdd', '#ffd27a'], { starter: true }),
  wearable('ticket-visor', 'hat', 'Ticket visor', 'Keeps the neon out of your eyes and one ride in reserve.', 'common', 25, ['#2f8f83', '#ffd27a']),
  wearable('paint-beret', 'hat', 'Dripping beret', 'Hung under the wrong shelf. Worn ever since.', 'common', 35, ['#3a2738', '#ff7a3d']),
  wearable('tram-cap', 'hat', 'Conductor\'s cap', 'Wear it with confidence and people show you their tickets.', 'common', 40, ['#24344d', '#d9483b', '#ffd27a']),
  wearable('paper-boat', 'hat', 'Front-page hat', 'Yesterday\'s high scores, folded twice.', 'common', 20, ['#f5ecdd', '#4b3b52']),
  wearable('coil-beanie', 'hat', 'Coil beanie', 'Nods along a moment after you do.', 'uncommon', 90, ['#5b3f8c', '#c6bdb6', '#ff4f7b']),
  wearable('awning-hat', 'hat', 'Awning hat', 'Open for business, rain or shine.', 'uncommon', 110, ['#d9483b', '#f5ecdd', '#ffd27a']),
  wearable('bell-hat', 'hat', 'Stop bell', 'Pull the cord and somewhere a tram slows down.', 'uncommon', 120, ['#e8a33d', '#a43f5f']),
  wearable('pigeon-hat', 'hat', 'Hat with a tenant', 'The pigeon came first. The hat was built around it.', 'rare', 260, ['#4a2c2a', '#e8a33d', '#8fb8c9']),
  wearable('slot-topper', 'hat', 'Slot topper', 'One coin in. No refunds, but plenty of compliments.', 'rare', 320, ['#262433', '#a43f5f', '#ffd27a']),
  wearable('periscope', 'hat', 'Underglass periscope', 'For looking up from below, or over tall people.', 'rare', 300, ['#3f6b4a', '#e8a33d', '#38d6c4']),
  wearable('fuse-hat', 'hat', 'Forty-amp hat', 'Rated for big ideas. Do not lick.', 'epic', 700, ['#c6bdb6', '#8fb8c9', '#ff7a3d']),
  wearable('marquee-hat', 'hat', 'Small marquee', 'The sign over your door, without the door.', 'epic', 820, ['#7a2f45', '#f5ecdd', '#ffd27a']),
  wearable('lamp-crown', 'hat', 'Crown of street lamps', 'Five lamps, one block of the city, all yours to light.', 'legendary', 1500, ['#262433', '#ffd27a', '#2f8f83']),

  // ── faces ──
  wearable('two-tone-specs', 'face', 'Cardboard specs', 'Everything looks deeper. Nothing is.', 'common', 20, ['#f5ecdd', '#ff4f7b', '#38d6c4']),
  wearable('loupe', 'face', 'Repairer\'s loupe', 'The fault is always one size smaller than you think.', 'common', 45, ['#4a2c2a', '#e8a33d', '#8fb8c9']),
  wearable('brush-moustache', 'face', 'Two-brush moustache', 'Size twelve, hog bristle, still a little wet.', 'common', 30, ['#4a2c2a', '#e8a33d', '#ff7a3d']),
  wearable('wiper-goggles', 'face', 'Wiper goggles', 'One wiper, no motor. You do the noise yourself.', 'uncommon', 95, ['#e8a33d', '#24344d', '#f5ecdd']),
  wearable('dust-mask', 'face', 'Sign painter\'s mask', 'Two filters: one for red, one for every other colour.', 'uncommon', 80, ['#6a4a3a', '#c6bdb6', '#ff4f7b']),
  wearable('neon-specs', 'face', 'Neon specs', 'One round, one not. The glassblower was proud of both.', 'rare', 240, ['#ff4f7b', '#38d6c4', '#262433']),
  wearable('score-visor', 'face', 'High-score visor', 'It already shows three letters. They are not yours yet.', 'epic', 600, ['#262433', '#ffd27a', '#ff4f7b']),

  // ── necks ──
  wearable('coin-scarf', 'neck', 'String of coins', 'Six old coins on a string. They clink when you run.', 'common', 0, ['#ffd27a', '#7a4a32'], { starter: true }),
  wearable('tram-scarf', 'neck', 'End-of-the-line scarf', 'Knitted between the depot and the last stop, every night for a winter.', 'common', 35, ['#2f8f83', '#f5ecdd']),
  wearable('usher-bow', 'neck', 'Usher\'s bow', 'Large enough to find in the dark.', 'common', 25, ['#a43f5f', '#ffd27a']),
  wearable('ticket-boa', 'neck', 'Ticket boa', 'Four hundred tickets. Somebody was very good at skittles.', 'uncommon', 100, ['#ff7a3d', '#f5ecdd']),
  wearable('tape-pendant', 'neck', 'Answering tape', 'You have one new message. It is mostly rain.', 'uncommon', 75, ['#262433', '#f5ecdd', '#ff4f7b']),
  wearable('bellows-ruff', 'neck', 'Bellows ruff', 'Cut from a fairground organ. It sighs when you sit.', 'rare', 230, ['#f5ecdd', '#a43f5f']),

  // ── tops ──
  wearable('bulb-tee', 'top', 'Bright idea tee', 'Printed with paint that remembers daylight.', 'common', 30, ['#3c6fa8', '#ffd27a', '#c6bdb6']),
  wearable('arrow-tee', 'top', 'This Way tee', 'Points at whoever is standing beside you.', 'common', 25, ['#f2c94c', '#262433']),
  wearable('relay-shirt', 'top', 'Repair Shop shirt', 'Somebody else\'s name on the patch. Answer to it anyway.', 'common', 40, ['#8fb8c9', '#f5ecdd', '#d9483b']),
  wearable('checker-knit', 'top', 'Checkered jumper', 'Two rows of terrazzo, in wool.', 'uncommon', 85, ['#7a9e7e', '#f5ecdd']),
  wearable('usher-waistcoat', 'top', 'Usher\'s waistcoat', 'Six buttons and a very soft voice.', 'uncommon', 95, ['#7a2f45', '#f5ecdd', '#ffd27a']),
  wearable('neon-hoodie', 'top', 'Short-circuit hoodie', 'The washing label says: ask an electrician.', 'rare', 280, ['#262433', '#8d8799', '#38d6c4']),
  wearable('jukebox-jumper', 'top', 'Jukebox jumper', 'Knows eight songs and hums all of them.', 'epic', 640, ['#4a2c2a', '#ff7a3d', '#ffd27a']),

  // ── outer layers ──
  wearable('tram-coat', 'outer', 'Conductor\'s greatcoat', 'Eight brass buttons between you and the night service.', 'common', 60, ['#24344d', '#d9483b', '#ffd27a']),
  wearable('paint-smock', 'outer', 'Sign painter\'s smock', 'Every shop on the street is on here somewhere.', 'common', 45, ['#e0cfa8', '#3c6fa8', '#ff4f7b']),
  wearable('canal-cape', 'outer', 'Canal cape', 'Waxed twice. The water has given up.', 'uncommon', 120, ['#f2c94c', '#24344d', '#38d6c4']),
  wearable('ticket-vest', 'outer', 'Ticket mail', 'Lapped like roof tiles. Stops rain, wind and fares.', 'uncommon', 140, ['#4a2c2a', '#ffd27a', '#ff7a3d']),
  wearable('repair-bomber', 'outer', 'Night-shift bomber', 'The cog on the back means: ask me what is broken.', 'uncommon', 130, ['#3f6b4a', '#262433', '#ff7a3d']),
  wearable('curtain-cloak', 'outer', 'House curtain', 'It rises for nobody. It sweeps out behind you instead.', 'rare', 380, ['#7a2f45', '#ffd27a']),
  wearable('bulb-coat', 'outer', 'Premiere coat', 'Forty bulbs, one fuse. Arrive slowly.', 'epic', 900, ['#262433', '#a43f5f', '#ffd27a']),
  wearable('skyline-coat', 'outer', 'Coat of Overglass', 'The whole skyline, hemmed. Someone is always still up.', 'legendary', 1450, ['#5b3f8c', '#14121c', '#ffd27a']),

  // ── hands ──
  wearable('work-gloves', 'hands', 'Rigger\'s gloves', 'They have held up more signs than most walls.', 'common', 30, ['#d8b98c', '#d9483b']),
  wearable('shift-clock', 'hands', 'Shift clock', 'Off the factory wall and on to yours.', 'uncommon', 90, ['#4a2c2a', '#f5ecdd', '#e8a33d']),
  wearable('crane-mitts', 'hands', 'Prize-crane mitts', 'They let go at the last moment. That is tradition.', 'rare', 290, ['#d9483b', '#c6bdb6']),
  wearable('coil-gauntlets', 'hands', 'Coil gauntlets', 'Wind, connect, wave. In that order.', 'epic', 560, ['#4a2c2a', '#ff7a3d', '#38d6c4']),

  // ── legs ──
  wearable('painter-trousers', 'bottom', 'Ladder trousers', 'Kneeling pads outside, paint everywhere else.', 'common', 40, ['#c6bdb6', '#6a4a3a', '#38d6c4']),
  wearable('line-trousers', 'bottom', 'Tram-line joggers', 'Two rails down the side. You supply the tram.', 'common', 35, ['#24344d', '#8d8799', '#ff7a3d']),
  wearable('awning-skirt', 'bottom', 'Awning skirt', 'Off a fruit stall, with the stall\'s blessing.', 'uncommon', 100, ['#2f8f83', '#f5ecdd', '#262433']),
  wearable('string-lights', 'bottom', 'String-light trousers', 'Wound on the night the square went dark.', 'rare', 310, ['#33466b', '#262433', '#ffd27a']),

  // ── shoes ──
  wearable('canal-boots', 'shoes', 'Canal boots', 'Dry inside since the day they were made. Mostly.', 'common', 35, ['#e8a33d', '#24344d']),
  wearable('curl-slippers', 'shoes', 'Bell slippers', 'You will never surprise anybody again.', 'common', 40, ['#5b3f8c', '#f2c94c', '#ffd27a']),
  wearable('roller-skates', 'shoes', 'Rink skates', 'Rented in a rink that closed. Consider them kept.', 'uncommon', 130, ['#f5ecdd', '#ff4f7b', '#38d6c4']),
  wearable('footlights', 'shoes', 'Footlights', 'A small stage under each foot.', 'rare', 340, ['#a43f5f', '#262433', '#ffd27a']),
  wearable('chute-runners', 'shoes', 'Chute runners', 'Built for the Mile. The fins are for the look of it.', 'rare', 300, ['#ff7a3d', '#262433', '#38d6c4']),

  // ── backs ──
  wearable('ticket-roll', 'back', 'The big roll', 'Admits one. Repeatedly.', 'common', 55, ['#4b3b52', '#ff7a3d', '#f5ecdd']),
  wearable('lamp-ladder', 'back', 'Lamplighter\'s ladder', 'Six rungs. Every lamp in town is at rung five.', 'uncommon', 125, ['#d8b98c', '#33466b', '#ffd27a']),
  wearable('plush-moth', 'back', 'Plush moth', 'Top-shelf prize. It chose you because you glow.', 'rare', 360, ['#c6bdb6', '#d8b98c', '#a43f5f']),
  wearable('here-sign', 'back', 'You Are Here', 'Maps are for people without one of these.', 'epic', 880, ['#262433', '#ff4f7b', '#ffd27a']),
  wearable('neon-wings', 'back', 'Open-all-night wings', 'Bent from the last sign on Lantern Row. They hum when it is quiet.', 'legendary', 1500, ['#262433', '#ff4f7b', '#38d6c4']),
];
