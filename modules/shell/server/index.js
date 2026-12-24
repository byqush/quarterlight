// Three parts: company (who belongs to you), first (the first ten minutes) and tonight (the punch card that comes after them). A part that breaks is reported and left out.
const PARTS = { company: () => import('./company.js'), first: () => import('./first.js'), tonight: () => import('./tonight.js') };

export default {
  async setup(k) {
    for (const [name, load] of Object.entries(PARTS)) {
      try { (await load()).create(k); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
  },
};
