// The numbers and names of the economy, the same on both sides. Prices are whole coins.

/** Things with this slot can be kept ready: Q uses the one that is. */
export const POCKET = 'pocket';

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'unique'];
export const RARITY = {
  common: { label: 'Common', price: 40 },
  uncommon: { label: 'Uncommon', price: 90 },
  rare: { label: 'Rare', price: 220 },
  epic: { label: 'Epic', price: 520 },
  legendary: { label: 'Legendary', price: 1200 },
  unique: { label: 'One of a kind', price: 5000 },
};
export const KINDS = {
  present: 'Presents',
  wearable: 'To wear', gear: 'Gear', tool: 'Toys', artifact: 'Artifacts', material: 'Parts', keepsake: 'Keepsakes',
  ticket: 'Tickets', blueprint: 'Blueprints', vehicle: 'Vehicles', pet: 'Companions',
};

/** The kind of a thing in the bag. Presents lie together, whatever else they are. */
export const kindOf = def => (def?.data?.gift ? 'present' : def?.kind);

/** What a stall asks for one piece. Squads may name a price in the definition; otherwise the rarity decides. */
export const priceOf = def => (Number.isInteger(def?.price) && def.price > 0 ? def.price : RARITY[def?.rarity]?.price ?? RARITY.common.price);
export const tradable = def => !!def && def.tradable !== false;

// ── what pays ─────────────────────────────────────────────────────────────
/** Paid by this module itself. Everything else is paid by the squad where it happens, through economy.reward(). */
export const PAY = { welcome: 60, daily: 50, visitor: 4, built: 30, ignite: 20, like: 3, friend: 10 };
/** Coins one person can earn per day from one source; the source is the part of the key before the first colon. Favours, finds and raids share 'folk'. */
export const DAY_CAP = { all: 300, each: 150, folk: 240, visit: 60, like: 45, friend: 50 };
/** Coins earned here before somebody can hand coins or things to others. Keeps throwaway names from feeding one purse. Never above `each`: one source must reach it in a day. */
export const EARN_FIRST = 100;
/** Keys of coins that do not count towards it: the welcome, and whatever another name can bring. Otherwise a ring of new names lifts itself over the line. */
export const EARN_NOT = /^(welcome|friend|like|visit|hunt:given|hunt:fourth):/;
/** The same for people to read. */
export const EARN_NOT_TEXT = `The ${PAY.welcome} you started with and coins for friends, visitors, hearts or given quarters do not count.`;
/** What to do about it, for everybody who reads that some are missing. */
export const EARN_HOW = `Your first block pays ${PAY.built}, a lit marquee ${PAY.ignite}, the first visit of another day ${PAY.daily}. Favours, races and games pay too.`;

// ── between players ───────────────────────────────────────────────────────
export const BOARD = 'board';                 // the place of offers on the swap board; the place of a counter is 'prop:<id>'
export const BOARD_FEE = 5;                   // per cent the board keeps, at least one coin. A counter in your own world keeps nothing
export const OFFERS = { board: 12, counter: 8 };
export const PRICE_MAX = 1000000;
export const boardFee = price => Math.max(1, Math.floor(price * BOARD_FEE / 100));
export const TRADE = { lots: 8, metres: 12 };

// ── the six stalls of the market in Overglass, in the order of the marks 'market-stall' ──────────────────────────
export const STALLS = ['parts', 'fireworks', 'hatstand', 'bench', 'lost', 'board'];

// ── messages. The schemas are checked on the server; the browser uses the names ──────────────────────────────────
const PRICE = `int:1..${PRICE_MAX}`;
const LOT = { stack: 'id', qty: 'int:1..999' };
export const ASK = {
  // skeleton (server/use.js)
  'economy.use': { stack: 'id', aim: 'vec3?', target: 'id?', pick: 'string:0..64?' },   // pick: a choice made before, such as a world
  'economy.equip': { stack: 'id' },
  'economy.unequip': { slot: 'string:1..24' },
  // W11.1 bag and show case
  'economy.ledger': {},
  'economy.show': { prop: 'id', stack: 'id?' },                               // puts a thing of yours into your case; without a stack it is taken out
  // W11.2 stalls and counters
  'economy.shop': { shop: 'string:1..80' },                                   // look again at the shop you stand at
  'economy.buy': { shop: 'string:1..80', offer: 'string:1..80', qty: 'int:1..99', price: PRICE },   // price: what you saw for all of it
  'economy.stock': { prop: 'id', ...LOT, price: PRICE },
  // W11.3 workbench and loose parts
  'economy.make': { recipe: 'string:1..64', times: 'int:1..20?' },
  'economy.undo': { ...LOT },                                                 // take something apart
  'economy.pick': { spot: 'int:0..63' },
  // W11.4 swap board and trading
  'economy.offers': { search: 'string:0..40?', kind: 'string:1..20?', sort: { opt: ['new', 'cheap', 'dear'] }, mine: 'bool?', from: 'int:0..100000?' },
  'economy.offer': { ...LOT, price: PRICE },
  'economy.withdraw': { offer: 'id' },                                        // also for counters
  'economy.take': { offer: 'id', price: PRICE },                              // buy an offer of another player, on the board or at a counter
  'economy.worth': { item: 'id' },
  'economy.trade': { user: 'id' },
  'economy.trade-answer': { trade: 'id', yes: 'bool' },
  'economy.trade-put': { trade: 'id', lots: { list: LOT, max: TRADE.lots }, coins: 'int:0..1000000000' },
  'economy.trade-ready': { trade: 'id', version: 'int:0..1000000', ready: 'bool' },
  'economy.trade-leave': { trade: 'id' },
  // one present a day (server/presents.js)
  'economy.give': { user: 'id' },
  'economy.give-back': {},                                                    // take the hand down again
  'economy.give-answer': { gift: 'id', yes: 'bool' },
  'economy.put-away': { stack: 'id' },                                        // something out of a present comes back from the world it stands in
  'economy.give-seen': { gift: 'id' },                                       // the page has told its person how it went
  // W11.5 artifacts
  'economy.history': { item: 'id', no: 'int:1..9999' },
  'economy.follow': { use: 'id' },                                            // go to the bell that is ringing
};

/** From the server. payload in docs/squads/L11.md */
export const TELL = {
  paid: 'economy.paid', used: 'economy.used', going: 'economy.going', ended: 'economy.ended',
  shop: 'economy.open-shop', offers: 'economy.offers-changed', sold: 'economy.sold',
  dawn: 'economy.dawn',
  spots: 'economy.spots', picked: 'economy.picked',
  asked: 'economy.trade-asked', trade: 'economy.trade-state', over: 'economy.trade-over',
  held: 'economy.present-held', down: 'economy.present-down', given: 'economy.present-given', nudge: 'economy.present-nudge',
};
