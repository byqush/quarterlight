// Every word Ida left lying about. Only here, on the server: a browser gets a text when somebody stands before the thing. Owner: W13.5.
//
// Each trace is about her first. Three look towards each trial, and only say where it is worth looking, never what to do there; two are about nothing but her.
// tag is the short line on the thing itself, which anybody who walks by can read.

export const TRACES = [
  {
    id: 'first', kind: 'tape', title: 'One new message', place: 'Overglass, the terrace', trial: null,
    text: 'Hello? ... This is Ida. If this machine plays, then it still works, and somebody has walked up to it. Good. I am not very good with people. Everything is labelled. '
      + 'Start with my shop, the low roof with the one lamp. ... Back in a minute.',
  },

  // ── about her, and nothing else ─────────────────────────────────────────
  {
    id: 'stranger', kind: 'tape', title: 'The last bus', place: 'The Night Bus', trial: null, tag: 'STILL LOOKING',
    text: 'I take the last bus sometimes. Not to get anywhere. When I was eleven a man I had never seen put a coin in for me, and walked on before I had said anything. '
      + 'So I look at the people who get on. I do not know what I would tell him. That I nearly won, probably.',
  },
  {
    id: 'pane', kind: 'tape', title: 'About the coin', place: 'Underglass', trial: null, tag: 'QUESTIONS ABOUT THE COIN',
    text: 'People stand up there and ask why only one pane of the coin is lit. They think the others are broken. Nothing is broken. '
      + 'The other three I could have earned by myself, so they can wait. That one was given to me.',
  },

  {
    id: 'line-zero', kind: 'tape', title: 'The last stop', place: 'The Tuppenny', trial: null,
    text: 'You rode it to the end. Nobody does. There is no score on that line, I took the counter out myself. '
      + 'I only wanted one machine in the hall that is not waiting for you to lose. ... Mind the step.',
  },

  // ── towards Nerve ───────────────────────────────────────────────────────
  {
    id: 'framed', kind: 'note', title: 'About the frame', place: 'The Chutes', trial: 'nerve', tag: 'ABOUT THE FRAME',
    text: 'The garage wanted my best time on the Mile for the wall. I brought them my slowest, in a good frame. '
      + 'It is the only run I remember anything of. They hung up the notice about the swan instead.',
  },
  {
    id: 'meter', kind: 'tape', title: 'Report on a meter', place: 'The Tuppenny', trial: 'nerve', tag: 'REPORT ON ONE METER',
    text: 'I opened one of their meters, to be fair to it. It is well made. It counts one thing, all day, and it is never wrong about it. '
      + 'I asked it whether anybody was having a good time. It did not know what I meant.',
  },
  {
    id: 'scrap', kind: 'label', title: 'A label on the scrap', place: 'The Breakers', trial: 'nerve', tag: 'SCRAP. SORTED.',
    text: 'METERS. ALL COUNT. NONE OF THEM LOOKS.',
  },

  // ── towards Memory ──────────────────────────────────────────────────────
  {
    id: 'seat', kind: 'note', title: 'On the back of a ticket', place: 'The Picture House', trial: 'memory', tag: 'MY TICKET. KEEP IT.',
    text: 'They say one is a different person at nine and at thirty. I looked into it. I still look for the same corner, and I still put my things down in the same order. '
      + 'Only the rooms are different.',
  },
  {
    id: 'moving', kind: 'tape', title: 'Moving house', place: 'First Light', trial: 'memory', tag: 'BEFORE YOU SWITCH IT ON',
    text: 'Each time I moved I thought, now I will be somebody else. Then I unpacked, and it was me again, down to the shelf. '
      + 'You could put me into any room, and I would know in the dark that it was mine.',
  },
  {
    id: 'coat', kind: 'note', title: 'Found by the exit', place: 'The Float', trial: 'memory', tag: 'I DO NOT DANCE',
    text: 'Came for the wiring. Stayed by the door with my bag, where I always stand. Somebody I had never met said: you must be Ida. '
      + 'I asked how. She said, look at you.',
  },

  // ── towards Craft ───────────────────────────────────────────────────────
  {
    id: 'climb', kind: 'note', title: 'Complaint about the stairs', place: 'The Proving Stairs', trial: 'craft', tag: 'TO WHOEVER BUILT THIS. (ME.)',
    text: 'I dropped a coin at the top and met it again at the bottom. It had not hurried and it had not jumped. '
      + 'A coin rolls. It does not climb. I would like that written over every staircase.',
  },
  {
    id: 'timber', kind: 'note', title: 'A slip in a library book', place: 'The Light Library', trial: 'craft', tag: 'RETURNED LATE. SORRY.',
    text: 'Four hundred pages on which wood is right for what. I have mended everything I own with the sides of crates. '
      + 'It holds. It never asked what tree it was. Any wood will do.',
  },
  {
    id: 'lit', kind: 'label', title: 'A label on your marquee', place: 'Your own world', trial: 'craft',
    text: 'LIT. KNEW YOU WOULD. IDA.',
  },
];

/**
 * The last tape. It is no trace: nobody finds it, it plays in the world that came out of the answer, for the one who gave it, and stays in the journal.
 * It does not say where she is, and it does not say goodbye.
 */
export const LAST = {
  id: 'last', kind: 'tape', title: 'In case somebody answers', place: 'The world that came out of it', trial: null,
  text: 'Hello? ... If this plays, then somebody has answered. I had a label ready in case nobody did, and now I do not know where to put it. '
    + 'The cabinet is mine, the rest is yours, and you do not have to ask me first. I have built nearly everything by myself, and it works. '
    + 'I would rather have built it with somebody. ... Both names are on the stone. I hope that is all right.',
};

const byId = new Map(TRACES.map(t => [t.id, t]));
/** What the rest of the Hunt may know of a trace. */
export const book = { all: () => TRACES, get: id => byId.get(id) ?? null };
