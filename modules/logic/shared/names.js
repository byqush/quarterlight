// Several people in one line: "Ann", "Ann and Bob", "Ann, Bob and Cid", "Ann, Bob and 3 more".
export function names(list, most = 3) {
  const all = list.filter(Boolean);
  if (all.length < 2) return all[0] ?? '';
  const shown = all.length > most ? [...all.slice(0, most - 1), `${all.length - most + 1} more`] : all;
  return `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}
