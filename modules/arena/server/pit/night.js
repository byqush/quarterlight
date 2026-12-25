// The best of tonight in the Pit, for the board over the stairs. A night ends at six in the morning, so an evening that goes past midnight stays one.
//   night.best() -> { names, wave } or null      night.stood(names, wave): these people have cleared this wave together
const SIX_HOURS = 21600000;

export function createNight(k) {
  let kept = k.store.get('global', 'pitNight', null);
  const today = () => { const d = new Date(k.now() - SIX_HOURS); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  return {
    best: () => (kept?.day === today() ? { names: kept.names, wave: kept.wave } : null),
    /** Whoever was first keeps the board until somebody gets farther. */
    stood(names, wave) {
      const day = today();
      if (!names.length || (kept?.day === day && kept.wave >= wave)) return;
      kept = { day, names, wave };
      k.store.set('global', 'pitNight', kept);
    },
  };
}
