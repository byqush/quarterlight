// Captions, colours that everybody can tell apart, writing without a keyboard. Owner: W18.4.
import { createCaptions } from './captions.js';
import { createColours } from './colours.js';
import { createKeyboard } from './keyboard.js';

export function create(shell) {
  const captions = createCaptions(shell), colours = createColours(shell), keyboard = createKeyboard(shell);
  return {
    api: { caption: captions.caption },
    start() {
      colours.start();
      keyboard.start();
      captions.start();
    },
  };
}
