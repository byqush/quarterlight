// The fourteen people who live in Overglass: who they are, where they stand, how they look, how they speak. What they say lies in server/lines/.
// They are part of the city, never players: their plates say so. ids are saved with friendships and favours: never change one. Frozen: ask the lead.
//
//   mark    `folk-<mark>` in the city, their usual place (hub/README.md)      haunts  marks they walk to now and then; '<mark>#<n>' for the n-th of several
//   trade   stands under the name on the plate                               voice   the rule for whoever writes a line for them
//   want    what drives them                                                  likes   kinds of things they are glad to be given (item kinds, or words in the id)
//   pals    whom they stop for                                                pitch   of the little sound of their voice, 1 is usual

const wear = (style, color, color2 = '#f5ecdd') => ({ style, color, color2 });
const face = (eyes, brows, mouth, more = {}) => ({ eyes, brows, mouth, ...more });

export const PEOPLE = [
  {
    id: 'odile', name: 'Odile Wick', trade: 'Lamplighter', mark: 'lamplighter', haunts: ['tram-stop#0', 'folk-night-nurse', 'lookout'], pals: ['imani', 'gus'], pitch: 0.86,
    want: 'Every lamp in the city lit at once, for one minute. It has never happened: somebody always blows one out.',
    voice: 'Speaks like a weather report for light. Short statements, no questions. "Two lamps out on the north side. A mild dark expected."',
    likes: ['lamp', 'lantern', 'bulb'],
    recipe: { build: 'slim', height: 1.08, skin: '#8b5636', face: face('sleepy', 'thin', 'calm'), hair: wear('bun', '#9b9aa6'), top: wear('sweater', '#e8a33d'), bottom: wear('wide', '#2a2838'), shoes: wear('boots', '#4a2c2a'), outer: wear('coat', '#23304a', '#ffd27a'), hat: wear('beanie', '#ffd27a') },
  },
  {
    id: 'juno', name: 'Juno Fennimore', trade: 'Flower seller', mark: 'flower-seller', haunts: ['market', 'folk-tailor'], pals: ['coco', 'osric'], pitch: 1.18,
    want: 'To find one flower that grew here by itself. Everything she sells was raised under neon.',
    voice: 'Answers with questions, kindly, and names a flower for everything. "Would you call that a mistake, or a snapdragon?"',
    likes: ['flower', 'plant', 'seed'],
    recipe: { build: 'curvy', height: 0.96, skin: '#eab98f', face: face('happy', 'soft', 'grin', { marks: 'freckles' }), hair: wear('curls', '#a33a22'), top: wear('shirt', '#f5ecdd', '#7a9e7e'), bottom: wear('dungarees', '#4f7a55', '#ffd27a'), shoes: wear('boots', '#d9483b'), hat: wear('wide', '#d8c3a0', '#ff4f7b') },
  },
  {
    id: 'osric', name: 'Osric Plumb', trade: 'Map seller, never been anywhere', mark: 'map-seller', haunts: ['folk-newspaper-boy', 'notice#0'], pals: ['fitch', 'juno'], pitch: 0.95,
    want: 'To know what is behind the doors. He draws maps of worlds he has only been told about, because doors make him dizzy.',
    voice: 'Eager and precise about places he has never seen, and admits it in the last word. "The hills there are blue. I am told."',
    likes: ['map', 'telescope', 'compass'],
    recipe: { build: 'round', height: 0.94, skin: '#f6d0b1', face: face('wide', 'raised', 'oh', { beard: 'moustache' }), hair: wear('none', '#6f4326'), top: wear('shirt', '#d8c3a0', '#4a2c2a'), bottom: wear('cargo', '#6a4a3a'), shoes: wear('loafers', '#4a2c2a'), outer: wear('vest', '#2f6f73'), glasses: wear('round', '#5b2a3c', '#6aa8ff'), back: wear('tubes', '#c98b4a') },
  },
  {
    id: 'lull', name: 'Captain Lull', trade: 'Ferryman without a ferry', mark: 'ferryman', haunts: ['tram-stop#1', 'folk-noodle-cook'], pals: ['tam', 'pell'], pitch: 0.72,
    want: 'A ferry. The canal came, the ferry did not. Until it does he talks people across to the places he likes.',
    voice: 'Slow, wide, nautical, with long pauses written as full stops. "Mind the kerb. It drops off deep there."',
    likes: ['ticket', 'drink', 'rope'],
    recipe: { build: 'strong', height: 1.06, skin: '#5e3a29', face: face('sharp', 'thick', 'calm', { beard: 'full' }), hair: wear('locs', '#9b9aa6'), top: wear('stripes', '#f5ecdd', '#24344d'), bottom: wear('wide', '#24344d'), shoes: wear('boots', '#2a2838'), outer: wear('bomber', '#27485a', '#ffd27a'), hat: wear('cap', '#24344d', '#ffd27a') },
  },
  {
    id: 'ansel', name: 'Ansel Verge', trade: 'Clockmaker', mark: 'clockmaker', haunts: ['folk-violin-maker', 'tram-stop#2'], pals: ['teodor', 'dot'], pitch: 1.02,
    want: 'One person who is exactly on time. The sun has stood at the same height for years and he takes it personally.',
    voice: 'Counts. Every line has a number in it, usually seconds. "You were eleven seconds. For you that is good."',
    likes: ['clock', 'gear', 'relay'],
    recipe: { build: 'slim', height: 1.02, skin: '#dba476', face: face('dot', 'stern', 'calm'), hair: wear('sweep', '#17131c'), top: wear('shirt', '#f5ecdd', '#17131c'), bottom: wear('jeans', '#2a2838'), shoes: wear('loafers', '#17131c'), outer: wear('vest', '#7a2f45', '#ffd27a'), glasses: wear('goggles', '#b98a45', '#38d6c4') },
  },
  {
    id: 'imani', name: 'Imani Vesper', trade: 'Night nurse', mark: 'night-nurse', haunts: ['folk-old-champion', 'folk-lamplighter', 'market'], pals: ['odile', 'dot'], pitch: 0.98,
    want: 'That everybody sits down for a minute. She has not sat down since the sun stopped.',
    voice: 'Calm orders wrapped in care. Never asks how you are, tells you. "You are tired. Sit. Good. Now drink something."',
    likes: ['drink', 'food', 'soup'],
    recipe: { build: 'medium', height: 1.0, skin: '#6e412b', face: face('round', 'soft', 'smile'), hair: wear('puffs', '#17131c'), top: wear('long', '#38a89a', '#f5ecdd'), bottom: wear('joggers', '#38a89a'), shoes: wear('sneakers', '#f5ecdd', '#ff4f7b'), outer: wear('cloak', '#3a2f55', '#ff4f7b') },
  },
  {
    id: 'pell', name: 'Old Pell', trade: 'Pigeon keeper', mark: 'pigeon-keeper', haunts: ['folk-ferryman', 'coin-plaque'], pals: ['lull', 'fitch'], pitch: 0.8,
    want: 'His best pigeon back. She left with a letter to Ida Arkwright and he thinks she is still looking for the address.',
    voice: 'Speaks of pigeons as staff with ranks and holidays. "Number nine is on leave. Family matter. A roof."',
    likes: ['grain', 'feather', 'letter'],
    recipe: { build: 'medium', height: 0.9, skin: '#fbe3d2', face: face('sleepy', 'thick', 'smirk', { beard: 'stubble' }), hair: wear('crop', '#efe0bd'), top: wear('sweater', '#6a4a3a'), bottom: wear('wide', '#4b3b52'), shoes: wear('boots', '#4a2c2a'), outer: wear('poncho', '#7a8a7a', '#f5ecdd'), hat: wear('bucket', '#6a4a3a') },
  },
  {
    id: 'coco', name: 'Coco Bastide', trade: 'Tailor', mark: 'tailor', haunts: ['mirror', 'folk-flower-seller'], pals: ['juno', 'gus'], pitch: 1.1,
    want: 'To see somebody wear something brave. Grey is not a colour to Coco, it is an opinion of Amalgam.',
    voice: 'Judges clothes in one breath and forgives in the next. Speaks in cuts and cloth. "That collar is a mistake. Keep it. It is yours."',
    likes: ['wearable', 'cloth', 'dye'],
    recipe: { build: 'slim', height: 1.04, skin: '#c68a5c', face: face('lash', 'raised', 'smirk'), hair: wear('quiff', '#ff4f7b'), top: wear('stripes', '#f2c94c', '#17131c'), bottom: wear('skirt', '#5b2a3c', '#ffd27a'), shoes: wear('platforms', '#ff4f7b'), outer: wear('scarf', '#38d6c4', '#f5ecdd'), glasses: wear('square', '#f2c94c', '#ff7a3d') },
  },
  {
    id: 'tam', name: 'Big Tam', trade: 'Noodle cook', mark: 'noodle-cook', haunts: ['market', 'arcade-front#0'], pals: ['lull', 'wren'], pitch: 0.78,
    want: 'Nobody hungry, nobody alone at a table. Keeps one bowl warm for Ida, every evening, and it is always evening.',
    voice: 'Loud and generous, half shouting orders to a kitchen that is only Tam. "One bowl, big, for the thin one! Sit!"',
    likes: ['food', 'spice', 'bowl'],
    recipe: { build: 'round', height: 1.1, skin: '#dba476', face: face('happy', 'thick', 'grin', { beard: 'goatee' }), hair: wear('buzz', '#17131c'), top: wear('tee', '#f5ecdd', '#d9483b'), bottom: wear('dungarees', '#d9483b', '#f5ecdd'), shoes: wear('sneakers', '#17131c'), hat: wear('band', '#d9483b') },
  },
  {
    id: 'dot', name: 'Dot Marlowe', trade: 'Champion, retired twice', mark: 'old-champion', haunts: ['arcade-front#1', 'folk-clockmaker'], pals: ['ansel', 'imani'], pitch: 1.06,
    want: 'Somebody to beat her. Her three letters were on every old cabinet in the city, always second, always under the same name.',
    voice: 'Trash talk of a grandmother: competitive, tender, brief. "Cute hands. Slow, but cute."',
    likes: ['ticket', 'coin', 'joystick'],
    recipe: { build: 'curvy', height: 0.88, skin: '#f6d0b1', face: face('sharp', 'thin', 'grin'), hair: wear('bob', '#f2efe6'), top: wear('baseball', '#f5ecdd', '#ff4f7b'), bottom: wear('leggings', '#24344d'), shoes: wear('hightops', '#ff4f7b'), outer: wear('bomber', '#5b2a3c', '#ffd27a'), glasses: wear('shades', '#1d1a26', '#ff7a3d') },
  },
  {
    id: 'fitch', name: 'Fitch', trade: 'Paper seller', mark: 'newspaper-boy', haunts: ['tram-stop#3', 'notice#1', 'folk-map-seller'], pals: ['osric', 'pell'], pitch: 1.3,
    want: 'A true headline every day. Prints nothing he has not checked, which makes the paper thin.',
    voice: 'Speaks in headlines, then a small honest correction. Shouts only what really happened on this server. "EXTRA! Marquee lit! By one coin! As usual!"',
    likes: ['paper', 'news', 'camera'],
    recipe: { build: 'slim', height: 0.88, skin: '#a86f45', face: face('spark', 'raised', 'gap'), hair: wear('spikes', '#2b1d18'), top: wear('hoodie', '#6aa8ff', '#f5ecdd'), bottom: wear('shorts', '#6a4a3a'), shoes: wear('hightops', '#ffd27a'), hat: wear('beret', '#6a4a3a'), back: wear('pack', '#c98b4a') },
  },
  {
    id: 'teodor', name: 'Teodor Rosin', trade: 'Violin maker', mark: 'violin-maker', haunts: ['busker', 'folk-clockmaker'], pals: ['ansel', 'coco'], pitch: 0.9,
    want: 'The note the whole city hums. He has found every one except the one under the Glass.',
    voice: 'Hears instead of seeing. Describes people and places as sounds, softly. "You walk in three-four. Somebody taught you to dance."',
    likes: ['music', 'record', 'wood'],
    recipe: { build: 'medium', height: 1.03, skin: '#eab98f', face: face('sleepy', 'soft', 'pout', { beard: 'goatee' }), hair: wear('long', '#6f4326'), top: wear('shirt', '#5b2a3c', '#ffd27a'), bottom: wear('jeans', '#33466b'), shoes: wear('loafers', '#4a2c2a'), outer: wear('coat', '#6a4a3a', '#ffd27a'), hat: wear('beret', '#5b2a3c') },
  },
  {
    id: 'gus', name: 'Gus Ampersand', trade: 'Signwriter', mark: 'signwriter', haunts: ['create-door', 'folk-tailor', 'notice#2'], pals: ['odile', 'wren'], pitch: 0.84,
    want: 'A world worth a sign. He has paint for one more really good name and refuses to waste it.',
    voice: 'Counts letters, hates exclamation marks, edits what you say. "Nine letters. You could do it in five."',
    likes: ['paint', 'sign', 'brush'],
    recipe: { build: 'strong', height: 1.0, skin: '#48291f', face: face('round', 'stern', 'smirk', { marks: 'stripe' }), hair: wear('afro', '#17131c'), top: wear('tee', '#f5ecdd', '#38d6c4'), bottom: wear('dungarees', '#33466b', '#ff7a3d'), shoes: wear('boots', '#c98b4a'), glasses: wear('round', '#1d1a26', '#f5ecdd') },
  },
  {
    id: 'wren', name: 'Wren Tully', trade: 'Mechanic', mark: 'mechanic', haunts: ['race-display', 'folk-signwriter'], pals: ['tam', 'gus'], pitch: 1.12,
    want: 'To build one machine that wants something. Her small machines follow people about, and she cannot find out why.',
    voice: 'Half sentences, the other half is a tool. Talks to machines first and people second. "Hold this. No. That. Good hands."',
    likes: ['gear', 'bolt', 'material', 'tool'],
    recipe: { build: 'medium', height: 0.98, skin: '#c68a5c', face: face('wide', 'thick', 'gap', { marks: 'freckles' }), hair: wear('ponytail', '#94572c'), top: wear('tank', '#8fb8c9', '#24344d'), bottom: wear('cargo', '#4a5a4a', '#ff7a3d'), shoes: wear('boots', '#2a2838'), hat: wear('none', '#ff7a3d'), glasses: wear('goggles', '#ff7a3d', '#38d6c4'), back: wear('pack', '#7a4a32') },
  },
];

for (const p of PEOPLE) p.recipe.kind = 'human';          // without a kind the avatars squad draws a look from the name

const BY_ID = new Map(PEOPLE.map(p => [p.id, p]));
export const personOf = id => BY_ID.get(id) ?? null;

/** What a Collector looks like. The number stands on the cap and on the plate; there are no names. */
export const COLLECTOR = { kind: 'human', build: 'medium', height: 1.04, skin: '#b9b4c4', face: { eyes: 'dot', brows: 'stern', mouth: 'calm' }, hair: wear('buzz', '#6b6579'), top: wear('shirt', '#b7b1c2', '#6b6579'), bottom: wear('jeans', '#5b5670'), shoes: wear('loafers', '#34314a'), outer: wear('coat', '#8d8799', '#c9d3e6'), hat: wear('cap', '#6b6579', '#c9d3e6') };
