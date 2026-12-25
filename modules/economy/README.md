# economy

Coins, things and dealing: the bag (I), six stalls in the market of Overglass, counters for any world, the workbench, the swap board, trading face to face, and twelve numbered artifacts.
All coins go through `k.wallet`, all things through `k.inventory`. Design, files and owners: `docs/squads/L11.md`.

**Service `economy`, server**

| Member | What it does |
| --- | --- |
| `reward(userId, { coins, items, once }, reason, key)` | the way to pay a player. `reason` is shown to them. `key` such as `'race:mile:<run>'` pays once, ever; the word before the first colon is the source, limited to 150 coins a day (240 from the townsfolk), all sources together to 300. `items`: ids or `{ item, qty }`. `once: true` for a prize of a lifetime: needs a key, ignores the limits. Answers `{ coins, items, capped, repeated }` |
| `payLeft(userId, source)` | coins this source can still pay the player today, after its own limit and the one of the day. A card that promises a pay asks here first |
| `give(userId, itemId, qty, { how, key })` | creates things without coins; numbers artifacts. Null when the key was used or the edition is complete |
| `handOver(from, to, [{ stack, qty }], how)` | moves things between players, all or nothing, and writes the history of artifacts |
| `toldOf(ownerId, visitorId)` | whether this owner has just read, with the coins for it, that this person came into a world of theirs. Whoever wants to tell the same keeps quiet then (`modules/social/server/arrivals.js`) |
| `mayGive(userId)` | null when this person may hand coins and things to others. Otherwise one sentence for them to read, with everything they still lack: a password, 100 coins earned here, or both. The welcome does not count, nor do coins that other names bring: friends, likes, visitors, a given quarter (`EARN_NOT` in `shared/rules.js`). It changes nothing and costs one small query, so ask it at the moment something is handed over, for example before a stake |
| `shop(def)`, `open(player, shopId)` | a shop of your own, see `docs/squads/L11.md` |
| `usable(itemId, { run })` | what happens when a thing is used, see `server/use.js` |
| `quiet(room, sentence or null)` | switches toys and powers off in a room, for races and fights |
| `left(itemId)`, `history(itemId, no)` | artifacts: how many can still be made, who had this one |

**Service `economy`, browser:** `bag()`, `shop(id)`, `trade(userId)`, `itemIcon(itemId) -> url`, `picture(itemId, size) -> <img>` that fills in by itself, `tile({ item, qty, meta, price, onclick })`,
`look(itemId, (kit, def, meta) => Object3D)` registers the model of your item (half a metre, standing on y = 0, front to +Z), `model(itemId)` builds it, `usable(itemId, use => off)` draws an effect.

**Sounds in the browser:** `client/synth.js`, `soundsOf(audio)` is the one place where sounds are made. `client/models/press.js` melts a stall into few draw calls.

**Limits it keeps:** 150 coins a day from one source (240 from the townsfolk, 60 for visitors, 45 for likes, 50 for friends) and 300 from all, dealing with others from 100 coins earned here on (coins from friends, likes, visitors and a given quarter do not count), a password before handing anything over, 12 offers on the board and 8 on a counter, 12 counters in a world.

**Events:** emits `economy:sale { itemId, qty, price, from, to }` when something changes hands between players and `economy:buy { userId, item, qty, coins }` when a shop has sold something (coins 0: paid with something else, such as tickets). Listens to `room:join`, `build:first`, `worlds:ignite`, `worlds:like`, `social:friend` and pays for them itself: nobody else needs to. Listens to `avatars:dye { userId, stack }`: an offer of that thing comes down, and a trade with it has to be agreed on again. A module that changes the `meta` of something tradable in another way needs such an event too; without it only the last look before a swap at the table notices.

**A line that breaks** ends a trade on `room:lost`, also when a new line takes the place of one that died in silence. The page does not guess how it ended: after `net:back` it asks with `economy.trade-leave`, which answers `{ done }`: true, false, or null when nobody knows any more. When the server stops on purpose, `server:stop` ends every table with a sentence for both.

**Big buttons rest for a second** (`createRest` in `client/cards.js`) after every deal and whenever another thing has come under them by itself, so a double click never buys twice. The same goes for a narrow window, where the chosen offer covers the list, and for a thing that costs the same but looks different. At the trading table a second click within half a second does not take "Agree" back. After a deal the focus goes to the chosen tile (`land`), never to a button that buys: a long press on Enter clicks again and again.

**Keys:** I bag, Q uses what is in the pocket (item slot `pocket`; it goes before the thing in the hand), J follows a bell, Y and N answer a question to trade when the social module is off.

**One present a day** (`shared/presents.js`, `server/presents.js`, `presents-together.js`, `presents-put.js`, `client/presents.js`, `presents-scene.js`, `models/presents.js`): everybody, guests too, finds one parcel in the bag each day that can only be given away, from the card of a person. `THINGS` has the twelve things that can be in it. The parcel becomes the thing in one transaction the moment the other one says yes; the few seconds of unwrapping only show what has happened already. One a day per giver, one a day per pair. Nothing of it can be sold, traded, dropped, shown behind glass, taken apart or given on. A new thing needs a line in `THINGS`, a model in `client/models/presents.js` and, if it is put up, a prop in `PROPS`.

**Handbook:** six pages in the group "Things and coins", `shared/help.js`.

**Test:** `node tools/test.mjs economy`, `node tools/check.mjs economy`. `test/page.test.js` plays the panels in a real browser, `test/fair.test.js` has the dyed things and the broken lines, `test/press.test.js` the ways in which new names tried to make coins for one purse, `test/presents.test.js` the same for presents, `test/presents-page.test.js` plays one present in a real browser.
