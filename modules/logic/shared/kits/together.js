// Hand in Hand: three rooms for two people, an ember light on the left and a teal one on the right, until both arrive in the same place.
//
// Two rules hold everywhere, test/engine.test.js walks through them:
//   Whatever has opened stays open until the house is empty, so nobody is shut out and one person alone gets through with some walking.
//   Behind every door is something that opens a way, so nobody is ever locked in, whatever happens to the wires.

const EMBER = '#ff7a3d', TEAL = '#38d6c4', BULB = '#ffd27a';
const RIGHT = Math.PI / 2, LEFT = -Math.PI / 2;             // yaw of something on the left wall that looks right, and the other way round
const HIGH = 5;                                             // the walls of the rooms
const DOORS = { one: 37, mouth: 31, middle: 26, two: 18, three: 9 };

/** Everything stands twice: fn(side, x) with x as it is on the left; side.x() mirrors a point, side.c() a cell. */
const SIDES = [
  { id: 'l', color: EMBER, neon: 'neon-ember', paint: 'enamel-ember', window: 'window-warm', yaw: RIGHT, x: x => x, c: x => x },
  { id: 'r', color: TEAL, neon: 'neon-teal', paint: 'enamel-teal', window: 'window-cool', yaw: LEFT, x: x => 20 - x, c: x => 19 - x },
];

/** A filled box on one side; it does not matter which corner comes first. */
const block = (b, side, x0, y0, z0, x1, y1, z1, id) => b.box(Math.min(side.c(x0), side.c(x1)), y0, z0, Math.max(side.c(x0), side.c(x1)), y1, z1, id);

/** A wall across the house, with an opening for a door. */
function across(b, z, x0, x1, gap0, gap1) {
  b.box(x0, 1, z, x1, HIGH, z, 'brick-ink').box(x0, 1, z, x1, 1, z, 'enamel-ink').box(x0, HIGH, z, x1, HIGH, z, 'brass');
  b.box(gap0 - 1, 1, z, gap1 + 1, 4, z, 'enamel-ink').box(gap0 - 1, 4, z, gap1 + 1, 4, z, 'bulbs').box(gap0, 1, z, gap1, 3, z, null);
}

function house(b) {
  b.box(0, 0, 0, 19, 0, 53, 'terrazzo-night').box(1, 0, 1, 18, 0, 8, 'marble-black');
  for (const side of SIDES) {
    const wall = side.c(0);
    b.box(wall, 1, 0, wall, HIGH, 47, 'brick-ink').box(wall, 1, 0, wall, 1, 47, side.paint).box(wall, HIGH, 0, wall, HIGH, 47, 'brass');
    for (const z of [40, 44, 22, 28, 12, 15, 3, 6]) b.box(wall, 3, z, wall, 4, z, side.window);
  }
  for (const z of [DOORS.one, DOORS.two, DOORS.three]) { across(b, z, 1, 18, 8, 11); b.box(7, HIGH, z, 12, 6, z, 'enamel-ink').box(7, 7, z, 12, 7, z, 'brass', 'slab'); }      // with room for a name above it
  for (const z of [DOORS.mouth, DOORS.middle]) { across(b, z, 1, 9, 4, 5); across(b, z, 10, 18, 14, 15); }
  b.box(9, 1, 21, 10, 1, 30, 'enamel-ink').box(9, 2, 21, 10, 4, 30, 'glass').box(9, HIGH, 21, 10, HIGH, 30, 'brass');
}

/** The front: half ember, half teal, the name in bulbs over the way in. */
function front(b) {
  b.box(0, 1, 47, 19, 7, 47, 'brick-ink').box(0, 8, 47, 19, 8, 47, 'brass', 'slab').box(0, 1, 47, 19, 1, 47, 'enamel-ink');
  for (const side of SIDES) {
    for (const x of [0, 6]) b.box(side.c(x), 1, 47, side.c(x), 7, 47, side.paint);
    block(b, side, 2, 3, 47, 4, 5, 47, side.window);
    block(b, side, 1, 7, 47, 5, 7, 47, side.neon);
    b.prop(null, 'core:lamp-globe', side.x(6.5), 1, 50.5);
    b.prop(null, 'core:planter', side.x(2), 1, 52.6, { data: { color: side.color } });
  }
  b.box(7, 1, 47, 12, 4, 47, 'bulbs-chase').box(8, 1, 47, 11, 3, 47, null);
  b.prop(null, 'core:marquee', 10, 5.2, 48.02, { data: { text: 'HAND IN HAND', back: BULB, frame: EMBER } });
  b.prop('game', 'logic:game', 15.5, 1, 49.2, { data: { title: 'HAND IN HAND', kind: 'together', lobby: 8, color: EMBER } });
  b.prop(null, 'core:notice-board', 17.8, 1, 49.2, { data: { title: 'TWO PLAYERS', text: 'Go in together. What you open stays open.\n\nNobody around? One pair of legs will do. It is a longer walk.' } });
  b.prop('home', 'logic:telepad', 4.5, 1, 50.5, { data: { color: BULB } });
  b.prop('enter', 'logic:zone', 10, 1, 46.5, { data: { w: 4, h: 3, d: 2 } }).wire('enter.entered', 'game.start');
}

/** A line of light in the floor through these corners, and its mirror image. */
function line(b, ...corners) {
  for (const side of SIDES) for (let i = 1; i < corners.length; i++) {
    const [[ax, az], [bx, bz]] = [corners[i - 1], corners[i]];
    block(b, side, ax, 0, Math.min(az, bz), bx, 0, Math.max(az, bz), side.neon);
  }
}

const door = (b, name, x, z, w, color) => b.prop(name, 'logic:door', x, 1, z + 0.5, { data: { w, h: 3, hand: false, color } });
const board = (b, x, z, title, text) => b.prop(null, 'core:notice-board', x, 1, z, { data: { title, text } });

/** Two plates, both at once. A plate is remembered for six seconds: long enough to run across. */
function sideBySide(b) {
  for (const side of SIDES) {
    const [plate, wait, mem, lamp] = ['plate', 'wait', 'mem', 'lamp'].map(name => name + side.id);
    b.prop(plate, 'logic:plate', side.x(4.5), 1, 42, { data: { color: side.color } });
    b.prop(wait, 'logic:delay', side.x(2), 1, 38.5, { data: { seconds: 6 } });
    b.prop(mem, 'logic:memory', side.x(3.4), 1, 38.5);
    b.prop(lamp, 'logic:lamp', side.x(2.2), 1, 42, { data: { color: side.color } });
    b.wire(`${plate}.stepped`, `${mem}.on`).wire(`${plate}.stepped`, `${wait}.cancel`).wire(`${plate}.left`, `${wait}.in`).wire(`${wait}.out`, `${mem}.off`);
    b.wire(`${mem}.state`, `${lamp}.light`);
  }
  b.prop('both', 'logic:gate', 4.8, 1, 38.5, { data: { rule: 'all' } }).prop('open1', 'logic:memory', 15.4, 1, 38.5);
  door(b, 'door1', 10, DOORS.one, 4, BULB);
  b.wire('meml.state', 'both.in').wire('memr.state', 'both.in').wire('both.out', 'open1.on').wire('open1.state', 'door1.open');
  b.prop(null, 'core:neon', 10, 5.4, 38.02, { data: { text: 'SIDE BY SIDE', color: EMBER } });
  board(b, 13.4, 38.7, 'SIDE BY SIDE', 'Two plates, one door. Take one each.\n\nOn your own: a plate remembers you for six seconds. Run.');
}

/** Two lanes. Each plate opens the next door of the other lane, the last one also the way out for both. */
function leapfrog(b) {
  const steps = [
    // plate at          opens a door at            its memory stands at    a button behind that door, should it ever close
    { p: [5, 33.2], d: [15, DOORS.mouth, TEAL], m: [17.6, 32.5], out: [18.98, 29.4, LEFT] },
    { p: [15, 28.6], d: [5, DOORS.mouth, EMBER], m: [2.4, 32.5], out: [1.02, 29.4, RIGHT] },
    { p: [5, 28.6], d: [15, DOORS.middle, TEAL], m: [17.6, 27.5] },
    { p: [15, 23.4], d: [5, DOORS.middle, EMBER], m: [2.4, 27.5] },
  ];
  steps.forEach(({ p, d, m, out }, i) => {
    b.prop(`step${i}`, 'logic:plate', p[0], 1, p[1], { data: { color: d[2] } });
    b.prop(`hold${i}`, 'logic:memory', m[0], 1, m[1]);
    door(b, `leap${i}`, d[0], d[1], 2, d[2]);
    b.wire(`step${i}.stepped`, `hold${i}.on`).wire(`hold${i}.state`, `leap${i}.open`);
    if (out) b.prop(`out${i}`, 'logic:button-wall', out[0], 2, out[1], { yaw: out[2], data: { label: 'WAY BACK', color: BULB } }).wire(`out${i}.pressed`, `hold${i}.on`);
  });
  door(b, 'door2', 10, DOORS.two, 4, BULB);
  b.wire('hold3.state', 'door2.open');
  b.prop(null, 'core:neon', 10, 3.6, 32.02, { data: { text: 'LEAPFROG', color: TEAL } });
  board(b, 10, 32.3, 'LEAPFROG', 'Every plate opens a door for the other lane.\n\nFirst you help, then you are helped. On your own you do both.');
}

/** Two buttons in turn. Every change counts one, and every twelve seconds the machine forgets one. */
function tickTock(b) {
  b.prop('tick', 'logic:button', 4, 1, 12.6, { yaw: RIGHT, data: { label: 'TICK', color: EMBER, rest: 0.3 } }).prop('tock', 'logic:button', 16, 1, 12.6, { yaw: LEFT, data: { label: 'TOCK', color: TEAL, rest: 0.3 } });
  b.prop('turn', 'logic:memory', 16.8, 1, 10.5).prop('other', 'logic:gate', 4.8, 1, 10.5, { data: { rule: 'none' } });
  b.prop('tickl', 'logic:lamp', 2.4, 1, 12.6, { data: { color: EMBER } }).prop('tockl', 'logic:lamp', 17.6, 1, 12.6, { data: { color: TEAL } });
  b.wire('tick.pressed', 'turn.on').wire('tock.pressed', 'turn.off').wire('turn.state', 'other.in').wire('turn.state', 'tockl.light').wire('other.out', 'tickl.light');
  b.prop('sum', 'logic:counter', 6.3, 1, 10.5, { data: { target: 8, again: false } }).prop('open3', 'logic:memory', 15.4, 1, 10.5);
  door(b, 'door3', 10, DOORS.three, 4, BULB);
  b.wire('turn.state', 'sum.add').wire('other.out', 'sum.add').wire('sum.full', 'open3.on').wire('open3.state', 'door3.open');
  b.prop('here', 'logic:zone', 10, 1, 14, { data: { w: 18, h: 6, d: 7 } }).prop('awake', 'logic:gate', 3.4, 1, 10.5, { data: { rule: 'one' } }).prop('slip', 'logic:clock', 2, 1, 10.5, { data: { seconds: 12 } });
  b.wire('here.inside', 'awake.in').wire('open3.state', 'awake.in').wire('awake.out', 'slip.run').wire('slip.tick', 'sum.sub');
  b.prop('screen', 'logic:screen', 10, 5.35, 10.02, { data: { title: 'TICKS OF 8', color: BULB } }).wire('sum.count', 'screen.show');
  b.prop(null, 'core:neon', 1.02, 3, 12.6, { yaw: RIGHT, data: { text: 'TICK', color: EMBER } }).prop(null, 'core:neon', 18.98, 3, 12.6, { yaw: LEFT, data: { text: 'TOCK', color: TEAL } });
  board(b, 13.4, 10.7, 'TICK, TOCK', 'Press in turns, eight times. The lit side is next.\n\nIt forgets one tick every twelve seconds. Even a slow walker is faster.');
}

/** Two people in lights, the size of the wall. e: ember, t: teal, h: where the hands meet. */
const PEOPLE = [
  '....ee......tt....',
  '....ee......tt....',
  '..eeeeee..tttttt..',
  '..e.ee.ehht.tt.t..',
  '..e.ee......tt.t..',
  '....ee......tt....',
  '...e..e....t..t...',
];

function together(b) {
  b.box(0, 1, 0, 19, 8, 0, 'enamel-ink').box(0, 8, 0, 19, 8, 0, 'brass');
  PEOPLE.forEach((row, i) => [...row].forEach((c, x) => { if (c !== '.') b.block(x + 1, 7 - i, 0, { e: 'neon-ember', t: 'neon-teal', h: 'neon-bulb' }[c]); }));
  b.prop('goal', 'logic:zone', 10, 1, 4.5, { data: { w: 18, h: 4, d: 7 } });
  b.prop('left', 'logic:confetti', 3, 1, 3.5, { yaw: RIGHT }).prop('right', 'logic:confetti', 17, 1, 3.5, { yaw: LEFT }).prop('song', 'logic:chime', 2, 1, 1.8, { data: { sound: 'win' } });
  b.prop('voice', 'logic:announcer', 18, 1, 1.8, { data: { text: 'Every door is open and everybody is home. Well done.', to: 'all' } });
  b.wire('goal.entered', 'game.home').wire('game.won', 'song.play').wire('game.won', 'left.fire').wire('game.won', 'right.fire').wire('game.won', 'voice.say');       // the feast begins when the last one is here
  b.prop('back', 'logic:telepad', 10, 1, 3, { data: { color: BULB } }).wire('back.sent', 'home.arrive');
  b.prop(null, 'logic:board', 1.02, 1.2, 6, { yaw: RIGHT }).prop(null, 'core:bench', 17.6, 1, 6, { yaw: LEFT });
}

/** The house shuts its doors when the last one has left it, and once more when the next one comes, should it have slept in between. */
function shutAgain(b) {
  b.prop('far', 'logic:zone', 10, 1, 12.5, { data: { w: 18, h: 8, d: 23 } }).prop('near', 'logic:zone', 10, 1, 35, { data: { w: 18, h: 8, d: 23 } });
  b.prop('empty', 'logic:gate', 3, 1, 46.4, { yaw: Math.PI, data: { rule: 'none' } }).prop('somebody', 'logic:gate', 4.4, 1, 46.4, { yaw: Math.PI, data: { rule: 'any' } });
  for (const gate of ['empty', 'somebody']) {
    b.wire('far.inside', `${gate}.in`).wire('near.inside', `${gate}.in`);
    for (const latch of ['open1', 'hold0', 'hold1', 'hold2', 'hold3', 'open3']) b.wire(`${gate}.out`, `${latch}.off`);
    b.wire(`${gate}.out`, 'sum.reset');
  }
}

export default {
  id: 'together', title: 'Hand in Hand', icon: 'users', players: '2, or 1 with patience', minutes: 5, size: [20, 9, 54],
  blurb: 'Three rooms that open when you help each other.',
  build(b) {
    house(b);
    front(b);
    line(b, [9, 53], [9, 44], [4, 44], [4, 40], [9, 40], [9, 35], [4, 35], [4, 20], [9, 20], [9, 17], [3, 17], [3, 11], [9, 11], [9, 5]);
    sideBySide(b);
    leapfrog(b);
    tickTock(b);
    together(b);
    shutAgain(b);
  },
};
