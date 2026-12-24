// Twelve skies. Owner: W02.1.
// Every sky sets the same thirteen values, so changing from one to the next leaves no rest of the old one behind.
// { id: 'atmos:<name>', title, line, env }: line says in a few words what it feels like, env is a part of DEFAULT_ENV in shared/constants.js.

export const SKIES = [
  {
    id: 'atmos:harvest', title: 'Harvest moon', line: 'Low gold on a dark field',
    env: { time: 20.6, zenith: '#0a0e24', horizon: '#a85a34', ground: '#1c1418', sun: '#ffcf9a', sunPower: 1.1, ambient: 0.55, fog: '#3b2422', fogDensity: 0.005, stars: 0.9, clouds: 0.2, weather: 'clear', wind: [0.4, 0.2] },
  },
  {
    id: 'atmos:velvet', title: 'Velvet', line: 'The lobby, a minute before the show',
    env: { time: 19.3, zenith: '#16062f', horizon: '#c9306f', ground: '#1d0c24', sun: '#ff8fb8', sunPower: 1, ambient: 0.62, fog: '#43163f', fogDensity: 0.0045, stars: 1.3, clouds: 0.42, weather: 'clear', wind: [0.3, 0.3] },
  },
  {
    id: 'atmos:candyfloss', title: 'Candyfloss', line: 'Pink on pale blue, and nowhere to be',
    env: { time: 17.6, zenith: '#5f9fd8', horizon: '#ffa6c6', ground: '#75606e', sun: '#ffd6d0', sunPower: 0.85, ambient: 0.8, fog: '#dba6c0', fogDensity: 0.0035, stars: 0, clouds: 0.55, weather: 'clear', wind: [0.7, 0.2] },
  },
  {
    id: 'atmos:lemon', title: 'Lemon morning', line: 'Washed and hung out to dry',
    env: { time: 7.1, zenith: '#3f9aa6', horizon: '#ffe88c', ground: '#5c6248', sun: '#fff0b0', sunPower: 0.95, ambient: 0.75, fog: '#cbd6a0', fogDensity: 0.0032, stars: 0, clouds: 0.3, weather: 'clear', wind: [0.6, 0.5] },
  },
  {
    id: 'atmos:thin-air', title: 'Thin air', line: 'High up, where the blue runs out',
    env: { time: 11.2, zenith: '#0b2a78', horizon: '#86bdea', ground: '#70767e', sun: '#ffffff', sunPower: 1.05, ambient: 0.6, fog: '#8fb4d8', fogDensity: 0.0014, stars: 0, clouds: 0.06, weather: 'clear', wind: [1.4, 0.6] },
  },
  {
    id: 'atmos:dust-road', title: 'Dust road', line: 'Keep your scarf up',
    env: { time: 16.4, zenith: '#8a6a4a', horizon: '#eab46c', ground: '#6a4c34', sun: '#ffd08a', sunPower: 1.1, ambient: 0.7, fog: '#c08c58', fogDensity: 0.0042, stars: 0, clouds: 0.25, weather: 'sand', wind: [1.5, 0.5] },
  },
  {
    id: 'atmos:eclipse', title: 'Eclipse', line: 'Noon, and the lamps come on',
    env: { time: 12.9, zenith: '#04060d', horizon: '#a9b8c4', ground: '#1a1e26', sun: '#eef2ff', sunPower: 0.3, ambient: 0.4, fog: '#3a434e', fogDensity: 0.0035, stars: 0.6, clouds: 0.04, weather: 'clear', wind: [0.2, 0.1] },
  },
  {
    id: 'atmos:verdigris', title: 'Verdigris', line: 'Green light from the far north',
    env: { time: 22.7, zenith: '#03101c', horizon: '#1f9a80', ground: '#0a1a1c', sun: '#9ff0d4', sunPower: 0.9, ambient: 0.55, fog: '#0d3338', fogDensity: 0.0042, stars: 1.6, clouds: 0.12, weather: 'clear', wind: [0.3, 0.1] },
  },
  {
    id: 'atmos:sea-fret', title: 'Sea fret', line: 'You hear the harbour before you see it',
    env: { time: 8.2, zenith: '#8fa5a8', horizon: '#d2d8cc', ground: '#5c6664', sun: '#f2ead2', sunPower: 0.8, ambient: 0.7, fog: '#a9b8b6', fogDensity: 0.0032, stars: 0, clouds: 0.6, weather: 'fog', wind: [0.3, 0.2] },
  },
  {
    id: 'atmos:monsoon', title: 'Monsoon', line: 'Warm rain, and everything grows',
    env: { time: 14.6, zenith: '#2f5a4c', horizon: '#a8c890', ground: '#2c4434', sun: '#f0f0c0', sunPower: 0.9, ambient: 0.68, fog: '#6d9478', fogDensity: 0.0044, stars: 0, clouds: 0.85, weather: 'rain', wind: [0.8, 0.5] },
  },
  {
    id: 'atmos:thunderhead', title: 'Thunderhead', line: 'Count the seconds after the flash',
    env: { time: 17.9, zenith: '#0e2440', horizon: '#5c86a0', ground: '#20283a', sun: '#ffd890', sunPower: 1.5, ambient: 0.7, fog: '#30405c', fogDensity: 0.0036, stars: 0, clouds: 0.95, weather: 'storm', wind: [1.3, 0.7] },
  },
  {
    id: 'atmos:night-snow', title: 'Snow after closing', line: 'The last lamps, and no footprints yet',
    env: { time: 21.8, zenith: '#221d4e', horizon: '#a08cc8', ground: '#2c3452', sun: '#c8d4ff', sunPower: 1.2, ambient: 0.75, fog: '#3c4470', fogDensity: 0.0042, stars: 0.2, clouds: 0.7, weather: 'snow', wind: [0.4, 0.2] },
  },
];
