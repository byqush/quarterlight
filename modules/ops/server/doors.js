// The way in: who can reach this server, and changing that. Owner: W20.1.
import dgram from 'node:dgram';
import { SECONDS_BEFORE } from '../shared/ids.js';
import { deskOf, lanAddresses, readJson, writeJson } from './files.js';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);
const OWNER_SECONDS = 30;                // the first owner is choosing a face right now: more time than usual
const ADDRESSES_MS = 10000;              // a laptop changes its network now and then, but not every second

/** The address this computer uses to reach others, or ''. Choosing a route for UDP sends nothing: 192.0.2.1 is an address nobody has. */
function mainAddress() {
  return new Promise(done => {
    const socket = dgram.createSocket('udp4');
    const end = address => { try { socket.close(); } catch { /* closed already */ } done(address); };
    socket.once('error', () => end(''));
    try { socket.connect(9, '192.0.2.1', () => { try { end(socket.address().address); } catch { end(''); } }); } catch { end(''); }
  });
}

/** Addresses friends can type in, the most likely one first. The launcher uses this too. */
export async function addressesHere(all = lanAddresses(), main = mainAddress()) {
  const first = await main;
  return all.includes(first) ? [first, ...all.filter(a => a !== first)] : all;
}

/** create(o) -> { start?, stop? }. o: see index.js. */
export function create(o) {
  const { k } = o, isOpen = () => !LOOPBACK.has(k.config.host);
  let known = null, knownAt = 0;

  async function addresses() {
    if (!known || k.now() - knownAt > ADDRESSES_MS) { known = await addressesHere(); knownAt = k.now(); }
    return known;
  }

  /** Behind closed doors everybody sits at this computer, and there the first name with a password runs the place (server/kernel/users.js). */
  const couldRunIt = user => user.role === 'guest' && !isOpen() && !k.db.get("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");

  /** DOOR, and for those who may change it what became of the last wish. A guest behind closed doors learns no addresses. */
  o.on('door', { role: 'guest' }, async ctx => {
    const may = ctx.user.role === 'admin', open = isOpen(), last = may ? readJson(deskOf(k.config.dataDir).outcome) : null;
    return {
      open, port: k.config.port, addresses: open || may ? await addresses() : [], launcher: !!o.closing.launcher(), may,
      ...(couldRunIt(ctx.user) && { first: true }),
      ...(last ? { last: { id: last.id, do: last.do, ok: last.ok === true, text: String(last.text ?? ''), at: last.at } } : {}),
    };
  });

  // Only an admin gets here, so a server without one can never be opened from the inside. The launcher looks once more before it opens.
  o.on('network', { role: 'admin', rate: [6, 60] }, (ctx, { open }) => {
    if (open === isOpen()) k.fail(open ? 'The doors are open already.' : 'The doors are closed already.');
    const why = `${ctx.user.name} ${open ? 'opens the doors for friends on this network.' : 'closes the doors.'}`;      // what that means for a device its own page says (client/closing.js)
    return { at: o.closing.ask({ do: 'network', open }, { by: ctx.user, why, seconds: SECONDS_BEFORE }) };
  });

  // START-LAN.bat on a server without an owner: the doors wait for the first account. Whoever that is reads it, sees the seconds, and may say no.
  function owned({ user }) {
    if (user.role !== 'admin' || isOpen() || o.closing.at !== null || !o.closing.launcher()?.want) return;
    const no = () => writeJson(deskOf(k.config.dataDir).wish, { id: k.uid('wish'), do: 'network', open: false, by: user.name, at: Date.now() });
    try {
      o.closing.ask({ do: 'network', open: true }, { by: user, why: `${user.name} runs this place now, and the doors open for friends on this network.`, seconds: OWNER_SECONDS, kept: no });
    } catch (err) { k.log.warn('the doors could not be announced:', err.message); }
  }
  k.bus.on('user:signup', owned);
  k.bus.on('user:claim', owned);

  return {};
}
