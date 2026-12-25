// The four shopkeepers of Overglass who are at work tonight. rooms.js hands them to the module folk, which gives them a plate, a voice and somebody to talk to.
// Each says four to six short things, at most 160 letters, and one of them is worth knowing in the city. The ids are saved with friendships: never change one.
const wear = (style, color, color2 = '#f5ecdd') => ({ style, color, color2 });

export const KEEPERS = [
  {
    id: 'hester', name: 'Hester Lamb', trade: 'Lamp mender', mark: 'shop-lamps',
    recipe: { build: 'round', height: 0.95, skin: '#c98d63', face: { eyes: 'happy', brows: 'soft', mouth: 'smile', marks: 'freckles' }, hair: wear('bun', '#c9c4ba'), top: wear('shirt', '#2f6f6d'), bottom: wear('dungarees', '#7a4a22', '#ffd27a'), shoes: wear('boots', '#3a2a2e'), glasses: wear('round', '#d8a44c') },
    lines: [
      'Mind your head, {name}. The low ones sell best, everybody has touched them already.',
      'Every lamp in here has gone out once. I would not trust one that has not.',
      'Odile Wick comes in for bulbs. She pays, and then she tells me the weather of every street.',
      'People ask for a brighter one. I ask what they want to see.',
      'First Light is a whole town of lamps, and not one is broken. They are asleep. Go and wake a street.',
    ],
  },
  {
    id: 'suki', name: 'Suki Brandt', trade: 'Record seller', mark: 'shop-records',
    recipe: { build: 'slim', height: 1.02, skin: '#f0c9a4', face: { eyes: 'sleepy', brows: 'thin', mouth: 'smirk' }, hair: wear('bob', '#241a38', '#ff4f7b'), top: wear('stripes', '#38d6c4', '#1d1a2b'), bottom: wear('jeans', '#2a2744'), shoes: wear('hightops', '#ff4f7b'), outer: wear('vest', '#6a3a5a') },
    lines: [
      'Flip through. Nobody here asks what you are looking for.',
      'Side B is where they put the songs they liked.',
      'At The Float gravity lets go on the Drop. In here your feet stay down and only the rest of you goes.',
      'The suitcase band beside the tram street knows five tunes. Ask it for another and it plays the next.',
      'That crackle is not dust. It is the room it was recorded in.',
    ],
  },
  {
    id: 'mo', name: 'Mo Calloway', trade: 'Builds very small trams', mark: 'shop-trains',
    recipe: { build: 'strong', height: 1.06, skin: '#6b4329', face: { eyes: 'round', brows: 'thick', mouth: 'smile', beard: 'full' }, hair: wear('buzz', '#2a211d'), top: wear('sweater', '#a5322f'), bottom: wear('cargo', '#4a4a3a'), shoes: wear('boots', '#2a211d'), hat: wear('cap', '#1f6f6a', '#ffd27a') },
    lines: [
      'The three cars on the table are where the real ones are. Go out and check. I still do.',
      'Once round takes a minute and three quarters, out there and in here.',
      'Market, Breakers Road, Canal, Chutes Road. It costs nothing, so there is no reason to walk but the walk.',
      'In the west the cable lifts them over the roofs. That part took me a winter, and we have no winter.',
      'You want to know where the people are. I made some. They kept looking as if they wanted to get off.',
    ],
  },
  {
    id: 'abel', name: 'Abel Nye', trade: 'Bookseller', mark: 'shop-books',
    recipe: { build: 'slim', height: 1.1, skin: '#e3b08a', face: { eyes: 'sleepy', brows: 'soft', mouth: 'calm', beard: 'moustache' }, hair: wear('sweep', '#8f8a86'), top: wear('shirt', '#f5ecdd', '#6a3a5a'), bottom: wear('wide', '#3a3550'), shoes: wear('loafers', '#5a3222'), outer: wear('vest', '#7a4a22', '#ffd27a'), glasses: wear('square', '#241a38') },
    lines: [
      'Sit down and read, {name}. The buying sorts itself out.',
      'This shelf is by people who finished. The long one is by people who nearly did.',
      'The house called THE WAY UP has a stair. After that you can cross half the street without touching it.',
      'I asked Ida Arkwright for a book once. A label came: TRY THE OTHER SHELF. It was on the other shelf.',
      'There is a gap on the shelf of worlds. No, nobody took it. I am keeping it for yours.',
    ],
  },
];
for (const { recipe } of KEEPERS) recipe.kind = 'human';   // without a kind the avatars draw a look from the name, and ours is thrown away
