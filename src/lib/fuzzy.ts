const CYR_TO_LAT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "j",
  з: "z",
  и: "i",
  й: "i",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "c",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "iu",
  я: "ia",
};

function stripDiacritics(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ё/g, "е");
}

function toLatinFold(s: string): string {
  const clean = stripDiacritics(s.toLowerCase());
  let out = "";
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    out += CYR_TO_LAT[ch] !== undefined ? CYR_TO_LAT[ch] : ch;
  }
  return out
    .replace(/y/g, "i")
    .replace(/w/g, "v")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/qu/g, "k")
    .replace(/x/g, "ks")
    .replace(/([a-z0-9])\1+/g, "$1");
}

function damerauLevenshtein(a: string, b: string, maxDist: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const d: number[][] = Array.from({ length: la + 1 }, () =>
    new Array<number>(lb + 1).fill(0)
  );
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, d[i - 2][j - 2] + 1);
      }
      d[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return d[la][lb];
}

function scoreWordAgainstTokens(qWord: string, targetTokens: string[]): number {
  if (!qWord) return 0;
  const maxDist = qWord.length <= 2 ? 0 : qWord.length <= 5 ? 1 : 2;
  let best = Infinity;

  for (const tok of targetTokens) {
    if (!tok) continue;
    if (tok === qWord) return 0;
    if (tok.startsWith(qWord)) {
      best = Math.min(best, 0.15);
      continue;
    }
    if (tok.includes(qWord)) {
      best = Math.min(best, 0.4);
      continue;
    }
    if (maxDist > 0) {
      // Compare full word
      const fullDist = damerauLevenshtein(qWord, tok, maxDist);
      if (fullDist <= maxDist) {
        best = Math.min(best, 1 + fullDist);
      }
      // Also compare against token prefix so partial mistyped words match (e.g. "глинтвен" vs "глинтвейн", "виер" vs "vieru")
      if (tok.length > qWord.length) {
        const pref = tok.slice(0, qWord.length);
        const prefDist = damerauLevenshtein(qWord, pref, maxDist);
        if (prefDist <= maxDist) {
          best = Math.min(best, 1.2 + prefDist);
        }
        const prefPlus = tok.slice(0, qWord.length + 1);
        const prefPlusDist = damerauLevenshtein(qWord, prefPlus, maxDist);
        if (prefPlusDist <= maxDist) {
          best = Math.min(best, 1.3 + prefPlusDist);
        }
      }
    }
  }

  return best;
}

/**
 * Returns a match score (lower is better), or null if no match.
 * Supports typos (Damerau-Levenshtein) and Cyrillic <-> Latin transliteration.
 */
export function fuzzyScore(query: string, targets: string[]): number | null {
  const rawQ = query.trim();
  if (!rawQ) return 0;

  const qNorm = stripDiacritics(rawQ.toLowerCase());
  const qLat = toLatinFold(rawQ);
  const qWords = qLat.split(/[^a-z0-9]+/).filter(Boolean);
  if (qWords.length === 0) return 0;

  let bestOverall = Infinity;

  for (let tIdx = 0; tIdx < targets.length; tIdx++) {
    const rawT = targets[tIdx];
    const tNorm = stripDiacritics(rawT.toLowerCase());
    const tLat = toLatinFold(rawT);
    const fieldPenalty = tIdx === 0 ? 0 : 0.6;

    if (tNorm.startsWith(qNorm)) {
      bestOverall = Math.min(bestOverall, 0 + fieldPenalty);
      continue;
    }
    if (tNorm.includes(qNorm)) {
      bestOverall = Math.min(bestOverall, 0.25 + fieldPenalty);
      continue;
    }
    if (qLat && tLat.startsWith(qLat)) {
      bestOverall = Math.min(bestOverall, 0.35 + fieldPenalty);
      continue;
    }
    if (qLat && tLat.includes(qLat)) {
      bestOverall = Math.min(bestOverall, 0.55 + fieldPenalty);
      continue;
    }

    const tokens = tLat.split(/[^a-z0-9]+/).filter(Boolean);
    let totalScore = 0;
    let matchedAll = true;

    for (const qw of qWords) {
      const s = scoreWordAgainstTokens(qw, tokens);
      if (s === Infinity) {
        matchedAll = false;
        break;
      }
      totalScore += s;
    }

    if (matchedAll) {
      bestOverall = Math.min(
        bestOverall,
        totalScore / qWords.length + fieldPenalty
      );
    }
  }

  return bestOverall === Infinity ? null : bestOverall;
}
