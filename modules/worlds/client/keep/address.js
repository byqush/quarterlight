// The address of a world, for somebody who shall come. On the computer Quarterlight runs on the page itself is open at 127.0.0.1, which
// leads a friend to their own computer. So with open doors this gives the address in the network, and with closed ones it says what is missing.
const HERE = /^(127\.0\.0\.1|localhost|\[::1\])$/;
const FRESH = 5000;                                   // ms: doors do not open every second

/** door: what modules/ops knows about the way in, { open, port, addresses, may }, or null. page: location. -> { url, note }, note: '' or why it works only here. */
export function addressFor(slug, door, page) {
  const way = `?world=${encodeURIComponent(slug)}`, own = `${page.origin}/${way}`, ip = door?.addresses?.[0];
  if (!HERE.test(page.hostname)) return { url: own, note: '' };                                  // this page came over the network itself
  if (door?.open && ip) return { url: `http://${ip}${door.port === 80 ? '' : `:${door.port}`}/${way}`, note: '' };
  const only = 'Works only on this computer.';
  if (!door) return { url: own, note: only };
  if (door.open) return { url: own, note: `${only} It is not in a home network right now.` };
  return { url: own, note: door.may ? `${only} Bring friends, in the menu, opens the doors.` : `${only} Whoever runs this place can open the doors.` };
}

/** Asks for the doors, at most every few seconds. Never rejects: without an answer only this computer is certain. */
export function createDoor(app) {
  let known = null, at = -Infinity;
  return () => {
    if (!app.tryUse('ops')) return Promise.resolve(null);
    if (performance.now() - at > FRESH) {
      at = performance.now();
      known = app.net.request('ops.door').catch(err => { at = -Infinity; app.log.debug('The doors did not answer:', err.message); return null; });
    }
    return known;
  };
}
