// The letters of Sterling Grist, Chief Continuity Officer of Amalgamated Amusements. Nobody ever meets him: he writes, and what he wrote lies in the tray
// beside the bell of his office (raid/tray.js). Which letter it is depends on what has just happened and on who takes it out. Owner: L19.
//
// For whoever writes another one: he is courteous and tidy, never raises his voice, never threatens, and believes every word. The reader should nearly
// agree with him, and then not. He respects Ida Arkwright and does not understand her. At most WORDS words, the greeting counted, in plain English.
// He never says how the five things in her corner stood: that is a question of the Hunt. {world} is the name of the reader's own world.

export const WORDS = 60;

export const LETTERS = {
  // For whoever has never rung the bell.
  bell: {
    to: 'Dear visitor,',
    text: 'Every arcade we own had closed before we came. Each time we asked why, and each time it was the light. Nobody had paid for it. So now a man comes round with a meter, and not one of them has closed again.\n\nThe bell calls him. Please take your time.',
  },

  // When nothing has happened.
  coins: {
    to: 'Dear visitor,',
    text: 'What do we do with the coins? We count them, twice. The number is always the same. It is a comfort.\n\nAnd why did we tidy only one corner of Miss Ida Arkwright\'s shop? Everything else has a label. Five things had none, so we put them in order. I still wonder whether they were in order before.',
  },
  minute: {
    to: 'Dear visitor,',
    text: 'I once went to see Miss Ida Arkwright. Her work is excellent, and I wished to tell her that it should have a price. The label on the wall said: back in a minute.\n\nI waited one minute. People here say that I should have waited longer. But a minute is a minute. Somebody has to keep it.',
  },

  // After a visit of the Collectors: every meter was taken off again, or some doors are still covered.
  held: {
    to: 'Dear citizens,',
    text: 'My men have lost their bags. There is a form for that. We have counted the meters that you took down, and all of them are here. Only some brass bolts are missing.\n\nPlease keep them. It is a good sign when people begin to collect something. That is how we started.',
  },
  hoods: {
    to: 'Dear citizens,',
    text: 'We have covered what was too bright. Please try a covered door: it still opens. We only took the light.\n\nI walked past one this evening. For once no sign called me and no bulb blinked. I could hear my own steps. Please do the same, slowly, before you take the cover off.',
  },

  // The great evening (server/great/): a few doors before it, and after it. He was there.
  larger: {
    to: 'Dear citizens,',
    text: 'Many small meters have come back to us, and most of them without their bolts. I do not blame anybody. But there are many doors here, and there is only one coin.\n\nIt would be tidier to hang one meter, once, where everybody can see it. It has been ordered. It is rather large.',
  },
  lights: {
    to: 'Dear citizens,',
    text: 'I came to read the large meter myself. There is a line for the number of lights. I began on the left. After a while I noticed that I had stopped.\n\nNobody interrupted me. We counted the minute twice, and it was one minute. The other line is still empty. I have signed the form as it is.',
  },

  // To the owner of a door: a meter hangs on it, or it was taken off again.
  hooded: {
    to: 'To the owner of {world},',
    text: 'There is a meter on your door. Nothing behind it has been touched. I went in and looked around.\n\nYou have built something good, and people walk through it as if it had cost nothing. A small charge would teach them to look. I mean this as praise.',
  },
  freed: {
    to: 'To the owner of {world},',
    text: 'We hung a meter on your door, and it has been taken off again. You must be pleased.\n\nI only ask one thing. Who pays for the light on an evening when nobody comes? We would have paid for it. That is what the coin is for.',
  },
};

/**
 * What lies in the tray for one reader, the letter for this moment on top; whoever puts it back finds the next one under it.
 * own: 'hooded' or 'freed' when it is about a door of their own. held: the last visit was beaten, not long ago. hoods: covers hang in the city, and nobody is out any more.
 * great: 'soon' when only a few doors are missing until the great evening, 'now' when it was not long ago, 'once' when there has been one at all.
 */
export const pile = ({ own, held, hoods, rung, great }) => [
  great === 'now' && 'lights', own, great === 'soon' && 'larger', held ? 'held' : hoods && 'hoods', !rung && 'bell', 'coins', 'minute', great === 'once' && 'lights',
].filter(Boolean);
