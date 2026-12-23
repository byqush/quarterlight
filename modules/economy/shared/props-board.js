// W11.4: the swap board. Anybody may put one into a world of their own; all of them show the same offers.
//   data.hang: its name hangs in front, under the awning of the market stall, instead of on top. Set by the server only, the schema does not name it.

export const SWAP_BOARD = 'economy:board';
/** Offers in one page of the list, and slips of paper that fit on the board. */
export const PAGE = 24;
export const SLIPS = 12;

export const PROPS = [
  {
    id: SWAP_BOARD, title: 'Swap board', category: 'Furniture', tags: ['market', 'shop', 'sell', 'buy', 'trade', 'offers', 'cork', 'notice'],
    size: [4.5, 3.1, 0.9], colliders: [{ c: [0, 1.25, 0], h: [2.2, 1.25, 0.14] }],
    light: { rgb: [13, 10, 6], at: [0, 2.2, 0.8] },
    use: 'Look at the swap board', range: 2.2,
    data: { hang: false }, schema: {},
  },
];
