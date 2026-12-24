// Companions: who gets one, what it is called, whom it follows, and the lost things it finds. A companion is an item in the slot `pet` with its name in the
// meta, so the kernel saves it, shows it to everybody in the room and brings it through every door. Where it walks is nobody's business but the browsers'.
// Owner: W19.3.
import { BOLT, MSG, PET_SLOT, PROP } from '../shared/ids.js';
import { BENCH_REACH, PETS, kindOf, petItem } from '../shared/defs/pets.js';
import { createFinds } from './pets/finds.js';

const BESIDE = 2.1;                           // metres from the mechanic to the middle of her bench
const HEARD = 30, HAND = 12;                  // metres: who sees somebody being stroked, and how far its owner may be from the hand (it runs about)

export function create(folk) {
  const { k } = folk, finds = createFinds(folk);

  /** The bench stands beside the mechanic, one step back, facing the same visitors. */
  function furnish(room) {
    const m = folk.isCity(room) && folk.mark(room.world, 'folk-mechanic');
    if (!m || room.props.all(PROP.bench).length) return;
    const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
    folk.place(room, PROP.bench, { x: m.x + c * BESIDE - s * 0.2, y: m.y, z: m.z - s * BESIDE - c * 0.2, yaw: m.yaw });
  }

  function atBench(ctx) {
    const { room, player } = ctx, near = room && player && room.props.all(PROP.bench).some(b => folk.dist(b, player) <= BENCH_REACH);
    if (!near) k.fail('Wren Tully keeps her machines on the bench beside her, in Overglass. Go up to it.');
  }
  function mine(userId, stackId) {
    const stack = k.inventory.get(stackId);
    return stack?.userId === userId && kindOf(stack.item) ? stack : k.fail('That companion does not belong to you.');
  }

  const PAY = {
    gift(userId) { if (!k.store.claim(`user:${userId}`, 'pet-gift', k.now())) k.fail('Wren has given you one already. The others cost coins or brass bolts.'); },
    coins(userId, pet) {
      if (!k.wallet.spend(userId, pet.coins, `${pet.title}, from Wren Tully`)) k.fail(`That one costs ${pet.coins} coins, and you have ${k.wallet.balance(userId)}. People in the city pay for favours.`);
    },
    bolts(userId, pet) {
      if (!k.inventory.remove(userId, BOLT, pet.bolts)) k.fail(`That one costs ${pet.bolts} brass bolts, and you have ${k.inventory.count(userId, BOLT)}. They sit in the meters of the Collectors.`);
    },
  };

  folk.on('adopt', (ctx, { kind, pay }) => {
    const pet = Object.hasOwn(PETS, kind) ? PETS[kind] : k.fail('Wren has never built one of those.'), me = ctx.user.id;
    atBench(ctx);
    if (k.inventory.count(me, petItem(kind))) k.fail(`You have a ${pet.title.toLowerCase()} already. One of each, says Wren. They get jealous.`);
    // The price and the machine change hands in one step, or not at all.
    const stack = k.db.tx(() => {
      PAY[pay](me, pet);
      const got = k.inventory.add(me, petItem(kind), 1, { meta: { name: pet.name } });
      k.inventory.equip(me, got.id);
      return got;
    });
    folk.favours?.progress?.(me, 'pet');
    return { stack: stack.id };
  }, { rate: [10, 10], room: true });

  folk.on('name', (ctx, d) => {
    const stack = mine(ctx.user.id, d.stack), checked = k.tryUse('accounts')?.clean?.(d.name, { strict: true }) ?? { text: d.name, ok: true }, name = checked.text.replace(/\s+/g, ' ').trim();
    if (!checked.ok) k.fail(checked.reason ?? 'That name does not work. Please choose another one.');
    if (!name) k.fail('A name needs at least one letter.');
    k.inventory.setMeta(stack.id, { ...stack.meta, name });
    return { name };
  }, { rate: [6, 20] });

  folk.on('call', (ctx, { stack }) => {
    if (stack) k.inventory.equip(ctx.user.id, mine(ctx.user.id, stack).id); else k.inventory.unequip(ctx.user.id, PET_SLOT);
    return {};
  });

  folk.on('stroke', (ctx, { user }) => {
    const { room, player } = ctx, me = ctx.user.id, owner = room?.players.get(user);
    if (!owner || !k.inventory.equipped(user)[PET_SLOT]) k.fail('It has run home.');
    if (folk.dist(owner, player) > HAND) k.fail('It is too far away to stroke. Go closer.');
    // Between blocked people nobody hears of it, and whoever strokes cannot tell.
    if (user !== me && k.tryUse('accounts')?.blocked?.(me, user)) return {};
    room.send(MSG.stroked, { user, by: me, at: k.now() }, { near: [owner.x, owner.y, owner.z, HEARD], except: me });
    return {};
  }, { rate: [8, 10], room: true });

  k.bus.on('room:open', ({ room }) => furnish(room));
  k.bus.on('room:join', ({ player }) => { finds.follow(player.id, Boolean(k.inventory.equipped(player.id)[PET_SLOT])); finds.again(player.id); });
  k.bus.on('room:back', ({ player }) => finds.again(player.id));
  k.bus.on('item:equip', ({ userId, equipped }) => { if (k.rooms.playerOf(userId)) finds.follow(userId, Boolean(equipped[PET_SLOT])); });
  // Somebody who presses F5 is offline for a moment. What was found for them waits a little.
  k.bus.on('user:offline', ({ user }) => { k.after(60000, () => { if (!k.users.isOnline(user.id)) finds.forget(user.id); }); });
  k.bus.on('user:remove', ({ user }) => {
    finds.forget(user.id);
    for (const key of ['pets', 'pet-gift']) k.store.del(`user:${user.id}`, key);
  });

  return {
    /** { kind, name, stack } of whoever walks with this player, or null. */
    of(userId) { const e = k.inventory.equipped(userId)[PET_SLOT], kind = kindOf(e?.item); return kind ? { kind, name: e.meta?.name ?? PETS[kind]?.name, stack: e.stack } : null; },
    finds,
    start() { finds.start(); for (const room of folk.cities()) furnish(room); },
  };
}
