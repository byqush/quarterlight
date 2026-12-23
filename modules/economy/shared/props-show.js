// W11.1: the show case. What stands in it is written into data.show by the server only: the schema does not name it, so no browser can.
//   data.show = { item, meta, by, name }   name: of the owner, whose bag the thing never leaves

export const CASE = 'economy:case';
/** From here somebody may put a thing in, metres to the middle of the case. */
export const CASE_REACH = 7;

export const PROPS = [
  {
    id: CASE, title: 'Show case', category: 'Furniture', tags: ['glass', 'display', 'trophy', 'museum', 'lamp', 'artifact', 'shop'],
    size: [0.86, 1.86, 0.86],
    light: { rgb: [10, 8, 5], at: [0, 1.5, 0.1] },
    use: 'Look at the case', range: 2.6,
    data: { color: '#17786d' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Cabinet', type: 'color' }],
  },
];
