import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

// Served by us: the library would fetch it from another company's server.
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) =>
      path.endsWith('.wasm')
        ? new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href
        : prefix + path,
  },
});

/** The number on every box of the same product, for the till of a shop. */
const PRODUCT_CODES = ['EAN13', 'EAN8', 'UPCA', 'UPCE'];

export type BarcodeResult =
  | { kind: 'imei' | 'serial'; value: string }
  /** Only the code of the product, which is the same on every box. */
  | { kind: 'product' }
  /** Several, and we can't know which one is right. */
  | { kind: 'several' }
  | { kind: 'none' };

/** The last digit is a checksum, as in the OCR service. */
export function isImei(text: string): boolean {
  if (!/^\d{15}$/.test(text)) return false;
  const sum = [...text].reduce((total, digit, i) => {
    const value = Number(digit) * (1 + (i % 2));
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

export function chooseCode(
  codes: { text: string; format: string }[],
): BarcodeResult {
  const values = new Set(
    codes
      .filter(({ format }) => !PRODUCT_CODES.includes(format))
      .map(({ text }) => text.trim().replace(/^S\/?N\s*:?\s*/i, ''))
      // Not a web address in a QR code, or a weight.
      .filter((text) => /^(?=.*\d)[A-Z\d][A-Z\d./-]{4,49}$/i.test(text)),
  );
  if (values.size === 1) {
    const [value] = values;
    return { kind: isImei(value) ? 'imei' : 'serial', value };
  }
  if (values.size > 1) return { kind: 'several' };
  return codes.some(({ format }) => PRODUCT_CODES.includes(format))
    ? { kind: 'product' }
    : { kind: 'none' };
}

export async function readCode(
  picture: Blob | ImageData,
): Promise<BarcodeResult> {
  const codes = await readBarcodes(picture, {
    formats: [
      'Code128',
      'Code39',
      'Code93',
      'ITF',
      'DataMatrix',
      'QRCode',
      'EAN13',
      'EAN8',
      'UPCA',
      'UPCE',
    ],
    maxNumberOfSymbols: 10,
  });
  return chooseCode(codes.filter(({ isValid }) => isValid));
}
