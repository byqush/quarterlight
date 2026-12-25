// What a run pays in tickets. The numbers stand in shared/defs/prizes.js, next to the prizes they have to match. Owner: W16.4.
// Things are never capped by economy.reward, only coins are: the daily limit for tickets is kept here, read from the runs that were written down.
import { TICKET } from '../../shared/ids.js';
import { HZ } from '../../shared/sim.js';
import { GOALS } from '../../shared/defs/goals.js';
import { PAY } from '../../shared/defs/prizes.js';

/** Tickets for a run before the limit of the day. best: the own best was improved, record: a new top line. */
export function worthOf(run, game, { best = false, record = false } = {}) {
  if (run.mode === 'versus') return run.frames < PAY.versusAfter * HZ ? 0 : run.won === true ? PAY.won : PAY.played;
  if (!(run.score > 0)) return 0;
  const early = GOALS[game.id]?.steps[0][0] ?? 0;
  if (run.score < early) return Math.ceil(PAY.run * run.score / early);
  return PAY.run + Math.min(PAY.skillMost, Math.floor(PAY.skill * run.score / game.ida)) + (best ? PAY.best : 0) + (record ? PAY.record : 0);
}

export function createTickets(k, runs) {
  return {
    /** Pays and answers { tickets, why }: why is a sentence when the limit of the day has taken something away. */
    pay(run, game, more) {
      const worth = worthOf(run, game, more);
      if (!worth) return { tickets: 0, why: '' };
      const had = runs.ticketsToday(run.userId), tickets = Math.max(0, Math.min(worth, PAY.day - had)), key = `arcade:${run.run}:${run.userId}`;
      const why = tickets === worth ? '' : tickets ? `That makes ${PAY.day} tickets today, all there are for one day.` : `You have had all ${PAY.day} tickets of today. There are more after midnight.`;
      if (!tickets) return { tickets, why };
      const economy = k.tryUse('economy');
      try {
        if (economy?.reward) {
          if (economy.reward(run.userId, { items: [{ item: TICKET, qty: tickets }] }, game.title, key).repeated) return { tickets: 0, why: '' };
        } else if (!k.inventory.add(run.userId, TICKET, tickets, { key })) return { tickets: 0, why: '' };
      } catch (err) { k.log.error('tickets could not be paid', err); return { tickets: 0, why: '' }; }
      runs.paid(run.run, run.userId, tickets);
      return { tickets, why };
    },
    has: userId => k.inventory.count(userId, TICKET),
  };
}
