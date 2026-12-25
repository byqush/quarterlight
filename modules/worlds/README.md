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
| `rides(userId, worldId)` | does the coin of somebody else take this person to that world within the next moments? Then the party does not ask |
| `bring(worldId, hostId, guestId)` | may this host bring this guest there? null for yes, else a sentence for the host that says why not. Changes nothing and tells nobody |
| `call(worldId, user, userId)` | calls somebody into the world, with everything a call from the settings does. Throws a sentence for the player. Whoever says yes is brought there, and the host follows, see below |

**Service `worlds`, browser**

| Member | What it does |
| --- | --- |
| `atlas(tab)`, `page(worldId)`, `create(opts)` | open the atlas, the page of a world, the maker |
| `settings(worldId, tab)` | opens the settings, by default those of this world. `tab`: `world`, `sky`, `rules`, `people`, `invites`, `states`, `visitors` |
| `code()` | opens the place where an invitation code is typed |
| `host()` | the owner of this world as `{ id, name }` when they are here and I may ask to build, else null |
| `askToBuild()` | asks them: a card with yes and no on their screen. The promise is kept once they have it |
| `pick({ title, mine })` | lets the player choose a world: Promise of its card, or null |
| `thumb(idOrCard)`, `picture(card, attrs)` | the 16:9 picture of a world as an address, or as an element that loads when it can be seen |
| `mini` | living miniatures: `show`, `still`, `mesh`, see `client/core/view.js` |

**The house worlds in the atlas:** `shared/house.js` is the one table for all fourteen open worlds of the house: one word for what one does there, one plain line, tags, the words people search with, and a fixed place in the sky. Whoever adds an open system world adds its row there and a poster (a test asks for both); an unlisted one stays out, because every browser gets the table. The first shelf opens with the five halls under "Something to do", and a search puts the place whose word was typed first. Small words ("where is the ...") do not count. In a low window (a phone held sideways) the names of the sky stand beside their lights; `test/names.test.js` runs the real sky and asks for every name in six windows.

A picture is the cover the owner took, or the one taken by itself at the lighting (`client/core/photo.js`, from the arrival mark with the marquee burning; it never replaces a chosen one), else the poster of a house world (`client/core/posters.js`, painted by code right into the card), else a miniature drawn from the blocks. The miniatures are made in a thread of their own (`server/core/sketch-worker.js`) and kept until the world changes.

**Whoever invites comes along:** when a guest says yes and the host is somewhere else, the host gets the card of a party that moves on (`worlds.follow`, six seconds, Go now or Stay) and is taken to the side of the guest. Nobody is pulled out of a round, a race, a fight or a game (`core.busy`). Both sides hear every other ending. When the party takes one of them there already (`social.coming`, event `social:trip`), nobody is asked twice.

**A world nobody has entered yet:** `server/wish.js` remembers every new world until its owner stands in it. After F5 or a broken connection in the middle of the making, the next arrival says that it is ready (`client/away.js`), and the maker asks before it reports a mistake.

**The marquee in the first picture:** `findSpot` in `server/ignite.js` chooses its place and the way people look on arrival together. In a wild land (Long Country) the ground under it may be a metre uneven, and people may arrive looking another way than the land was made for. On an upright phone the picture is too narrow for it.

**The coin while others stand there:** `server/company.js`. Everybody in the world reads whose coin it is. The party of the owner goes to the city as soon as the owner is there, without the six seconds; whoever is in the middle of something, and everybody else, gets a card with Come along and Stay. For the party it stands above an open panel too. The name of the world goes up over the city when the owner arrives there, after 26 seconds at the latest (`TIME.wait` in `server/ignite.js`), and whoever comes in while it is on its way sees it as well. When the owner arrives later than that (a page loaded anew), it goes up once more, for them and for whoever rode along. The camera of the ceremony goes over whatever was built before the marquee (`liftOver` in `client/ignite/ceremony.js`).

**A page loaded anew, or a line that breaks, while the coin falls:** `client/ignite/owed.js` keeps in the browser what the owner has not seen yet. The show in front of the marquee begins again for ten minutes, the name goes up at the next arrival in Overglass, once, and the first picture is taken when it is still missing.

**While you were away:** `server/away.js` gathers visits, likes, lines and new builder's rights of one absence into one card, told once, on the first arrival (`client/away.js`): it counts as told when the card is on the screen, and that the same person was in the same world is news once a day. It takes the first turn in the line of signs, so badges come after it. Blocked people are left out, people who hide their place stay nameless unless they wrote a line.

**Events, server:** `worlds:ignite { world, userId }` when a coin lights a world for the first time, `worlds:publish { world, userId }` when it opens to everybody, `worlds:like { worldId, userId }` once per person and world, `worlds:signed { worldId, userId }`.
**Events, browser:** `worlds:card { card }` when a card has news, `worlds:gone { id }`.

**Props:** `worlds:wish` the cabinet, `worlds:slot` the marquee with its slot, and the furniture of the house worlds in `shared/props-stage.js`.

**Keys:** M atlas, V sky or list while the atlas is open and nothing is typed, any other letter there goes to the search of the list (M closes the atlas a third of a second later, because music and maze begin with it), L settings of this world, E at the cabinet and at the slot. Y and N answer a call when the social module is off.

**Works without** accounts, social, economy, shell and atmos. With them: friends to call and to see in the sky, builders whose name opens their card, more skies, a hint in the library.

Players carry `extra.worldsBuilder`, true for the builders (not the owner) of the world they stand in.

**Rules it keeps:** a world that is not public is told to nobody but its people, not even as a number: owner, builders, and whoever was called and stands in it right now. Builders find it under Mine and in their sky. A friend who hides their place is not named on cards, in the list or in the sky. A coin is taken once, and never twice for the same world. Likes and lines in a guest book need a visit first; the heart is on the page of a world and at its guest book. That an address is taken can be found out, because a second world of the same name gets another one: nothing here may promise more.

**Closing the door:** a world made private puts nobody out by itself, because a guest who was called may not "visit" either. (A builder whose role is taken away is brought to the city at once, unless a code lets them in.) The owner is asked, with names, and `home` in `server/keep.js` sends to the city whom they choose (`shut` in `here`: the door is closed to this person, `code`: they hold a code that lets them in again). Whose line is broken goes when it is back. Withdrawing a code asks the same about those who came with it and are inside. A code whose places are all taken stays on the list, because those who used it can come back with it until it is withdrawn.

**Arriving where something was built:** while the marquee is dark, `server/ignite.js` counts built blocks and things in columns of 8 metres. After the lighting the dialog offers to move the arrival point before them, when that is more than a glance away (`worlds.arrive`).

**The address of a world** comes from `addressFor` in `client/keep/address.js`: with open doors the one in the network, otherwise with the words that it works only on this computer.

**Muted:** `w.wait(user, more)` in `server/core/index.js` says why and until when, and maker, guest book and settings show it as they open.

**Steady light:** whatever blinks asks `c.steady()` (Flashing light off, or less movement), whatever moves asks `c.calm()`.

**Cost** (quality 2, 1600x900, integrated graphics): at most 0.07 ms per frame in the city, 0.3 ms in the Model Room with 15 people, two draw calls for a name in the sky. Each house world draws in under 120 calls.

**Handbook:** six pages in the group "Worlds", `shared/help.js`.

**Test:** `node tools/test.mjs worlds`, `node tools/check.mjs worlds`. `node modules/worlds/test/skies.mjs .tmp/x` photographs every land under every sky at a place without lamps and prints how bright the ground is; run it after a change to `shared/moods.js`.
