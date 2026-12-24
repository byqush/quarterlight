# economy

Coins, things and dealing: the bag (I), six stalls in the market of Overglass, counters for any world, the workbench, the swap board, trading face to face, and twelve numbered artifacts.
All coins go through `k.wallet`, all things through `k.inventory`. Design, files and owners: `docs/squads/L11.md`.

**Service `economy`, server**

| Member | What it does |
| --- | --- |
| `reward(userId, { coins, items, once }, reason, key)` | the way to pay a player. `reason` is shown to them. `key` such as `'race:mile:<run>'` pays once, ever; the word before the first colon is the source, limited to 300 coins a day, all sources together to 1,000. `items`: ids or `{ item, qty }`. `once: true` for a prize of a lifetime: needs a key, ignores the limits. Answers `{ coins, items, capped, repeated }` |
| `give(userId, itemId, qty, { how, key })` | creates things without coins; numbers artifacts. Null when the key was used or the edition is complete |
| `handOver(from, to, [{ stack, qty }], how)` | moves things between players, all or nothing, and writes the history of artifacts |
| `mayGive(userId)` | null, or one sentence with everything this person still lacks before handing things to others: password, earned coins, or both |
| `shop(def)`, `open(player, shopId)` | a shop of your own, see `docs/squads/L11.md` |
| `usable(itemId, { run })` | what happens when a thing is used, see `server/use.js` |
| `quiet(room, sentence or null)` | switches toys and powers off in a room, for races and fights |
| `left(itemId)`, `history(itemId, no)` | artifacts: how many can still be made, who had this one |

**Service `economy`, browser:** `bag()`, `shop(id)`, `trade(userId)`, `itemIcon(itemId) -> url`, `picture(itemId, size) -> <img>` that fills in by itself, `tile({ item, qty, meta, price, onclick })`,
`look(itemId, (kit, def, meta) => Object3D)` registers the model of your item (half a metre, standing on y = 0, front to +Z), `model(itemId)` builds it, `usable(itemId, use => off)` draws an effect.

**Sounds in the browser:** `client/synth.js`, `soundsOf(audio)` is the one place where sounds are made. `client/models/press.js` melts a stall into few draw calls.

**Limits it keeps:** 300 coins a day from one source and 1,000 from all, dealing with others from 50 earned coins on, a password before handing anything over, 12 offers on the board and 8 on a counter, 12 counters in a world.

**Events:** emits `economy:sale { itemId, qty, price, from, to }` when something changes hands between players and `economy:buy { userId, item, qty, coins }` when a shop has sold something (coins 0: paid with something else, such as tickets). Listens to `room:join`, `build:first`, `worlds:ignite`, `worlds:like`, `social:friend` and pays for them itself: nobody else needs to.

**Keys:** I bag, Q uses what is in the pocket (item slot `pocket`; it goes before the thing in the hand), J follows a bell, Y and N answer a question to trade when the social module is off.

**Handbook:** five pages in the group "Things and coins", `shared/help.js`.

**Test:** `node tools/test.mjs economy`, `node tools/check.mjs economy`.
