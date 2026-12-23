# avatars

Who you are: looks, clothes, things in the hand, dyes, emotes, portraits, names above heads, arrivals. Design and file list: `docs/squads/L04.md`.

**A look** is one JSON value, `user.avatar`: the plain parts everybody may choose, plus `worn`, the clothes from the closet. The server writes `worn` from the inventory (`server/closet.js`) and replaces whatever a browser claims,
so everything that can draw `user.avatar` shows the right clothes.

**A new wearable**: an entry in `shared/wearables.js` and a shape under the same id in `client/wear/`. The drawing tools are explained in `client/kernel/avatars-pieces.js`.

**Services.** Browser `avatars`: `portrait(look, size, { name })`, `picture(itemId, size, { c, f })`, `wardrobe({ tab })`, `editor(el, { recipe, onChange })`, `emote(id)`, `plates.tag(userId, { text, color })`.
Server `avatars`: `look(userId)`, `worn(userId)`, `dress(userId, { look, clothes })`.

**Events** (server bus): `avatars:chosen { userId }` the first look somebody chooses, `avatars:buy { userId, itemId, price }`, `avatars:dye { userId, itemId, finish }`, `avatars:duo { a, b, id }` two people did something together.

**Keys**: K wardrobe, G emotes (hold), Q or click uses what is in the hand. **Prop**: `avatars:mirror`, one stands on the mark `mirror` of Overglass.

Test: `node --test "modules/avatars/test/*.test.js"`, `node --test tests/avatars.test.js`, `node tools/check.mjs avatars`.
