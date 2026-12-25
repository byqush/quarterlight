// A word in passing: whoever speaks to a stranger gets one short line, and most of them know something useful. Rules for a line: true, dry and warm, at most twenty words
// or so, no exclamation mark, no key named, nothing about an answer of the Hunt, no name for the one who speaks. Beside it stands where its fact can be looked up.
// mark: the place it is about, which is then shown for a while. A line without `part` fits everybody; one with it belongs to whoever is doing just that.
import { every } from '../lib.js';

export const LINES = [
  // ── they know something about a place ──────────────────────────────────
  { text: 'My sister does the Drop in fifty-two. She will tell you herself.', mark: 'stairs-door', name: 'The Proving Stairs', up: 5.6 },                                 // motion/shared/defs/course.js
  { text: 'You have a wing on your back. Everybody has. Jump off something high and keep the jump held.', from: 'motion/shared/defs/air.js' },
  { text: 'The tram costs nothing. In the west it leaves the street and goes over the roofs. Take a seat.', mark: 'tram-stop', name: 'Tram, Market stop', up: 4 },        // hub/shared/defs/life.js
  { text: 'Playing is free in The Tuppenny. All eight games. My aunt took a year to believe it.', mark: 'arcade-front#2', name: 'The Tuppenny', up: 3 },                   // arcade/shared/defs/help.js
  { text: 'Every two minutes or so the weight goes out of The Float. Hold on to your hat.', mark: 'club-door', name: 'The Float', up: 4 },                                 // club/shared/defs/float.js
  { text: 'The Hatstand on the market hangs up eight other things every day. I was attached to yesterday\'s.', mark: 'market', name: 'The market', up: 5 },                // economy/shared/help.js
  { text: 'Lost & Found has one odd thing a day, for the whole city. I was late again.', mark: 'market', name: 'The market', up: 5 },                                      // economy/shared/help.js
  { text: 'If something glints in the street, walk into it. There are ten a day, and they are worth keeping.' },                                                          // economy/shared/help.js
  { text: 'Cats hate hurry. Come slowly, and one of them will let you stroke it.' },                                                                                // folk/shared/defs/life.js
  { text: 'Old Pell keeps a box of grain beside him. One handful, and the pigeons forgive you everything.', mark: 'folk-pigeon-keeper', name: 'Old Pell\'s pigeons', up: 3 },   // folk/server/life.js
  { text: 'Wren gives the first small machine away. It will follow you about. She cannot find out why.', mark: 'folk-mechanic', name: 'Wren\'s small machines', up: 3 },   // folk/server/pets.js
  { text: 'The door right under the coin is kept for you. Each of us reads something else on it.', mark: 'own-door', name: 'Your door', up: 6 },                          // hub/shared/defs/doors.js
  { text: 'One coin lights the sign over a world, once and for good. Then all of us can read its name from here.' },                                                      // docs/BIBLE.md, worlds/client/ignite
  { text: 'There is a stair behind the sign THE WAY UP. From its top you can go on from roof to roof.' },                                                                 // hub/shared/defs/below.js
  { text: 'Twelve coins fell out of the machine once, and nobody swept them up. The first lies on a roof.' },                                                                    // hub/shared/defs/below.js
  { text: 'There is a lever down under the Glass. I pulled it once. I would do it again.' },                                                                              // hub/shared/defs/below.js
  { text: 'Down in the Pit a machine goes rose just before it hits. Be somewhere else by then. My knee was not.', mark: 'arena-door', name: 'The Breakers', up: 4 },                      // arena/shared/defs/pit.js
  { text: 'In a cart, sparks are savings. Slide until they are white, then let go.', mark: 'race-display', name: 'The Chutes', up: 3.2 },                                 // race/shared/defs/drive.js
  { text: 'First Light is dark until somebody wakes it. Three sparks, nine streets. Take your time.', mark: 'light-door', name: 'First Light', up: 5.6 },                  // hub/shared/defs/post.js
  { text: 'Those grey hoods come off. Four bolts, all of them brass, and a steady hand.' },                                                                               // folk/shared/defs/raid.js
  { text: 'That grey office has a bell. Whoever rings it gets a visit. I would bring a friend.', mark: 'amalgam-office', name: 'The grey office', up: 3 },                // folk/server/raid.js
  { text: 'What runs over the great sign really happened. Lamps lit, records, that sort of thing. Look up now and then.' },                                              // hub/shared/defs/voice.js
  { text: 'You can knock at any door here. Somebody will answer. Not always with an answer.' },                                                                           // hub/client/life/knock.js
  // ── they are only passing ─────────────────────────────────────────────
  { text: 'I meant to be home before dark. It has been before dark for years.' },
  { text: 'I built a world once. One room and a chair. People come and sit in it.' },
  { text: 'Nice evening. It usually is.' },
  // ── on the terrace ────────────────────────────────────────────────────
  { part: 'railing', text: 'I come up here to look for new lights. Somebody down there has just got one, I think.' },
  { part: 'railing', text: 'Take the telescope beside us. It turns wherever you like, and it wants no coin.' },                                                           // core/client/telescope.js
  { part: 'shows', text: 'Third light from the left, that is ours. We think.' },
  { part: 'child', text: 'I am not lost. I am looking at things.' },
  { part: 'wing', text: 'Over the railing, jump, and keep the jump held. The first time is the longest.' },                                                                   // motion/shared/defs/air.js
  { part: 'wing', text: 'Those brass chutes at the end of the railing carry people, too. I like to choose my own way down.', mark: 'coinway', name: 'The Terrace Chute', up: 2.5 },   // hub/shared/defs/below.js
  { part: 'bench', text: 'Sit down, if you like. Benches are free, and so is the view.' },
  // ── down in the city ──────────────────────────────────────────────────
  { part: 'busker', text: 'It is a machine in a suitcase. I clap all the same. There is a lever for another tune, it knows five.' },                                      // club/shared/defs/make.js
  { part: 'queue', text: 'Talk to Big Tam. He asks for small favours now and then, and he pays.' },                                                                       // folk/shared/favours.js
  { part: 'queue', text: 'When Big Tam is out, we help ourselves. He can tell from the pot.' },
  { part: 'eats', text: 'Hot. Wait. Worth it.' },
  { part: 'board', text: 'My move. It has been my move for some time.' },
  { part: 'board', text: 'We never count. Whoever wins has to buy the noodles.' },
  { part: 'ladder', text: 'One more turn and it burns. We have said that before. I only hold the ladder.' },
  { part: 'stop', text: 'The numbers up there count the seconds to the next car. You can also get in while it is moving.' },                                              // hub/shared/defs/life.js
  { part: 'tram', text: 'Stay on past Breakers Road. That is where it goes up.' },                                                                                           // hub/shared/tram.js
  { part: 'hurry', text: 'Later. I am late.' },
  { part: 'cart', text: 'Not open yet. I am only taking it for a walk.' },
  // ── next door: they speak of the place they are in, and of nothing else (house) ──
  { house: true, part: 'hall-play', text: 'Do you want this one? Take it. I can lose just as well over there.' },                                                                 // client/terrace/nextdoor.js
  { house: true, part: 'hall-play', text: 'Ida left a line on every machine in here. I come to look at the gap.' },                                                           // arcade/README.md, tables
  { house: true, part: 'hall-watch', text: 'Nobody has asked me to help. I am helping.' },
  { house: true, part: 'hall-wait', text: 'That is my coin on the glass. It means I have got next. You go first, the coin has time.' },                                        // docs/BIBLE.md
  { house: true, part: 'hall-bench', text: 'From here you hear all eight games at once, and lose none of them.' },                                                             // arcade/shared/games
  { house: true, part: 'chutes-kerb', text: 'Three laps, and every one of them comes past down there. I have never blinked at the right moment.' },                          // race/shared/ids.js, site.js
  { house: true, part: 'chutes-kerb', text: 'The carts are free. Sit down in one and it is yours until you get out.' },                                                    // race/shared/ids.js, CART
  { house: true, part: 'chutes-rail', text: 'When one comes by, we shout. They cannot hear it. We shout all the same.' },
  { house: true, part: 'chutes-rail', text: 'The long road is one mile. It rolls up behind you, so there is no use in looking back.' },                                        // race/README.md
  { house: true, part: 'pit-edge', text: 'Up here nobody can hurt you. Down there everything tries. I like it up here.' },                                                   // arena/client/yard
  { house: true, part: 'pit-edge', text: 'They jump out of the walls. There are four shutters. Never stand before one.' },                                                    // arena/server/world/pit.js
  { house: true, part: 'pit-terrace', text: 'I only came to see the crane. It is a good crane.' },                                                                            // arena/server/world/yard.js
];
export const ENOUGH = 'That is all I know. Ask the next one, they know something else.';

const TELLS = 3;                              // lines one stranger has before they send you on
const REST_MS = 1200, WORD_MS = 340, LEAST_MS = 3600;       // before the next press counts, and how long a line stays
const LOST_MS = 350, REST_OF_IT = 1800;       // so long the bubble may be out of sight before the words stand in the strip below, and how long they stay there at least
const SHOWN_MS = 45000, REACHED = 9;          // how long the mark of a place stays, and the metres at which it has done its work
// What the crosshair lies on is worth 1200 to client/kernel/interact.js, and a rank 10. So this rank is below everything else within reach even when one looks straight at a
// stranger and past the other thing: a door, a companion, and above all a real player, who has -10.
export const LAST_OF_ALL = -140;

/** The next line for this player from somebody who does `part`: what fits them first, then what has not been heard for longest. heard: text -> number of the hearing. */
export function pickLine(part, heard, chance) {
  const age = l => heard.get(l.text) ?? 0, own = LINES.filter(l => l.part === part), fresh = own.filter(l => !heard.has(l.text));
  const list = fresh.length ? fresh : own[0]?.house ? own : LINES.filter(l => !l.part), least = Math.min(...list.map(age));
  const pool = list.filter(l => age(l) === least);
  return pool[Math.floor(chance * pool.length)];
}

export function createWords({ folk, app, stage, chance }) {
  const heard = new Map(), spot = [0, 0, 0], told = { id: '', n: 0 };
  let voice = null, last = -REST_MS, sign = null, aloud = null, met = null, lost = 0;      // met: whom the prompt means; lost: ms the words have been out of sight, or -1 when they need no strip

  const shell = () => app.tryUse('shell');
  /** The bubble hangs over the one who speaks, two steps away. The same words in a strip below it hid that person on a phone, so they are there only for whoever wants captions large, or all of them. */
  function tell(text, ms) {
    lost = 0;
    if (!voice || app.settings.get('shell.captions') === 'everything' || app.settings.get('shell.captionSize') > 1) { lost = -1; shell()?.caption?.(text, { who: 'A stranger', ms }); return; }
    if (!aloud) app.ui.root.append(aloud = app.ui.h('p.sr-only', { role: 'status' }));
    aloud.textContent = `A stranger: ${text}`;
  }
  function unmark() { sign?.off?.(); sign = null; }
  function markPlace({ mark, name, up = 3 }) {
    if (!mark || !folk.inCity()) return;
    const m = folk.mark(mark), p = app.player;
    if (!m || Math.hypot(m.x - p.x, m.z - p.z) < REACHED * 1.6) return;
    unmark();
    const off = shell()?.marker?.({ id: 'folk.stranger', at: [m.x, m.y + up, m.z], label: name, kind: 'place' });
    sign = { off, x: m.x, z: m.z, until: performance.now() + SHOWN_MS };
  }

  function hello() {
    const who = stage.target() ?? met;                                    // in the moment of the press they may have turned to go, or climbed the railing: they answer all the same
    if (!who) return;
    if (told.id !== who.id) { told.id = who.id; told.n = 0; }
    const line = told.n++ < TELLS ? pickLine(who.part, heard, chance(app.store.get('me')?.id ?? 'somebody', heard.size)) : { text: ENOUGH };
    heard.set(line.text, heard.size + 1);
    last = performance.now();
    const ms = Math.max(LEAST_MS, line.text.split(' ').length * WORD_MS + 1400);
    voice ??= folk.figures?.voice?.();
    if (voice) { voice.pose.x = who.x; voice.pose.y = who.y; voice.pose.z = who.z; voice.tall(who.look.tall); voice.say(line.text, ms); }
    stage.speak(who);
    app.audio.play(`folk:voice-hum-${line.text.length < 35 ? 's' : 'm'}`, { rate: who.look.pitch, volume: 0.55, at: [who.x, who.y + 1.5, who.z] });
    tell(line.text, ms);
    markPlace(line);
  }

  app.interact.add({
    id: 'folk:stranger', range: 2.9, priority: LAST_OF_ALL, label: 'Say hello', run: hello,
    at() { const t = stage.target(); if (!t) return null; met = t; spot[0] = t.x; spot[1] = t.y + 1.2 * t.look.tall; spot[2] = t.z; return spot; },
    enabled: () => performance.now() - last > REST_MS && !folk.talk?.with?.() && app.player.mode !== 'seat',
  });
  /** Somebody who walks on, or stands behind a post, is heard out all the same: then the words stand below. */
  function follow(dt) {
    if (lost < 0 || !voice?.said) return;
    lost = voice.shown ? 0 : lost + dt * 1000;
    if (lost > LOST_MS) { lost = -1; shell()?.caption?.(voice.said, { who: 'A stranger', ms: Math.max(REST_OF_IT, voice.saidUntil - folk.now()) }); }
  }
  const look = every(500, () => { if (sign && (performance.now() > sign.until || Math.hypot(sign.x - app.player.x, sign.z - app.player.z) < REACHED)) unmark(); });

  return {
    /** Every frame, after everybody has been put into their place: the words follow whoever said them. */
    update(dt) { const m = stage.speaker(); if (m && voice) { voice.pose.x = m.x; voice.pose.y = m.y; voice.pose.z = m.z; } follow(dt); if (sign) look(dt); },
    clear() { unmark(); voice?.hush(); told.id = ''; met = null; },
  };
}
