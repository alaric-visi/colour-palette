/**
 * British → American spelling for the words this app uses. Applied to whole words
 * (and their inflections) only, preserving capitalisation, so "Colour" → "Color",
 * "COLOURS" → "COLORS", while product names like "Coolors" are untouched.
 */
const RULES: readonly [RegExp, string][] = [
  [/\bcolour/gi, "color"],
  [/\bfavourite/gi, "favorite"],
  [/\bneighbour/gi, "neighbor"],
  [/\bbehaviour/gi, "behavior"],
  [/\bgrey(?=s?\b|ish\b|scale\b)/gi, "gray"],
  [/\bcentre(?=s?\b|d\b)/gi, "center"],
  [/\banalys(?=e\b|ed\b|es\b|ing\b)/gi, "analyz"],
  [/\brecognis(?=e\b|ed\b|es\b|ing\b)/gi, "recogniz"],
  [/\bcustomis(?=e\b|ed\b|es\b|ing\b)/gi, "customiz"],
  [/\borganis(?=e\b|ed\b|es\b|ing\b|ation)/gi, "organiz"],
];

function matchCase(source: string, replacement: string): string {
  if (source === source.toUpperCase() && source.length > 1) return replacement.toUpperCase();
  if (source[0] === source[0]!.toUpperCase()) return replacement[0]!.toUpperCase() + replacement.slice(1);
  return replacement;
}

export function toUsSpelling(text: string): string {
  let out = text;
  for (const [pattern, replacement] of RULES) {
    out = out.replace(pattern, (m) => matchCase(m, replacement));
  }
  return out;
}
