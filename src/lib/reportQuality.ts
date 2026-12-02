/**
 * Keeps keyboard-mash reports off the map.
 *
 * In Dec 2026 one account posted three reports like "Jjfjjxj" /
 * "Hzjjjzjjzkjjbvvz": letters with no real words. These checks run in the
 * report forms before anything is written. firestore.rules carries a coarser
 * copy (isReadableReportText) so a script that skips the form is refused too.
 *
 * The bar is deliberately low: short, misspelled, all-caps or non-English
 * reports all pass. Only text with no word-like content is stopped.
 */

const VOWEL = /[aeiouy]/i;
// Six or more consonants in a row never happens in a real word (English
// tops out around five, e.g. "angsts"). Mirrors the rules regex.
const CONSONANT_RUN = /[bcdfghjklmnpqrstvwxz]{6,}/i;
// The same letter four times running ("jjjj", "hhhh").
const REPEAT_RUN = /([a-z])\1{3,}/i;
// Any letter outside plain ASCII (accents, Punjabi, Chinese, Arabic...). The
// mash checks only judge Latin text, so these words always count as real.
const NON_LATIN_LETTER = /[À-ɏͰ-￿]/;

function tokens(text: string): string[] {
  return text.split(/[^\p{L}\p{N}']+/u).filter(Boolean);
}

/** True when a single token looks like a real word, number or abbreviation. */
export function isWordLike(token: string): boolean {
  if (NON_LATIN_LETTER.test(token)) return true;
  const letters = token.replace(/[^a-z]/gi, '');
  if (letters.length === 0) return /\d/.test(token); // "5", "911", "17th"
  if (letters.length <= 4 && letters === letters.toUpperCase() && token.length > 1) return true; // CPS, RCMP, LRT, NE
  if (letters.length > 22) return false;
  if (!VOWEL.test(letters)) return letters.length <= 2; // "st", "nw"
  if (CONSONANT_RUN.test(letters) || REPEAT_RUN.test(letters)) return false;
  // Long tokens built from only 2-3 distinct letters ("shshshhs", "bxbxbzb").
  if (letters.length >= 7 && new Set(letters.toLowerCase()).size <= 3) return false;
  // Mash typed on one row of keys is consonant-heavy even when a vowel slips in.
  const vowels = letters.replace(/[^aeiouy]/gi, '').length;
  if (letters.length >= 8 && vowels / letters.length < 0.15) return false;
  return true;
}

function share(text: string): { words: number; total: number } {
  const all = tokens(text);
  return { words: all.filter(isWordLike).length, total: all.length };
}

/** Problem with a headline, or null when it reads as words. */
export function headlineProblem(title: string): string | null {
  const { words, total } = share(title);
  if (total === 0 || words === 0 || words / total < 0.5) {
    return 'Use a few real words for the headline, like "Car broken into on 17 Ave".';
  }
  return null;
}

/** Problem with a description, or null when it reads as words. */
export function descriptionProblem(description: string): string | null {
  const { words, total } = share(description);
  if (total < 2 || words < 2) {
    return 'Describe what happened in a few words so neighbours can understand it.';
  }
  if (words / total < 0.6) {
    return 'This doesn\'t read as words yet. Describe what happened so neighbours can understand it.';
  }
  return null;
}

/** First problem with a report's text, or null when it can be posted. */
export function reportTextProblem(title: string, description: string): string | null {
  return headlineProblem(title) ?? descriptionProblem(description);
}

/** True when free text (e.g. a typed home area) holds no real words at all. */
export function looksLikeGibberish(text: string): boolean {
  const { words, total } = share(text);
  return total > 0 && words / total < 0.5;
}
