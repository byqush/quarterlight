// Skies to choose from, for the wizard and the world settings. Every mood sets every value it cares about, so changing from one to
// the next never leaves a rest of the old one behind. When the atmosphere squad provides more (app.tryUse('atmos').skies()), offer both.

export const MOODS = [
  {
    id: 'last-light', title: 'Last light', line: 'The last quarter of dusk, as over the city',
    env: { time: 18.6, zenith: '#0b1030', horizon: '#ff8a5c', ground: '#1b1530', sun: '#ffb27a', sunPower: 1, ambient: 0.6, fog: '#3a2746', fogDensity: 0.0045, stars: 0.7, clouds: 0.35, weather: 'clear', wind: [0.6, 0.2] },
  },
  {
    id: 'gold', title: 'Golden hour', line: 'Long shadows, warm stone',
    env: { time: 17.5, zenith: '#33508f', horizon: '#ffc68a', ground: '#4b4a3c', sun: '#ffdca6', sunPower: 1.15, ambient: 0.75, fog: '#c9a68e', fogDensity: 0.0032, stars: 0.05, clouds: 0.4, weather: 'clear', wind: [0.8, 0.3] },
  },
  {
    id: 'noon', title: 'Clear noon', line: 'Blue, bright, nothing to hide',
    env: { time: 12.6, zenith: '#3478cc', horizon: '#c4dcec', ground: '#66645e', sun: '#fff6e6', sunPower: 1, ambient: 0.7, fog: '#a4c2d8', fogDensity: 0.0026, stars: 0, clouds: 0.22, weather: 'clear', wind: [0.5, 0.4] },
  },
  {
    id: 'morning', title: 'Early morning', line: 'Rose and cold, nobody up yet',
    env: { time: 6.6, zenith: '#2c4a86', horizon: '#ffc0ac', ground: '#3c3a4c', sun: '#ffd0b4', sunPower: 0.95, ambient: 0.75, fog: '#a79bb4', fogDensity: 0.0055, stars: 0.1, clouds: 0.3, weather: 'clear', wind: [0.3, 0.2] },
  },
  {
    id: 'blue-hour', title: 'Blue hour', line: 'The lamps take over',
    env: { time: 19.9, zenith: '#0a1440', horizon: '#5a5aa0', ground: '#15172e', sun: '#b9b4ff', sunPower: 0.9, ambient: 0.65, fog: '#262a52', fogDensity: 0.0045, stars: 0.9, clouds: 0.25, weather: 'clear', wind: [0.3, 0.1] },
  },
  {
    id: 'midnight', title: 'Midnight', line: 'Stars, and whatever you light yourself',
    env: { time: 0.5, zenith: '#02030a', horizon: '#0f1330', ground: '#05060f', sun: '#8fa2e8', sunPower: 0.5, ambient: 0.35, fog: '#070a1a', fogDensity: 0.005, stars: 1.7, clouds: 0, weather: 'clear', wind: [0.1, 0] },
  },
  {
    id: 'rain', title: 'Rain on neon', line: 'Wet streets shine twice',
    env: { time: 20.4, zenith: '#0a0f28', horizon: '#46305e', ground: '#141428', sun: '#a8b4ff', sunPower: 0.8, ambient: 0.62, fog: '#241f3e', fogDensity: 0.005, stars: 0.2, clouds: 0.9, weather: 'rain', wind: [0.6, 0.3] },
  },
  {
    id: 'snowfall', title: 'Snowfall', line: 'Everything a little quieter',
    env: { time: 16.8, zenith: '#5c6c96', horizon: '#d9c4cc', ground: '#5a6076', sun: '#ffe2d0', sunPower: 0.8, ambient: 0.85, fog: '#a3a8bf', fogDensity: 0.0045, stars: 0, clouds: 0.8, weather: 'snow', wind: [0.3, 0.2] },
  },
  {
    id: 'embers', title: 'Embers', line: 'Something large burned here',
    env: { time: 18.9, zenith: '#1c0c18', horizon: '#ff5a2c', ground: '#2a1214', sun: '#ff8a50', sunPower: 1.1, ambient: 0.55, fog: '#4a1c1c', fogDensity: 0.006, stars: 0.3, clouds: 0.55, weather: 'embers', wind: [1.2, 0.4] },
  },
];

export const moodOf = id => MOODS.find(m => m.id === id) ?? null;
