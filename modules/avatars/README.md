# avatars

Who you are: looks, clothes, things in the hand, dyes, emotes, portraits, names above heads, arrivals. Design, file list and all messages: `docs/squads/L04.md`.

**A look** is one JSON value, `user.avatar`: the plain parts everybody may choose, plus `worn`, the clothes from the closet. The server writes `worn` from the inventory (`server/closet.js`) and replaces whatever a browser claims,
so everything that can draw `user.avatar` shows the right clothes. Prices, ownership, pots and the thing in the hand are checked on the server as well.

**What a player finds here**

- *Mirror room* (K, or a dressing mirror): body, face, hair and everyday clothes for free; a closet to try on, buy and dye; six saved outfits. The first visit opens it by itself and can be skipped.
  What is not decided yet waits in the browser (`client/mirror/keep.js`): after F5 the first visit goes on where it was, and a change of clothes is asked about. A look that could not be sent waits there too.
  On a phone colour and initials have a tab of their own, "Name tag", so that Skip and Step through are always whole.
  The big button stands in the corner at the lower right, at every size of window and of text and on every tab. Until its picture is drawn, a body shows its outline (`client/mirror/outlines.js`).
  Messages come up in the corner of the stage, on an upright phone at the feet of the figure: never over the face, the hint or a button. What is wrong with the initials has a line of its own above them.
- *Sixty wearables* and *twelve things for the hand*, each of which does something. Two pieces of clothing and a lantern belong to everybody from the first day.
- *Dyes*: colours are free, a finish (velvet, lacquer, chrome, neon glow) takes one pot. Both stay with the thing when it changes hands.
- *24 emotes* in a wheel, four of them for two people. Those only start after the other person has said yes.
  Under a finger the key "Emotes" continues the touch keys of `shell`: on top of them upright, below them sideways. It is away while one drives or builds.
- *Arrivals*: whoever comes, and whoever has just chosen a first look, is put together in front of a lit window; whoever leaves folds into a line of light. While fewer than five real people are in a world, one line says who has come, with a mark on the compass for a minute, and, twelve seconds later so that F5 is no goodbye, who has left (`client/faces/news.js`).

**A new wearable**: an entry in `shared/wearables.js` and a shape under the same id in `client/wear/`. The drawing tools are explained in `client/kernel/avatars-pieces.js`. Other modules register a shape with `app.avatars.piece(itemId, def)`.

**Colours** have names: `colourName(hex)` in `shared/colours.js`. A new colour in any field needs an entry there, the test says so. **Gestures for two** stand in the person menu under the group `greet`.

## Services

Browser `avatars`

| Member | |
| --- | --- |
| `portrait(look, size, { name }) -> Promise<url>` | head and shoulders; `look` may be null, then the name decides |
| `picture(itemId, size, { c, f }) -> Promise<url>` | a wearable on a shop figure, or a thing for the hand; colours and finish are optional |
| `wardrobe({ tab })` | opens the mirror room at `body`, `face`, `hair`, `clothes`, `closet` or `outfits` |
| `editor(el, { recipe, onChange }) -> Off` | the plain parts of a look inside another panel |
| `emote(id)` | does it, as if chosen in the wheel |
| `plates.tag(userId, { text, color } or null)` | a small label before a name. Without one the name shows `extra.row` |

Server `avatars`: `look(userId)`, `worn(userId)`, `dress(userId, { look, clothes })`.

## Events (server bus)

`avatars:chosen { userId }` the first look somebody chooses, `avatars:buy { userId, itemId, price }`, `avatars:dye { userId, itemId, finish }`, `avatars:duo { a, b, id }` two people did something together.

## Keys

| Key | Gamepad | |
| --- | --- | --- |
| K | | wardrobe |
| G, held | LB | wheel of emotes; a tap repeats the last one. Q and E, the wheel or RB change the ring, 1 to 8 choose |
| Q or left click | RT | uses what is in the hand. A thing in the pocket (`economy`) goes first |
| Y / N | right / left | answers a question for two, only while one is open |

Setting *Wheel of emotes*: hold the key, or press it once. **Prop** `avatars:mirror`; one stands on the mark `mirror` of every system world that has it. **Help pages** `avatars:look`, `avatars:closet`, `avatars:hand`, `avatars:emotes`.
**Sounds** for others to use: `avatars:arrive`, `avatars:leave`, `avatars:clap`, `avatars:highfive`. **Effect** `avatars:motes`.

## Tests

- `node tools/test.mjs avatars` closet, colours, dyes, emotes, faces, gear, layers, mirror, phone (a real browser, two minutes: the mirror room at every size of window and text, the outlines, the key for emotes), wear; `node --test tests/avatars.test.js` the kernel's figures
- `node tools/check.mjs avatars` loads both sides
- `node modules/avatars/test/crowd.mjs` half a minute in a real browser: what sixty dressed people cost, and how smoothly they come in
