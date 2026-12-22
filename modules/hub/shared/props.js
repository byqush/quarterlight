// The moving parts of the machine below the Glass. They turn by the server clock, so everybody sees the same tooth in the same place.

export const PROPS = [
  {
    id: 'hub:gear', title: 'Great gear', category: 'Machine', tags: ['gear', 'machine', 'wheel'],
    size: [8, 0.8, 8], colliders: 'none',
    data: { teeth: 24, speed: 0.12, color: '#b98a45', upright: false, offset: 0 },
    schema: { teeth: 'int:8..40', speed: 'num:-2..2', color: 'color', upright: 'bool', offset: 'num:-7..7' },
    fields: [
      { key: 'teeth', label: 'Teeth', type: 'number', min: 8, max: 40 },
      { key: 'speed', label: 'Turns, negative for left', type: 'number', min: -2, max: 2 },
      { key: 'color', label: 'Metal', type: 'color' },
      { key: 'upright', label: 'Standing', type: 'toggle' },
    ],
  },
  {
    id: 'hub:piston', title: 'Piston', category: 'Machine', tags: ['machine', 'pump'],
    size: [1.8, 7, 1.8], colliders: [{ c: [0, 1.6, 0], h: [0.85, 1.6, 0.85] }],
    data: { beat: 2.4, offset: 0, color: '#8a5a3a' }, schema: { beat: 'num:0.5..10', offset: 'num:0..1', color: 'color' },
    fields: [{ key: 'beat', label: 'Seconds per stroke', type: 'number', min: 0.5, max: 10 }, { key: 'color', label: 'Metal', type: 'color' }],
  },
];
