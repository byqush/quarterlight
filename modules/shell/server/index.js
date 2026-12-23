// Two parts: company (who belongs to you) and first (the first ten minutes). A part that breaks is reported and left out.
const PARTS = { company: () => import('./company.js'), first: () => import('./first.js') };

export default {
  async setup(k) {
    for (const [name, load] of Object.entries(PARTS)) {
      try { (await load()).create(k); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
  },
};
