import type { IconName } from '@/components/icon';

export type PartGroup = 'filters' | 'brakes' | 'electrical' | 'suspension' | 'other';
export const partGroups: PartGroup[] = ['filters', 'brakes', 'electrical', 'suspension', 'other'];
export type CatalogPart = { id: string; ar: string; en: string; group: PartGroup; icon: IconName };

// The app's fixed list of everyday parts: id, Arabic, English, group, icon, other names. It is not popularity data.
const source: [string, string, string, string, string, string[]][] = [
  ["oil-filter", "فلتر زيت", "Oil filter", "filters", "filter", ["feltr zet", "filter zeit", "felter zet"]],
  ["air-filter", "فلتر هوا", "Air filter", "filters", "air", ["فلتر هواء", "feltr hawa", "filter hawa"]],
  ["fuel-filter", "فلتر بنزين", "Fuel filter", "filters", "filter", ["فلتر وقود", "feltr banzeen", "filter benzin"]],
  ["cabin-air-filter", "فلتر تكييف", "Cabin air filter", "filters", "snow", ["فلتر مكيف", "فلتر كابينة", "feltr takyeef", "ac filter"]],
  ["front-brake-pads", "تيل فرامل أمامي", "Front brake pads", "brakes", "brakes", ["تيل فرامل قدام", "teel faramel odam", "til faramel"]],
  ["rear-brake-pads", "تيل فرامل خلفي", "Rear brake pads", "brakes", "brakes", ["تيل فرامل ورا", "teel faramel wara"]],
  ["brake-discs", "طنابير فرامل", "Brake discs", "brakes", "brakes", ["طنبورة", "ديسك فرامل", "اسطوانات فرامل", "tanabeer", "rotor"]],
  ["brake-hose", "خرطوم فرامل", "Brake hose", "brakes", "brakes", ["khartoom faramel"]],
  ["brake-master-cylinder", "طلمبة فرامل", "Brake master cylinder", "brakes", "brakes", ["طرمبة فرامل", "سلندر فرامل", "tolomba faramel"]],
  ["battery", "بطارية", "Battery", "electrical", "battery", ["batarya", "battaria"]],
  ["alternator", "دينامو", "Alternator", "electrical", "bolt", ["الترنيتر", "dynamo", "dinamo"]],
  ["starter-motor", "مارش", "Starter motor", "electrical", "bolt", ["marsh", "starter"]],
  ["spark-plugs", "بوجيهات", "Spark plugs", "electrical", "bolt", ["بوجيه", "بوجي", "bojeh", "bougie", "bojeehat"]],
  ["ignition-coil", "موبينة", "Ignition coil", "electrical", "bolt", ["كويل", "mobina", "mobeena", "coil"]],
  ["headlight", "فانوس أمامي", "Headlight", "electrical", "highlight", ["فانوس قدام", "كشاف امامي", "fanoos", "headlamp"]],
  ["tail-light", "فانوس خلفي", "Tail light", "electrical", "highlight", ["فانوس ورا", "استوب", "اسطب", "stop", "tail lamp"]],
  ["oxygen-sensor", "حساس أكسجين", "Oxygen sensor", "electrical", "radar", ["حساس شكمان", "o2 sensor", "lambda"]],
  ["front-shock-absorbers", "مساعدين أمامي", "Front shock absorbers", "suspension", "suspension", ["مساعد قدام", "مساعدين قدام", "mosaed", "mosa3deen", "shock"]],
  ["rear-shock-absorbers", "مساعدين خلفي", "Rear shock absorbers", "suspension", "suspension", ["مساعد ورا", "مساعدين ورا", "mosaed wara"]],
  ["control-arm", "مقص", "Control arm", "suspension", "suspension", ["مقصات", "ma2as", "maas"]],
  ["wheel-bearing", "بلي عجل", "Wheel bearing", "suspension", "tire", ["رولمان بلي", "بلية", "rolman", "bearing"]],
  ["ball-joint", "بيضة مقص", "Ball joint", "suspension", "suspension", ["bedet ma2as"]],
  ["stabilizer-link", "مسمار توازن", "Stabilizer link", "suspension", "suspension", ["مسامير توازن", "stabilizer"]],
  ["control-arm-bushings", "جلب مقصات", "Control arm bushings", "suspension", "suspension", ["جلبة", "golab", "bushing"]],
  ["water-pump", "طلمبة مية", "Water pump", "other", "drop", ["طرمبة مية", "طلمبة ماء", "tolombet maya"]],
  ["radiator", "رادياتير", "Radiator", "other", "temperature", ["ردياتير", "رديتير", "radyateer"]],
  ["thermostat", "ترموستات", "Thermostat", "other", "temperature", ["ثرموستات", "ترموستاد"]],
  ["timing-belt", "سير كاتينة", "Timing belt", "other", "settings", ["سير تايمنج", "كاتينة", "seer katina", "timing"]],
  ["serpentine-belt", "سير مجموعة", "Serpentine belt", "other", "settings", ["سير دينامو", "seer magmo3a"]],
  ["clutch-kit", "طقم دبرياج", "Clutch kit", "other", "settings", ["دبرياج", "كلتش", "debriag", "clutch"]],
  ["head-gasket", "جوان وش سلندر", "Head gasket", "other", "settings", ["جوان راس", "gwan wesh", "gasket"]],
  ["a-c-compressor", "كمبروسر تكييف", "A/C compressor", "other", "snow", ["كمبروسر", "كباس تكييف", "compressor"]],
  ["side-mirror", "مراية جانبية", "Side mirror", "other", "flip", ["مراية", "مرايات", "mraya", "mirror"]],
  ["wiper-blades", "مساحات", "Wiper blades", "other", "drop", ["مساحة", "masa7at", "wiper"]],
  ["tire", "كاوتش", "Tire", "other", "tire", ["كاوتشات", "اطار", "اطارات", "kawetsh", "tyre"]],
  ["exhaust-muffler", "شكمان", "Exhaust muffler", "other", "air", ["عادم", "shakman", "exhaust"]],
  ["engine-oil", "زيت موتور", "Engine oil", "other", "drop", ["zet", "zeit", "motor oil"]],
];
export const partCatalog = source.map(([id, ar, en, group, icon]) => ({ id, ar, en, group, icon }) as CatalogPart);

const folds: Record<string, string> = { أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ى: 'ي', ة: 'ه', ؤ: 'و', ئ: 'ي' };
/** Folds what people mix when typing. Mirrors public.market_search_fold on the server. */
export const normalizePart = (value: string) =>
  value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640\u0621]/g, '')
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[أإآٱىةؤئ]/g, (letter) => folds[letter]!)
    .replace(/[-\s_/\\.,;:!?()"،؛؟]+/g, ' ')
    .trim();
export const searchWords = (query: string) =>
  normalizePart(query)
    .split(' ')
    .flatMap((word) => (word.length > 4 && word.startsWith('ال') ? [word.slice(2)] : word.length >= 2 ? [word] : []));

/** Whether the text holds every word of the query; alternatives are separated by "|". */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = normalizePart(text);
  const alternatives = query.split('|').slice(0, 3).filter((part) => normalizePart(part));
  return (
    !alternatives.length ||
    alternatives.some((alternative) => {
      const words = searchWords(alternative);
      return words.length ? words.every((word) => haystack.includes(word)) : haystack.includes(normalizePart(alternative));
    })
  );
}

const index = source.map(([, ar, en, , , others], i) => {
  const names = [normalizePart(ar), normalizePart(en)];
  const aliases = others.map(normalizePart);
  const text = [...names, ...aliases].join(' ');
  return { part: partCatalog[i]!, names, aliases, text, nameTokens: names.flatMap((name) => name.split(' ')), tokens: text.split(' ') };
});
// When names overlap, the earlier entry wins.
const exact = new Map(index.toReversed().flatMap((entry) => [...entry.names, ...entry.aliases].map((name) => [searchWords(name).join(' '), entry.part] as const)));

function oneEditApart(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const diffs = [...a].flatMap((_, i) => (a[i] === b[i] ? [] : [i]));
    const [x = 0, y = 0] = diffs;
    return diffs.length === 1 || (diffs.length === 2 && y === x + 1 && a[x] === b[y] && a[y] === b[x]);
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && long[i] === short[i]) i++;
  return long.slice(i + 1) === short.slice(i);
}

export function searchParts(query: string, limit = 6): CatalogPart[] {
  const words = searchWords(query);
  if (!words.length) return [];
  const q = words.join(' ');
  const scored = index.flatMap((entry, i) => {
    if (!words.every((word) => entry.text.includes(word))) return [];
    const rank = entry.names.some((name) => name.startsWith(q))
      ? 0
      : entry.aliases.some((name) => name.startsWith(q)) || entry.nameTokens.some((token) => token.startsWith(words[0]!)) ? 1 : 2;
    return [{ rank, i, part: entry.part }];
  });
  if (scored.length) return scored.sort((a, b) => a.rank - b.rank || a.i - b.i).slice(0, limit).map(({ part }) => part);
  return index
    .filter((entry) =>
      words.every(
        (word) =>
          entry.text.includes(word) ||
          (word.length >= 4 && entry.tokens.some((token) => oneEditApart(word, token) || (token.length > word.length && oneEditApart(word, token.slice(0, word.length))))),
      ),
    )
    .slice(0, limit)
    .map(({ part }) => part);
}
/** The catalogue part this text names exactly, by any of its names. */
export const exactPart = (text: string) => { const q = searchWords(text).join(' '); return q ? (exact.get(q) ?? null) : null; };

/** What product search sends: the words as typed plus the catalogue's Arabic and English names for the same part. */
export function productSearchQuery(typed: string): string {
  const text = typed.replaceAll('|', ' ').trim();
  const part = exactPart(text);
  if (!part) return text;
  const names: string[] = [];
  for (const name of [text, part.ar, part.en]) if (!names.some((other) => normalizePart(other) === normalizePart(name))) names.push(name);
  return names.join(' | ');
}
