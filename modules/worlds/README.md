# worlds

Making a world, lighting it with one coin, looking after it, finding it again: the cabinet and the world maker, the marquee with its coin slot, the settings of a world (L), invitations, the atlas (M), the page and guest book of every world, and six small worlds of the house.
Design, files and owners: `docs/squads/L07.md`. What passes between browser and server: `shared/messages.js`, the only list.

| Part | Server | Browser |
| --- | --- | --- |
| core: cards, likes, guest book, visitor numbers, pictures | `server/core/` | `client/core/` |
| the wish: cabinet and maker | `server/wish.js` | `client/wish/` |
| keeping: settings, builders, invitations, saved states | `server/keep.js`, `server/invites.js` | `client/keep/` |
| the atlas: sky, list, page of a world | `server/atlas.js` | `client/atlas/` |
| the coin: slot, ceremony, flight, name over the city, doors of the ring | `server/ignite.js` | `client/ignite/` |
| six worlds of the house | `server/stage.js`, `server/stage/` | `client/stage/` |

**Service `worlds`, server**

| Member | What it does |
| --- | --- |
| `featured(n)` | cards of the worlds that deserve a door right now, lit worlds of players first, then the house |
| `card(idOrSlug, user)` | what a browser may know about a world, null when this user must not know it. Without a user only open worlds |
| `friendsIn(worldId, userId)` | ids of the friends who are in there, without those who keep their place to themselves |
| `lit(worldId)` | `{ by, at }` of the coin, or null |

**Service `worlds`, browser**

| Member | What it does |
| --- | --- |
| `atlas(tab)`, `page(worldId)`, `create(opts)` | open the atlas, the page of a world, the maker |
| `settings(worldId, tab)` | opens the settings, by default those of this world. `tab`: `world`, `sky`, `rules`, `people`, `invites`, `states`, `visitors` |
| `code()` | opens the place where an invitation code is typed |
| `pick({ title, mine })` | lets the player choose a world: Promise of its card, or null |
| `thumb(idOrCard)`, `picture(card, attrs)` | the 16:9 picture of a world as an address, or as an element that loads when it can be seen |
| `mini` | living miniatures: `show`, `still`, `mesh`, see `client/core/view.js` |

A picture is the cover the wright took, else the poster of a house world (`client/core/posters.js`, painted by code), else a miniature drawn from the blocks. The miniatures are made in a thread of their own (`server/core/sketch-worker.js`) and kept until the world changes.

**Events, server:** `worlds:ignite { world, userId }` when a coin lights a world for the first time, `worlds:publish { world, userId }` when it opens to everybody, `worlds:like { worldId, userId }` once per person and world, `worlds:signed { worldId, userId }`.
**Events, browser:** `worlds:card { card }` when a card has news, `worlds:gone { id }`.

**Props:** `worlds:wish` the cabinet, `worlds:slot` the marquee with its slot, and the furniture of the house worlds in `shared/props-stage.js`.

**Keys:** M atlas, V sky or list while the atlas is open, L settings of this world, E at the cabinet and at the slot. Y and N answer a call when the social module is off.

**Works without** accounts, social, economy, shell and atmos. With them: friends to call and to see in the sky, wrights whose name opens their card, more skies, a hint in the library.

**Rules it keeps:** a world that is not public is told to nobody but its people, not even as a number. A friend who hides their place is not named on cards, in the list or in the sky. A coin is taken once, and never twice for the same world. Likes and lines in a guest book need a visit first.

**Cost** (quality 2, 1600x900, integrated graphics): at most 0.07 ms per frame in the city, 0.3 ms in the Model Room with 15 people, two draw calls for a name in the sky. Each house world draws in under 120 calls.

**Handbook:** six pages in the group "Worlds", `shared/help.js`.

**Test:** `node tools/test.mjs worlds`, `node tools/check.mjs worlds`.
