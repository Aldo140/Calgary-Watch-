/**
 * Keyboard-mash guard for resident text.
 *
 * Dec 2026: one account filed three reports titled "Bzbnxnsnznsjdjddjjd",
 * "Jxjjsjjsjs" and "Jjfjjxj" with descriptions of the same kind, and saved
 * "Bsjjsjdjjdjjjjj" as a home area. Length and profanity checks let all of
 * it through. These checks look at the words themselves: a real headline or
 * description is made of words a person could say out loud.
 *
 * Deliberately forgiving: short tokens, numbers, plates ("CVZ-5638") and
 * all-caps acronyms ("YYC", "CPS") never count against a report.
 * firestore.rules carries a cruder server-side version (a vowel in the
 * title, at least two words in the description) for clients that skip this.
 */

const VOWELS = /[aeiouy]/i;

/** True when a single word looks like keyboard mashing rather than language. */
export function isGibberishWord(raw: string): boolean {
  const word = raw.replace(/[^\p{L}]/gu, '');
  // Non-Latin scripts: we can't judge them, so we trust them.
  if (!/^[a-z]+$/i.test(word)) return false;
  if (word.length < 3) return false;
  // Plates, acronyms and shorthand written in capitals: "CVZ", "YYC", "LRT".
  if (word.length <= 5 && word === word.toUpperCase()) return false;
  const lower = word.toLowerCase();
  if (!VOWELS.test(lower)) return true;
  if (/[^aeiouy]{5,}/.test(lower)) return true;
  if (/(.)\1\1/.test(lower)) return true;
  if (lower.length >= 6) {
    const vowels = (lower.match(/[aeiouy]/g) ?? []).length;
    if (vowels / lower.length < 0.2) return true;
  }
  if (lower.length >= 8 && new Set(lower).size / lower.length < 0.35) return true;
  // The same 1-3 letters over and over: "lalalala", "testtesttest", "sefsefsef".
  if (lower.length >= 8 && /^(.{1,4})\1{2,}.{0,4}$/.test(lower)) return true;
  return false;
}

function words(text: string): string[] {
  return text.split(/[\s/,.;:!?()"“”'’\-–—]+/).filter(Boolean);
}

/** Words that can be judged: letters only, three or more of them. */
function judgedWords(text: string): string[] {
  return words(text).filter((w) => /^[\p{L}]{3,}$/u.test(w.replace(/[^\p{L}]/gu, '')) && !/\d/.test(w));
}

/**
 * True when the text reads as keyboard mash. Fails when no judged word reads
 * as language, or when more than a third of the judged words are mash.
 */
export function looksLikeGibberish(text: string): boolean {
  const judged = judgedWords(text);
  if (judged.length === 0) return false;
  const bad = judged.filter(isGibberishWord).length;
  if (bad === judged.length) return true;
  return judged.length >= 3 && bad / judged.length > 1 / 3;
}

export const GIBBERISH_TITLE_MESSAGE = 'Use real words so neighbours know what happened';
export const GIBBERISH_DESCRIPTION_MESSAGE = 'Describe what happened in a few real words';
export const SHORT_DESCRIPTION_MESSAGE = 'Describe what happened in at least a few words';

/** A description needs at least this many words. Matches firestore.rules (two or more). */
export const MIN_DESCRIPTION_WORDS = 3;

export function wordCount(text: string): number {
  return words(text).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
