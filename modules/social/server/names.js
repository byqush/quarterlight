// Names and tags of Rows as people see them: what cannot be seen is taken out, letters that look alike count as the same one, and the words
// that belong to those who look after the place are not for sale. Used by rows.js, tested in test/rows.test.js.

// Every pair is a letter and the Latin one it is taken for. Capitals have their own, because a Greek capital looks like another letter than the small one.
const TWINS = new Map(('аa еe оo рp сc уy хx іi ѕs јj ԁd һh ԛq ԝw мm кk тt вb нh АA ВB ЕE КK МM НH ОO РP СC ТT УY ХX ІI ЅS ЈJ ҺH ԚQ ԜW ӏl ӀI '
  + 'αa οo ρp νv υu ιi κk τt χx εe γy ωw ηn μm ΑA ΒB ΕE ΖZ ΗH ΙI ΚK ΜM ΝN ΟO ΡP ΤT ΥY ΧX '
  + 'ıi ɑa ɡg øo ØO đd ĐD łl ŁL ᴀa ʙb ᴄc ᴅd ᴇe ꜰf ɢg ʜh ɪi ᴊj ᴋk ʟl ᴍm ɴn ᴏo ᴘp ʀr ꜱs ᴛt ᴜu ᴠv ᴡw ʏy '
  + 'ԀD ÐD ðd ƉD ɖd ƊD ɗd ƟO ɵo ⱭA ꞬG ƦR ƧS ƨs').split(' ').map(pair => [...pair]));
// Alphabets whose letters pass for Latin capitals: Lisu, Cherokee, Coptic.
for (const [from, to] of [['ꓮꓐꓚꓓꓰꓝꓖꓧꓲꓙꓗꓡꓟꓠꓳꓑꓣꓢꓔꓴꓦꓪꓫꓬꓜ', 'ABCDEFGHIJKLMNOPRSTUVWXYZ'],
  ['ᎠᎡᎢᎪᎫᎬᎳᎷᎻᏀᏃᏔᏚᏙᏞᏟᏢᏦᏴ', 'DRTAJEWMHGZWSVLCPKB'], ['ⲀⲂⲈⲌⲎⲒⲔⲘⲚⲞⲢⲤⲦⲨⲬ', 'ABEZHIKMNOPCTYX']]) {
  const like = [...to];
  [...from].forEach((c, i) => TWINS.set(c, like[i]).set(c.toLowerCase(), like[i]));
}
// Chinese, Japanese and Korean signs pass for no Latin letter, so they are not here: "DJ太郎" is a name like any other.
const ALIKE = /[^\p{Script=Common}\p{Script=Inherited}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]|(?![0-9])\p{Nd}/gu;
const ALPHABETS = ['Latin', 'Cyrillic', 'Greek', 'Cherokee', 'Coptic', 'Lisu', 'Armenian', 'Georgian', 'Canadian_Aboriginal'].map(name => new RegExp(`\\p{Script=${name}}`, 'u'));
const DIGITS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

/** Without everything that has no width: joiners, fillers, selectors. They make two names that look the same. */
export const visible = text => text.replace(/\p{Default_Ignorable_Code_Point}/gu, '');
/** The Latin letters a text is taken for at a glance, without accents. Two names with the same one cannot stand side by side. */
export const twin = text => [...visible(text).normalize('NFKD').replace(/\p{M}/gu, '')].map(c => TWINS.get(c) ?? c).join('').toLowerCase();
/** One word out of two alphabets. Nobody writes like that by accident, and no list of look-alikes is ever complete. The micro sign may stay. */
export const mixes = text => visible(text).normalize('NFKC').replaceAll('\u03bc', '').split(/[^\p{L}\p{M}\p{Nd}]+/u).some(word => new Set((word.match(ALIKE) ?? []).map(c => ALPHABETS.findIndex(a => a.test(c)))).size > 1);
/** For tags, which are four letters in capitals: there a 0 is an O and a 1 an I. */
export const twinTag = tag => twin(tag).replace(/[01]/g, d => DIGITS[d]);

// ── the words of the house ────────────────────────────────────────────────
/** As somebody reads it who wants to believe it: M0ds, Adm!n and OfficiaI with a capital i. */
const plain = text => twin(text).replace(/(?<=\p{L})!(?=\p{L})/gu, 'i').replace(/[013457]/g, d => DIGITS[d]);
const read = text => plain(text).replace(/l/g, 'i');
const listed = words => new Set(words.split(' ').map(read));

const WORD = listed('mod mods moderator moderators admin admins administrator administrators moderation staff official officials quarterlight');       // refused wherever they stand as a word
const WHOLE = listed('gm gms gamemaster gamemasters system server support operator amalgam amalgamated amalgamatedamusements collector collectors '
  + 'ida arkwright idaarkwright sterling grist sterlinggrist');                                                                   // refused only when they are the whole name
const INSIDE = ['quarterlight', 'moderator', 'administrator'].map(read);                                                          // long enough to be meant wherever they stand
const GLUED = /^(mod|mods|admin|admins|staff|support|gm)+(team|crew|squad)$/;
const TITLED = /^(super|head|chief|senior|community|chat|game|world|server|city|overgiass|ida|the)+(mod|mods|admin|admins|staff)$/;             // as read() writes them, so without an L
const TAGS = listed('mod mods modz adm admn admi team gm gms ida staf stff');

/** True for the name of a Row that sounds like the people who look after this place, or like somebody of the story. */
export function soundsOfficial(name) {
  const words = visible(name).split(/[^\p{L}\p{M}\p{Nd}!]+/u).filter(Boolean), without = w => w.replace(/[\p{Nd}!]+$/u, '');
  const elle = /^\P{L}*L/u.test(visible(name));                       // a capital L is nobody's i: LDA is not Ida
  const all = words.join(''), whole = [all, without(all)].map(w => read(w).replace(/^the(?=.)/, '')), close = w => read(w).replace(/rn/g, 'm');          // rn is an m from two metres away
  return words.some(w => [w, without(w)].some(x => WORD.has(read(x)) || WORD.has(close(x)) || TITLED.test(read(x))))
    || whole.some(w => WORD.has(w) || (WHOLE.has(w) && !elle) || GLUED.test(w) || TITLED.test(w) || INSIDE.some(x => w.includes(x)))
    || whole[0] === 'team';                              // "Team 7" is a team like any other
}
/** Tags are capitals, and there an L is an L. A number behind or before the word changes nothing: MOD2 is a moderator too. */
export const tagSoundsOfficial = tag => [tag, twin(tag).replace(/^\p{Nd}+|\p{Nd}+$/gu, '')].some(t => TAGS.has(plain(t)));
