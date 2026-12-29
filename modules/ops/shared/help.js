// Pages of the handbook about running a server, and about the tape every world has. Format: docs/squads/L18.md.
// The numbers come from where they are kept, so the handbook cannot be wrong about them.
import { KEEP, SECONDS_BEFORE, TAPE } from './ids.js';

const GROUP = 'Your own server';

export const HELP = [
  {
    id: 'ops:rewind', title: 'Running a world back', group: 'Worlds', words: ['undo', 'restore', 'history', 'griefing'],
    body: `Every world has a tape. It records by itself: after every ${TAPE.everyMs / 60000} minutes of building, when the last person leaves, and before somebody new begins to build. You never have to think of it.\n\n`
      + 'Stand in a world of your own, open the menu and choose Rewind this world.\n\n'
      + '- Slide back. You see the world from above as it was, who built in between, and how much. The map stays near what was built; The whole land shows the rest.\n- The button Only what is different makes everything dark that looks the same as now.\n'
      + '- Press Run it back to here, and everybody inside watches the blocks return.\n\n'
      + 'Somebody spoilt your world? The red marks on the tape are moments right before somebody new began to build, and each says who. Go back to theirs: everything the others had made up to then stands there.\n\n'
      + 'How it was a moment before goes on the tape first. Changed your mind? Run it forward again.\n\n'
      + `The tape keeps ${TAPE.most} moments: many of today, fewer of last week, and always the very first one. Coins, letters and clothes are not on it, only blocks and things.\n\n`
      + 'Is one moment precious to you? Save a state under a name of its own in the settings of the world, [[panel.worlds-keep]].',
  },
  {
    id: 'ops:host', title: 'Starting and stopping', group: GROUP, words: ['update', 'upgrade', 'password', 'save', 'shut down', 'quit', 'restart', 'crash', 'server', 'admin', 'host'],
    body: 'Quarterlight runs on one computer, in the window that opens with START.bat. Leave that window open while you play. Close it to stop: everything is saved first. '
      + 'Is somebody still playing? Close for tonight, in the Control room, warns them before it does the same.\n\n'
      + '- Double-click START.bat again, and only the browser opens. Nothing starts twice.\n- If the server crashes, the window starts it again within seconds, and everybody stands where they stood.\n'
      + '- If it crashes three times in five minutes, the window stops trying, says why, and offers the newest good copy.\n'
      + '- If nothing can be saved, because the disk is full or another program holds the file with the worlds, you read here or in the window what to do. Leave the server running until it saves again: what was built since is only in its memory.\n\n'
      + 'Whoever makes the first account on that computer runs the place, and finds the Control room in the menu. An account made from another device plays like everybody else.\n\n'
      + 'Something does not start? Open a terminal in the folder of Quarterlight and type: node tools/doctor.mjs. The doctor looks at everything, changes nothing, and names one thing to do.\n\n'
      + 'You have forgotten your password, and the recovery code is gone too? Close Quarterlight and type there: node tools/password.mjs. It gives a name a new password.\n\n'
      + 'A new version of Quarterlight goes into a new folder, and your folder data moves there. The five steps are in the file docs/GUIDE.md, under A new version.',
  },
  {
    id: 'ops:friends', title: 'Friends on your network', group: GROUP, words: ['wifi', 'wlan', 'multiplayer', 'invite', 'phone', 'firewall', 'ip address', 'qr'],
    body: 'The doors are closed at first: only the computer Quarterlight runs on can play. Whoever looks after this place can open them, in two ways.\n\n'
      + '- In the game: open the menu and choose Bring friends. If nobody looks after the place yet, it asks you to give your name a password first.\n- Before you play: double-click START-LAN.bat instead of START.bat. It waits until somebody has made an account on this computer.\n\n'
      + 'Then point the camera of a telephone at the code, or type the address into any browser in the same network. A name is enough to play.\n\n'
      + 'Do this at home, not on public Wi-Fi: whoever is in the network can come in.\n\n'
      + 'A friend cannot get in? Both devices have to be in the same network, and Windows has to allow Node.js for private networks. It asks once, on the computer Quarterlight runs on.\n\n'
      + 'The choice counts until you close the window. The next START.bat begins with closed doors.',
  },
  {
    id: 'ops:room', title: 'The control room', group: GROUP, words: ['admin', 'announce', 'broadcast', 'kick', 'ban', 'restart', 'close', 'log', 'language model', 'ai'],
    body: 'Admins find it in the menu. The sentence at the top says how the place is doing, and what to look at if it is not well.\n\n'
      + '- Now: who is where, and how the machine felt in the last five minutes. Here you say something to everybody at once, restart the server, or close for tonight.\n- Front desk: reports, and people who had to be sent away.\n'
      + '- Copies: everything, as it was an hour or a week ago.\n- Townsfolk: whether a language model on this computer may make small talk for the people of the city. Off until you switch it on.\n- Network: the doors.\n- Trouble: what broke, and the last lines the server wrote down.\n\n'
      + `Before the server stops everybody reads why, and sees the seconds run down: ${SECONDS_BEFORE} at least. Until the last one you can take it back.`,
  },
  {
    id: 'ops:copies', title: 'Copies of everything', group: GROUP, words: ['backup', 'restore', 'save', 'export', 'database'],
    body: 'Worlds, people, coins and letters are one file, and Quarterlight copies it by itself while you play: once an hour, if something has changed. Nobody has to stop for it.\n\n'
      + `Kept are the ${KEEP.hourly} newest, the first one of each of the last ${KEEP.daily} days, and the ${KEEP.hand} newest you made by hand.\n\n`
      + 'In the control room, under Copies, you can make one before something big, or take the whole place back to an earlier one. How it was before is then kept as a copy as well.\n\n'
      + 'Going back changes everything for everybody, bans and the log of the Front desk too. Only passwords stay as they are now, and whoever was signed out stays out. Lay a copy in its place by hand, and the passwords of that time count again. For one single world the tape is better: see Running a world back.\n\n'
      + 'A copy beside the original does not help when the computer breaks. Put one on another disk now and then. The tab says where they lie. Give them to nobody: the locked passwords are inside.',
  },
  {
    id: 'ops:credits', title: 'What others have made', group: 'More', words: ['credits', 'licence', 'license', 'copyright', 'about', 'fonts', 'icons'],
    body: 'The city, the bodies, the signs, every sound and every tune are made by the code of Quarterlight while it runs. It stands on a few things others have made and given away.\n\n'
      + '- three.js draws in the browser, ws is the line to the server (MIT).\n- The small icons come from Lucide (ISC), some of them from Feather (MIT).\n- The letters are Bungee, Barlow and VT323 (SIL Open Font License).\n\n'
      + 'Who made them, and which small pieces of the code follow somebody else, is in the file docs/CREDITS.md in the folder of Quarterlight.',
  },
];
