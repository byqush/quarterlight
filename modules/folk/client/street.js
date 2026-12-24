// The people of the city as the server places them: whoever has a leg in the state of the room gets a figure. Owner: W19.1.
import { PERSON_KEY } from '../shared/ids.js';
import { personOf } from '../shared/people.js';

const TRAM = [44.4, 57.6];                    // metres from the middle of the Glass: in the ring street nobody stops to talk (server/street/day.js)
const VOICE = 14;                             // metres within which a line that is said aloud is heard, too

export function create(folk) {
  const { app } = folk;

  function onTheRails({ x, z }) {
    const m = folk.inCity() ? folk.mark('glass') : null;
    if (!m) return false;
    const r = Math.hypot(x - m.x, z - m.z);
    return r > TRAM[0] && r < TRAM[1];
  }

  function set(id, leg) {
    const known = folk.figures?.get(id);
    if (!leg) { known?.remove(); return; }
    if (known) { known.go(leg); return; }
    const who = personOf(id) ?? leg.who;
    if (!who) return;
    const f = folk.figures?.add({
      id, name: who.name, trade: who.trade, recipe: who.recipe, leg, kind: 'folk',
      use: { label: `Talk to ${who.name}`, enabled: () => !(f?.pose.speed > 0 && onTheRails(f.pose)), run: () => folk.talk?.open(id) },
    });
  }

  function hear({ id, text, ms, act }) {
    const f = folk.figures?.get(id);
    if (!f || folk.talk?.with?.() === id) return;
    f.say(text, ms);
    if (act) f.play(act);
    if (f.d > VOICE) return;
    if (folk.talk?.voice) folk.talk.voice(id, f.pose, text); else app.audio.play(`folk:voice-hum-${text.length < 35 ? 's' : 'm'}`, { rate: personOf(id)?.pitch ?? 1, volume: 0.6, at: [f.pose.x, f.pose.y + 1.6, f.pose.z] });
  }

  const clear = () => { for (const f of folk.figures?.all() ?? []) f.remove(); };
  app.bus.on('world:enter', () => {
    const state = app.store.get('state') ?? {};
    for (const f of folk.figures?.all() ?? []) if (f.kind === 'folk' && !state[PERSON_KEY + f.id]) f.remove();      // back after a broken line: whoever has gone meanwhile
    for (const [key, leg] of Object.entries(state)) if (key.startsWith(PERSON_KEY)) set(key.slice(PERSON_KEY.length), leg);
  });
  app.bus.on('state', ({ key, value }) => { if (key.startsWith(PERSON_KEY)) set(key.slice(PERSON_KEY.length), value); });
  app.bus.on('world:leave', clear);
  folk.hear('bubble', hear);

  return {
    /** Where somebody is in this room right now, { x, y, z, ... }, or null. */
    where: id => folk.figures?.get(id)?.pose ?? null,
  };
}
