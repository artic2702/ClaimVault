/**
 * Finds the details of the item in the text of an Indian bill.
 *
 * These are rules, not a trained model: they can be read, tested and corrected,
 * and they never invent a value that isn't on the bill. Anything doubtful is
 * marked as not sure, so that the user is asked to check it.
 *
 * The same rules as services/ocr/app/extract.py, and tested with its examples.
 */
import { makeRows, type Line } from '@/lib/bill/lines';
import type { ScannedFields } from '@/lib/receipt';

export const SURE_SCORE = 0.9;

interface Field {
  value: string;
  sure: boolean;
}

type Row = Line[];

// --- Words ------------------------------------------------------------------

const words = (...alternatives: string[]) =>
  new RegExp(`\\b(?:${alternatives.join('|')})\\b`, 'i');

// prettier-ignore
const BRANDS = [
  'Acer', 'Apple', 'Asus', 'Bajaj', 'Bosch', 'Blue Star', 'Boat', 'Butterfly',
  'Canon', 'Carrier', 'Crompton', 'Daikin', 'Dell', 'Elica', 'Faber',
  'Godrej', 'Google', 'Haier', 'Havells', 'Hisense', 'Hitachi', 'Honor', 'HP',
  'IFB', 'Infinix', 'iQOO', 'JBL', 'Kent', 'Lava', 'Lenovo', 'LG', 'Livpure',
  'Lloyd', 'Mitsubishi', 'Morphy Richards', 'Motorola', 'MSI', 'Nikon',
  'Nokia', 'Nothing', 'OnePlus', 'Onida', 'Oppo', 'Orient', 'Panasonic',
  'Philips', 'Pigeon', 'Poco', 'Preethi', 'Prestige', 'Realme', 'Redmi',
  'Samsung', 'Sony', 'TCL', 'Tecno', 'Toshiba', 'Usha', 'V-Guard', 'Vivo',
  'Voltas', 'Vu', 'Whirlpool', 'Wonderchef', 'Xiaomi',
];
const BRAND = words(...BRANDS);
/** Products whose bills often leave out the brand. */
const BRAND_OF_PRODUCT: [RegExp, string][] = [
  [words('iphone', 'ipad', 'macbook', 'airpods'), 'Apple'],
  [words('galaxy'), 'Samsung'],
  [words('bravia'), 'Sony'],
];

/** The first match wins. The names are those of the API. */
// prettier-ignore
const CATEGORIES: [string, RegExp][] = [
  ['WASHER', words('washing machine', 'washer', 'front load', 'top load')],
  ['FRIDGE', words('refrigerator', 'fridge', 'freezer')],
  ['TV', words('tv', 'television', 'bravia')],
  ['LAPTOP', words('laptop', 'notebook', 'macbook', 'thinkpad', 'ideapad',
    'vivobook', 'inspiron', 'pavilion', 'chromebook')],
  ['KITCHEN', words('mixer', 'grinder', 'microwave', 'oven', 'cooker',
    'induction', 'kettle', 'toaster', 'juicer', 'blender', 'chimney',
    'dishwasher', 'air fryer', 'water purifier')],
  ['PHONE', words('iphone', 'smart ?phone', 'mobile phone', '5g', '4g',
    'galaxy [asmzf]\\d+', 'redmi (?:note )?\\d+')],
  ['AC', words('ac', 'a/c', 'air ?conditioner')],
];

// prettier-ignore
const ACCESSORY = words(
  'guard', 'cover', 'case', 'cable', 'charger', 'adapter', 'stabili[sz]er',
  'installation', 'extended', 'insurance', 'protection', 'stand', 'bag',
  'exchange', 'delivery', 'shipping',
);
// prettier-ignore
const NOT_A_PRODUCT = words(
  'gstin?', 'invoice', 'bill', 'date', 'customer',
  '(?:mobile|phone|mob|ph|tel)\\s*(?:no|number)?\\s*[.:]', 'address', 'email',
  'hsn', 'qty', 'rupees', 'goods', 'thank', 'terms', 'road', 'nagar', 'order',
  'payment', 'upi', 'cash', 'card', 'imei', 'serial', 'signature', 'warranty',
  'state code', 'place of supply',
);
// prettier-ignore
const NOT_A_SHOP = words(
  'tax', 'invoice', 'bill', 'receipt', 'cash', 'memo', 'gstin?', 'original',
  'duplicate', 'copy', 'recipient', 'ph', 'phone', 'mob', 'mobile', 'tel',
  'road', 'rd', 'street', 'nagar', 'shop no', 'floor', 'email', 'www', 'date',
  'customer', 'welcome', 'cin', 'pan', '\\d{6}',
);

const TOTAL_FINAL =
  /grand\s*total|net\s*(?:amount|payable|total)|(?:amount|total)\s*payable|(?:invoice|bill)\s*(?:total|value|amount)|total\s*(?:invoice|bill|amount)/i;
const TOTAL = /\btotal\b/i;
const TABLE_HEADER = /description|particulars|product|item\s*name/i;
const NOT_THE_TOTAL =
  /sub\s*-?\s*total|taxable|[csi]gst|\btax\b|discount|saving|\bqty\b|quantity|\bitems\b|round|balance|change/i;

const textOf = (row: Row) => row.map(({ text }) => text).join('  ');
const countLetters = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

// --- Dates ------------------------------------------------------------------

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MONTH = `(${MONTHS.join('|')})[a-z]*`;
const YEAR = '((?:19|20)\\d{2}|\\d{2})(?=\\d{1,2}:\\d{2}|\\D|$)';
const SEPARATOR = '\\s?[-/.]\\s?';
const DATES: [order: string, pattern: RegExp][] = [
  [
    'dmy',
    new RegExp(
      `(?<!\\d)(\\d{1,2})${SEPARATOR}(\\d{1,2})${SEPARATOR}${YEAR}`,
      'g',
    ),
  ],
  ['ymd', /(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g],
  [
    'dmy',
    new RegExp(
      `(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[\\s,./-]*${MONTH}[\\s,./'-]*${YEAR}`,
      'gi',
    ),
  ],
  [
    'mdy',
    new RegExp(`\\b${MONTH}\\s*(\\d{1,2})(?:st|nd|rd|th)?[\\s,]+${YEAR}`, 'gi'),
  ],
];
const BILL_DATE = /invoice|bill|\binv\b|dated/i;
const OTHER_DATE =
  /due|exp|valid|mfg|manufactur|birth|dob|return|deliver|ship|warranty|ack/i;

/** Dates as YYYY-MM-DD, which can be compared as text. */
function findDates(
  text: string,
  today: string,
): { start: number; value: string }[] {
  return DATES.flatMap(([order, pattern]) =>
    [...text.matchAll(pattern)].flatMap((match) => {
      const part = (name: string) => match[order.indexOf(name) + 1];
      const named = MONTHS.indexOf(part('m').toLowerCase().slice(0, 3)) + 1;
      const month = named || Number(part('m'));
      const day = Number(part('d'));
      const year = Number(part('y'));
      const date = new Date(
        Date.UTC(year > 99 ? year : 2000 + year, month - 1, day),
      );
      // JavaScript turns 31 February into 3 March.
      if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return [];
      }
      const value = date.toISOString().slice(0, 10);
      return value >= '2000-01-01' && value <= today
        ? [{ start: match.index, value }]
        : [];
    }),
  );
}

function findPurchaseDate(rows: Row[], today: string): Field | undefined {
  const found: { rank: number; value: string; score: number }[] = [];
  for (const row of rows) {
    let before = '';
    for (const line of row) {
      for (const { start, value } of findDates(line.text, today)) {
        const label = line.text.slice(0, start) || before;
        let rank = 1;
        if (OTHER_DATE.test(label)) rank = 0;
        else if (BILL_DATE.test(label)) rank = 3;
        else if (/\bdate\b|\bdt\b/i.test(label)) {
          rank = /order/i.test(label) ? 1 : 2;
        }
        found.push({ rank, value, score: line.score });
      }
      before = line.text;
    }
  }
  if (found.length === 0) return undefined;
  const best = found.reduce((a, b) => (b.rank > a.rank ? b : a));
  const rivals = new Set(
    found.filter(({ rank }) => rank === best.rank).map(({ value }) => value),
  );
  return {
    value: best.value,
    sure: best.score >= SURE_SCORE && best.rank > 0 && rivals.size === 1,
  };
}

// --- Amounts ----------------------------------------------------------------

const AMOUNT =
  /(?<![\d.,/-])(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d{2})?(?![\d%/-]|[.,]\d)/g;
const INDIAN_COMMAS = /^(?:\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3})$/;

interface Amount extends Field {
  looksLikeMoney: boolean;
}

export function findAmounts(line: Line): Amount[] {
  const text = line.text.replace(/(?<=\d),\s+(?=\d)/g, ',');
  return [...text.matchAll(AMOUNT)].flatMap(([, whole, cents = '']) => {
    const digits = whole.replaceAll(',', '');
    if (digits.length > 8) return [];
    const hasCommas = whole.includes(',');
    // 738,990 is not how India writes seven lakh. More likely the reader took
    // a rupee sign for a 7.
    const hasOddCommas = hasCommas && !INDIAN_COMMAS.test(whole);
    return [
      {
        value: digits + cents,
        sure: line.score >= SURE_SCORE && !hasOddCommas,
        looksLikeMoney: cents !== '' || hasCommas,
      },
    ];
  });
}

function lastAmount(row: Row, moneyOnly = true): Amount | undefined {
  return row
    .flatMap(findAmounts)
    .findLast(({ looksLikeMoney }) => looksLikeMoney || !moneyOnly);
}

/** Such as "Description  Qty  Total", which is not the end of the list. */
const isTableHeader = (text: string) =>
  TABLE_HEADER.test(text) && !/\d{2}/.test(text);

function endsTheList(row: Row): boolean {
  const text = textOf(row);
  if (isTableHeader(text)) return false;
  return (
    TOTAL.test(text) ||
    (NOT_THE_TOTAL.test(text) && lastAmount(row) !== undefined)
  );
}

function findTotal(rows: Row[]): Amount | undefined {
  let best: { rank: number; amount: Amount } | undefined;
  rows.forEach((row, index) => {
    const text = textOf(row);
    if (NOT_THE_TOTAL.test(text) || isTableHeader(text)) return;
    const rank = TOTAL_FINAL.test(text) ? 2 : TOTAL.test(text) ? 1 : 0;
    if (rank === 0) return;
    const amount =
      lastAmount(row, false) ??
      (index + 1 < rows.length ? lastAmount(rows[index + 1]) : undefined);
    if (!amount) return;
    if (
      !best ||
      rank > best.rank ||
      (rank === best.rank && Number(amount.value) > Number(best.amount.value))
    ) {
      best = { rank, amount };
    }
  });
  return best?.amount;
}

/** The total, or the item's own amount when several things were bought. */
function findPrice(rows: Row[], product?: number): Field | undefined {
  const isAmount = (amount?: Amount) => amount !== undefined;
  if (product !== undefined) {
    const list = rows.slice(product);
    const end = list.findIndex(endsTheList);
    const amounts = (end < 0 ? list : list.slice(0, end))
      .map((row) => lastAmount(row))
      .filter(isAmount);
    if (amounts.length > 1) return { value: amounts[0].value, sure: false };
  }
  const total = findTotal(rows);
  if (total) {
    return { value: total.value, sure: total.sure && product !== undefined };
  }
  const amounts = rows.map((row) => lastAmount(row)).filter(isAmount);
  if (amounts.length === 0) return undefined;
  const largest = amounts.reduce((a, b) =>
    Number(b.value) > Number(a.value) ? b : a,
  );
  return { value: largest.value, sure: false };
}

// --- Shop, product and numbers ----------------------------------------------

const findBrand = (text: string): string | undefined => {
  const match = BRAND.exec(text)?.[0].toLowerCase();
  return match
    ? BRANDS.find((brand) => brand.toLowerCase() === match)
    : BRAND_OF_PRODUCT.find(([pattern]) => pattern.test(text))?.[1];
};

const findCategory = (text: string): string | undefined =>
  CATEGORIES.find(([, pattern]) => pattern.test(text))?.[0];

function findShop(rows: Row[]): { field: Field; index: number } | undefined {
  for (const [index, row] of rows.entries()) {
    let line = row.find(({ text }) => /\bsold\s*by/i.test(text));
    if (!line) continue;
    let name = line.text.replace(/^.*?sold\s*by\s*[:-]?\s*/i, '');
    if (!name && index + 1 < rows.length) {
      line = rows[index + 1][0];
      name = line.text;
    }
    if (name.length > 2) {
      return { field: { value: name, sure: line.score >= SURE_SCORE }, index };
    }
  }

  // Otherwise the largest text at the top, such as the name on a shop's sign.
  const start = rows.slice(0, 6);
  const end = start.findIndex(endsTheList);
  const candidates = (end < 0 ? start : start.slice(0, end)).flatMap(
    (row, index) =>
      lastAmount(row)
        ? []
        : row
            .filter(
              (line) =>
                countLetters(line.text) >= 3 &&
                !NOT_A_SHOP.test(line.text) &&
                // The product, when the photo leaves out the name of the shop.
                !(findBrand(line.text) && findCategory(line.text)) &&
                findAmounts(line).length === 0,
            )
            .map((line) => ({ line, index })),
  );
  // Slightly larger is not larger: then the first one is the name.
  const tallest = Math.max(...candidates.map(({ line }) => line.height));
  const found = candidates.find(({ line }) => line.height >= 0.85 * tallest);
  return (
    found && {
      field: {
        value: found.line.text,
        sure: found.line.score >= SURE_SCORE && found.index <= 2,
      },
      index: found.index,
    }
  );
}

/** The line that names the item, its row, and whether it is a clear match. */
function findProduct(
  rows: Row[],
  start: number,
): { line: Line; index: number; isClear: boolean } | undefined {
  let best: { points: number; line: Line; index: number } | undefined;
  let isAfterHeader = false;
  for (let index = start; index < rows.length; index++) {
    if (endsTheList(rows[index])) break;
    for (const line of rows[index]) {
      if (countLetters(line.text) < 3) continue;
      let points = 0;
      if (findBrand(line.text)) points += 3;
      if (findCategory(line.text)) points += 3;
      if (ACCESSORY.test(line.text)) points -= 4;
      if (NOT_A_PRODUCT.test(line.text)) points -= 4;
      else if (isAfterHeader) points += 1;
      if (points > (best?.points ?? 0)) best = { points, line, index };
    }
    if (isTableHeader(textOf(rows[index]))) isAfterHeader = true;
  }
  return best && { ...best, isClear: best.points >= 3 };
}

const cleanName = (text: string) =>
  text
    .replace(/^\d{1,2}[.)]?\s+(?=\p{L})/u, '')
    // An amount that was read as part of the same line.
    .replace(/\s+(?:₹|rs\.?|inr)?\s*\d[\d,]*\.\d{2}$/i, '')
    .replace(/^[ \-:,.|]+|[ \-:,.|]+$/g, '')
    .slice(0, 150);

const SERIAL =
  /(?:\bserial(?:\s*(?:no|number|num))?|\bs[rl]?\.?\s*\/?\s*(?:no|n)\b)[\s.:#-]*([A-Z0-9][A-Z0-9/-]{5,29})\b/gi;

function findSerial(rows: Row[]): Field | undefined {
  for (const row of rows) {
    for (const [, value] of textOf(row).matchAll(SERIAL)) {
      if (value.replace(/\D/g, '').length < 3) continue;
      return {
        // Serial numbers have no small letters. The reader mixes up x and X.
        value: value.toUpperCase(),
        sure: row.every(({ score }) => score >= SURE_SCORE),
      };
    }
  }
  return undefined;
}

/** The last digit is a checksum (Luhn), so a misread digit shows. */
export function isImei(text: string): boolean {
  if (!/^\d{15}$/.test(text)) return false;
  const sum = [...text].reduce((total, digit, i) => {
    const value = Number(digit) * (1 + (i % 2));
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

function findImei(rows: Row[]): Field | undefined {
  for (const row of rows) {
    const text = textOf(row);
    const value = /(?<!\d)\d{15}(?!\d)/.exec(text)?.[0];
    if (value && (isImei(value) || /imei/i.test(text))) {
      return { value, sure: isImei(value) };
    }
  }
  return undefined;
}

const SIZES: Record<string, [RegExp, low: number, high: number]> = {
  AC: [/(?<![\d.])(\d(?:\.\d{1,2})?)\s*(?:tons?|tr?)\b/i, 0.5, 10],
  FRIDGE: [/(?<!\d)(\d{2,4})\s*(?:l|ltrs?|lit(?:re|er)s?)\b/i, 30, 2000],
  TV: [/(?<![\d.])(\d{2,3})\s*(?:inch(?:es)?\b|in\b|["”])/i, 10, 200],
};

function findSize(category: string, text: string): string | undefined {
  if (!(category in SIZES)) return undefined;
  const [pattern, low, high] = SIZES[category];
  const size = Number(pattern.exec(text)?.[1]);
  return size >= low && size <= high ? String(size) : undefined;
}

// --- Everything together ----------------------------------------------------

/** today is YYYY-MM-DD: nothing is bought in the future. */
export function findFields(lines: Line[], today: string): ScannedFields {
  const rows = makeRows(lines);
  const shop = findShop(rows);
  const product = findProduct(rows, shop ? shop.index + 1 : 0);
  const imei = findImei(rows);

  const fields: ScannedFields = {
    purchaseDate: findPurchaseDate(rows, today),
    price: findPrice(rows, product?.index),
    shopName: shop?.field,
    serialNumber: findSerial(rows),
  };
  let category = imei && 'PHONE';
  if (product) {
    const { text, score } = product.line;
    const sure = score >= SURE_SCORE;
    fields.name = { value: cleanName(text), sure: sure && product.isClear };
    const brand = findBrand(text);
    if (brand) fields.brand = { value: brand, sure };
    category ??= findCategory(text);
    const size = category && findSize(category, text);
    if (size) fields.extra = { value: size, sure };
  }
  if (category) fields.category = { value: category, sure: true };
  if (imei) fields.extra = imei;

  return Object.fromEntries(
    Object.entries(fields).filter(([, field]) => field),
  );
}
