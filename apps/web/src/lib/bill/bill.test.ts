import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, test } from 'vitest';
import { findAmounts, findFields, isImei } from '@/lib/bill/fields';
import { averageScore, judge } from '@/lib/bill/judge';
import { makeLines, makeRows, type Line } from '@/lib/bill/lines';

const TODAY = '2026-12-25';

/** Rows of text. A row can be a list of pieces next to each other. */
function bill(rows: (string | string[])[], score = 0.99): Line[] {
  return rows.flatMap((row, index) =>
    [row].flat().map((text, column) => ({
      text,
      score,
      left: column * 300,
      right: column * 300 + 200,
      y: index * 40,
      height: 20,
    })),
  );
}

const find = (...rows: (string | string[])[]) => findFields(bill(rows), TODAY);
const values = (fields: ReturnType<typeof find>) =>
  Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value]));
const line = (text: string) => bill([text])[0];

// What PaddleOCR really read in photos of three made-up bills. The photos were
// tilted, dark, blurred, sideways or upside down.
const FIXTURES = new URL(
  '../../../../../services/ocr/tests/fixtures/',
  import.meta.url,
);
const EXPECTED: Record<string, object> = {
  vijay: {
    name: 'Voltas 1.5 Ton 3 Star Split AC 183V',
    category: 'AC',
    extra: '1.5',
    brand: 'Voltas',
    price: '38990.00',
    purchaseDate: '2026-01-06',
    shopName: 'VIJAY SALES',
    serialNumber: '4503214A21B00817',
  },
  croma: {
    name: 'SAMSUNG GALAXY A56 5G',
    category: 'PHONE',
    extra: '356938035643809',
    brand: 'Samsung',
    price: '32999.00',
    purchaseDate: '2026-12-20',
    shopName: 'Croma',
  },
  online: {
    name: 'HP Pavilion 14 Intel Core i5 Laptop 16GB 512GB SSD',
    category: 'LAPTOP',
    brand: 'HP',
    price: '62490.00',
    purchaseDate: '2025-08-15',
    shopName: 'Appario Retail Private Ltd',
    serialNumber: '5CD4210XYZ',
  },
};

test.each(readdirSync(FIXTURES).filter((name) => name.endsWith('.json')))(
  'reads every detail of the photographed bill %s',
  (name) => {
    const { texts, scores, polygons } = JSON.parse(
      readFileSync(new URL(name, FIXTURES), 'utf8'),
    );
    const lines = makeLines(
      texts.map((text: string, i: number) => ({
        text,
        score: scores[i],
        poly: polygons[i],
      })),
    );
    expect(values(findFields(lines, TODAY))).toEqual(
      EXPECTED[name.split('_')[0]],
    );
  },
);

test('nothing is found in an empty or unrelated photo', () => {
  expect(findFields([], TODAY)).toEqual({});
  expect(find('12', '??')).toEqual({});
});

describe('dates', () => {
  it.each([
    'Date: 06/01/2026',
    'Date: 6-1-26',
    'Date 06.01.2026 18:42',
    'Dated 06 Jan 2026',
    'Dated 6th January, 2026',
    'Date 06-JAN-26',
    'Date: Jan 6, 2026',
    'Date 2026-01-06',
    'Date: 06/01/202618:42',
  ])('reads %s', (text) => {
    expect(find(text).purchaseDate?.value).toBe('2026-01-06');
  });

  it.each([
    'Date 31/02/2026',
    'Date 26/12/2026',
    'Date 01/01/1990',
    'Ph 022-5550-0100',
  ])('leaves out %s', (text) => {
    expect(find(text).purchaseDate).toBeUndefined();
  });

  it('prefers the date of the bill', () => {
    const { purchaseDate } = find(
      'Order Date: 14.08.2025',
      ['Invoice Date', '15.08.2025'],
      'Due Date: 20.09.2025',
    );
    expect(purchaseDate).toEqual({ value: '2025-08-15', sure: true });
  });

  it('is not sure when it is hard to read or has a rival', () => {
    const unclear = findFields(bill(['Date 06/01/2026'], 0.7), TODAY);
    expect(unclear.purchaseDate?.sure).toBe(false);
    expect(find('06/01/2026', '07/01/2026').purchaseDate?.sure).toBe(false);
    expect(find('Warranty valid till 06/01/2026').purchaseDate?.sure).toBe(
      false,
    );
  });
});

describe('price', () => {
  it('is the grand total, not a tax or subtotal', () => {
    const { price } = find(
      'Voltas split AC',
      ['Sub Total', '40,000.00'],
      ['CGST', '5,000.00'],
      ['Grand Total', '₹45,000.00'],
      ['Total Tax', '9,000.00'],
      ['Cash', '50,000.00'],
      ['Balance', '5,000.00'],
    );
    expect(price).toEqual({ value: '45000.00', sure: true });
  });

  it('can be on the next row and without decimals', () => {
    expect(find('Total', 'Rs 38,990').price?.value).toBe('38990');
    expect(find(['TOTAL', '38990']).price?.value).toBe('38990');
  });

  it('is the item’s own when more was bought', () => {
    const { name, price } = find(
      ['Screen guard', '499.00'],
      ['Samsung Galaxy A56 5G', '32,999.00'],
      ['Phone cover', '799.00'],
      ['Total', '34,297.00'],
    );
    expect(name?.value).toBe('Samsung Galaxy A56 5G');
    expect(price).toEqual({ value: '32999.00', sure: false });
  });

  it('is not trusted when a rupee sign may be read as a digit', () => {
    expect(findAmounts(line('738,990.00'))[0].sure).toBe(false);
    expect(findAmounts(line('1,38,990.00'))[0].sure).toBe(true);
  });

  it.each(['14%', '06/01/2026', '27AAACV1234F1Z5', '9000000001'])(
    'is not %s',
    (text) => {
      expect(findAmounts(line(text)).some((a) => a.looksLikeMoney)).toBe(false);
    },
  );
});

test.each([
  ['Apple iPhone 17 256GB Black', 'PHONE', 'Apple', undefined],
  ['Nothing Phone (2a) 5G', 'PHONE', 'Nothing', undefined],
  ['LG 260 L Double Door Refrigerator', 'FRIDGE', 'LG', '260'],
  ['Sony Bravia 55" 4K Google TV', 'TV', 'Sony', '55'],
  ['IFB 7 Kg Front Load Washing Machine', 'WASHER', 'IFB', undefined],
  ['Philips Mixer Grinder 750W', 'KITCHEN', 'Philips', undefined],
  ['Daikin 1.5T Inverter Split AC', 'AC', 'Daikin', '1.5'],
  ['Dell Inspiron 15 i5', 'LAPTOP', 'Dell', undefined],
  ['Usha ceiling fan 1200mm', undefined, 'Usha', undefined],
])('recognises %s', (text, category, brand, extra) => {
  const fields = find('Sharma Electronics', text);
  expect(fields.name?.value).toBe(text);
  expect(fields.category?.value).toBe(category);
  expect(fields.brand?.value).toBe(brand);
  expect(fields.extra?.value).toBe(extra);
});

test('an IMEI with a wrong digit is not sure', () => {
  expect(isImei('356938035643809')).toBe(true);
  expect(find('Redmi Note 14 5G', 'IMEI 356938035643808').extra).toEqual({
    value: '356938035643808',
    sure: false,
  });
});

test('a serial number gets capitals', () => {
  expect(find('Serial No: 5CD4210xYz').serialNumber?.value).toBe('5CD4210XYZ');
});

test('the shop is not a heading, an address or the product', () => {
  expect(
    find('TAX INVOICE', 'Sharma Electronics', '12 MG Road, Pune 411001')
      .shopName?.value,
  ).toBe('Sharma Electronics');
  const cutOff = find(['Voltas split AC', '38,990.00'], ['Total', '38,990.00']);
  expect(cutOff.name?.value).toBe('Voltas split AC');
  expect(cutOff.shopName).toBeUndefined();
});

test('rows of a tilted photo stay together', () => {
  // The right end is 60 px lower than the left end.
  const rows = makeRows(
    makeLines([
      {
        text: 'Total',
        score: 1,
        poly: [
          [0, 0],
          [400, 24],
          [398, 54],
          [-2, 30],
        ],
      },
      {
        text: '38,990',
        score: 1,
        poly: [
          [1000, 60],
          [1200, 72],
          [1198, 102],
          [998, 90],
        ],
      },
      {
        text: 'Thank you',
        score: 1,
        poly: [
          [0, 60],
          [400, 84],
          [398, 114],
          [-2, 90],
        ],
      },
    ]),
  );
  expect(rows.map((row) => row.map(({ text }) => text))).toEqual([
    ['Total', '38,990'],
    ['Thank you'],
  ]);
});

describe('asking for a better photo', () => {
  const good = { value: 'x', sure: true };

  it('is not needed for a clear and complete bill', () => {
    const fields = { name: good, price: good };
    expect(judge(fields, 0.97)).toEqual({ fields });
  });

  it('is needed when the text is blurred, and then nothing is certain', () => {
    expect(judge({ name: good, price: good }, 0.85)).toEqual({
      fields: {
        name: { value: 'x', sure: false },
        price: { value: 'x', sure: false },
      },
      problem: { kind: 'blurred' },
    });
    expect(judge({}, averageScore([])).problem).toEqual({ kind: 'blurred' });
  });

  it('is needed when the name or price is missing', () => {
    expect(judge({ shopName: good }, 0.98)).toEqual({
      fields: { shopName: { value: 'x', sure: false } },
      problem: { kind: 'incomplete', missing: ['name', 'price'] },
    });
  });
});
