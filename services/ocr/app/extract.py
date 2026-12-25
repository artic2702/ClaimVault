"""Finds the details of the item in the text of an Indian bill.

These are rules, not a trained model: they can be read, tested and corrected,
and they never invent a value that isn't on the bill. Anything doubtful is
marked as not sure, so that the user is asked to check it.
"""

import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import date
from itertools import takewhile

from app.lines import Line, make_rows

SURE_SCORE = 0.9


@dataclass(frozen=True)
class Field:
    value: str
    sure: bool


Row = list[Line]

# --- Words ------------------------------------------------------------------


def words(*alternatives: str) -> re.Pattern[str]:
    return re.compile(rf"\b(?:{'|'.join(alternatives)})\b", re.IGNORECASE)


BRANDS = [
    "Acer", "Apple", "Asus", "Bajaj", "Bosch", "Blue Star", "Boat", "Butterfly",
    "Canon", "Carrier", "Crompton", "Daikin", "Dell", "Elica", "Faber",
    "Godrej", "Google", "Haier", "Havells", "Hisense", "Hitachi", "Honor", "HP",
    "IFB", "Infinix", "iQOO", "JBL", "Kent", "Lava", "Lenovo", "LG", "Livpure",
    "Lloyd", "Mitsubishi", "Morphy Richards", "Motorola", "MSI", "Nikon",
    "Nokia", "Nothing", "OnePlus", "Onida", "Oppo", "Orient", "Panasonic",
    "Philips", "Pigeon", "Poco", "Preethi", "Prestige", "Realme", "Redmi",
    "Samsung", "Sony", "TCL", "Tecno", "Toshiba", "Usha", "V-Guard", "Vivo",
    "Voltas", "Vu", "Whirlpool", "Wonderchef", "Xiaomi",
]  # fmt: skip
BRAND = words(*(re.escape(brand) for brand in BRANDS))
BRAND_NAMES = {brand.lower(): brand for brand in BRANDS}
"""Products whose bills often leave out the brand."""
BRAND_OF_PRODUCT = [
    (words("iphone", "ipad", "macbook", "airpods"), "Apple"),
    (words("galaxy"), "Samsung"),
    (words("bravia"), "Sony"),
]

# The first match wins. The names are those of the API.
CATEGORIES = [
    ("WASHER", words("washing machine", "washer", "front load", "top load")),
    ("FRIDGE", words("refrigerator", "fridge", "freezer")),
    ("TV", words("tv", "television", "bravia")),
    ("LAPTOP", words("laptop", "notebook", "macbook", "thinkpad", "ideapad",
                     "vivobook", "inspiron", "pavilion", "chromebook")),
    ("KITCHEN", words("mixer", "grinder", "microwave", "oven", "cooker",
                      "induction", "kettle", "toaster", "juicer", "blender",
                      "chimney", "dishwasher", "air fryer", "water purifier")),
    ("PHONE", words("iphone", "smart ?phone", "mobile phone", "5g", "4g",
                    r"galaxy [asmzf]\d+", r"redmi (?:note )?\d+")),
    ("AC", words("ac", "a/c", "air ?conditioner")),
]  # fmt: skip

ACCESSORY = words(
    "guard", "cover", "case", "cable", "charger", "adapter", "stabili[sz]er",
    "installation", "extended", "insurance", "protection", "stand", "bag",
    "exchange", "delivery", "shipping",
)  # fmt: skip
NOT_A_PRODUCT = words(
    "gstin?", "invoice", "bill", "date", "customer",
    r"(?:mobile|phone|mob|ph|tel)\s*(?:no|number)?\s*[.:]", "address", "email", "hsn", "qty", "rupees", "goods", "thank", "terms",
    "road", "nagar", "order", "payment", "upi", "cash", "card", "imei", "serial",
    "signature", "warranty", "state code", "place of supply",
)  # fmt: skip
NOT_A_SHOP = words(
    "tax", "invoice", "bill", "receipt", "cash", "memo", "gstin?", "original",
    "duplicate", "copy", "recipient", "ph", "phone", "mob", "mobile", "tel",
    "road", "rd", "street", "nagar", "shop no", "floor", "email", "www", "date",
    "customer", "welcome", "cin", "pan", r"\d{6}",
)  # fmt: skip

TOTAL_FINAL = re.compile(
    r"grand\s*total|net\s*(?:amount|payable|total)|(?:amount|total)\s*payable"
    r"|(?:invoice|bill)\s*(?:total|value|amount)|total\s*(?:invoice|bill|amount)",
    re.IGNORECASE,
)
TOTAL = re.compile(r"\btotal\b", re.IGNORECASE)
TABLE_HEADER = re.compile(r"description|particulars|product|item\s*name", re.IGNORECASE)
NOT_THE_TOTAL = re.compile(
    r"sub\s*-?\s*total|taxable|[csi]gst|\btax\b|discount|saving|\bqty\b|quantity"
    r"|\bitems\b|round|balance|change",
    re.IGNORECASE,
)

# --- Dates ------------------------------------------------------------------

MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
MONTH = rf"({'|'.join(MONTHS)})[a-z]*"
YEAR = r"((?:19|20)\d{2}|\d{2})(?=\d{1,2}:\d{2}|\D|$)"
SEPARATOR = r"\s?[-/.]\s?"
DATES = [
    ("dmy", re.compile(rf"(?<!\d)(\d{{1,2}}){SEPARATOR}(\d{{1,2}}){SEPARATOR}{YEAR}")),
    ("ymd", re.compile(r"(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)")),
    ("dmy", re.compile(rf"(?<!\d)(\d{{1,2}})(?:st|nd|rd|th)?[\s,./-]*{MONTH}[\s,./'-]*{YEAR}", re.I)),
    ("mdy", re.compile(rf"\b{MONTH}\s*(\d{{1,2}})(?:st|nd|rd|th)?[\s,]+{YEAR}", re.I)),
]  # fmt: skip
BILL_DATE = re.compile(r"invoice|bill|\binv\b|dated", re.IGNORECASE)
OTHER_DATE = re.compile(
    r"due|exp|valid|mfg|manufactur|birth|dob|return|deliver|ship|warranty|ack",
    re.IGNORECASE,
)


def find_dates(text: str, today: date) -> Iterator[tuple[int, date]]:
    for order, pattern in DATES:
        for match in pattern.finditer(text):
            parts = dict(zip(order, match.groups(), strict=True))
            month = parts["m"].lower()[:3]
            year = int(parts["y"])
            try:
                found = date(
                    year if year > 99 else 2000 + year,
                    MONTHS.index(month) + 1 if month in MONTHS else int(month),
                    int(parts["d"]),
                )
            except ValueError:
                continue
            if date(2000, 1, 1) <= found <= today:
                yield match.start(), found


def find_purchase_date(rows: list[Row], today: date) -> Field | None:
    found: list[tuple[int, date, float]] = []
    for row in rows:
        before = ""
        for line in row:
            for start, value in find_dates(line.text, today):
                label = line.text[:start] or before
                rank = 1
                if OTHER_DATE.search(label):
                    rank = 0
                elif BILL_DATE.search(label):
                    rank = 3
                elif re.search(r"\bdate\b|\bdt\b", label, re.IGNORECASE):
                    rank = 1 if re.search("order", label, re.IGNORECASE) else 2
                found.append((rank, value, line.score))
            before = line.text
    if not found:
        return None
    rank, value, score = max(found, key=lambda entry: entry[0])
    rivals = {other for other_rank, other, _ in found if other_rank == rank}
    return Field(value.isoformat(), score >= SURE_SCORE and rank > 0 and len(rivals) == 1)


# --- Amounts ----------------------------------------------------------------

AMOUNT = re.compile(r"(?<![\d.,/-])(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d{2})?(?![\d%/-]|[.,]\d)")
INDIAN_COMMAS = re.compile(r"\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}")


@dataclass(frozen=True)
class Amount:
    value: str
    sure: bool
    looks_like_money: bool

    @property
    def number(self) -> float:
        return float(self.value)


def find_amounts(line: Line) -> list[Amount]:
    text = re.sub(r"(?<=\d),\s+(?=\d)", ",", line.text)
    amounts = []
    for match in AMOUNT.finditer(text):
        whole, cents = match.groups()
        if len(whole.replace(",", "")) > 8:
            continue
        # 738,990 is not how India writes seven lakh. More likely the reader
        # took a rupee sign for a 7.
        odd_commas = "," in whole and not INDIAN_COMMAS.fullmatch(whole)
        amounts.append(
            Amount(
                value=whole.replace(",", "") + (cents or ""),
                sure=line.score >= SURE_SCORE and not odd_commas,
                looks_like_money=bool(cents or "," in whole),
            )
        )
    return amounts


def last_amount(row: Row, money_only: bool = True) -> Amount | None:
    amounts = [
        amount
        for line in row
        for amount in find_amounts(line)
        if amount.looks_like_money or not money_only
    ]
    return amounts[-1] if amounts else None


def text_of(row: Iterable[Line]) -> str:
    return "  ".join(line.text for line in row)


def is_table_header(text: str) -> bool:
    """Such as "Description  Qty  Total", which is not the end of the list."""
    return bool(TABLE_HEADER.search(text)) and not re.search(r"\d{2}", text)


def ends_the_list(row: Row) -> bool:
    text = text_of(row)
    if is_table_header(text):
        return False
    return bool(TOTAL.search(text) or NOT_THE_TOTAL.search(text) and last_amount(row))


def find_total(rows: list[Row]) -> Amount | None:
    best: tuple[int, float, Amount] | None = None
    for index, row in enumerate(rows):
        text = text_of(row)
        if NOT_THE_TOTAL.search(text) or is_table_header(text):
            continue
        rank = 2 if TOTAL_FINAL.search(text) else 1 if TOTAL.search(text) else 0
        if rank == 0:
            continue
        amount = last_amount(row, money_only=False)
        if amount is None and index + 1 < len(rows):
            amount = last_amount(rows[index + 1])
        if amount and (best is None or (rank, amount.number) > best[:2]):
            best = (rank, amount.number, amount)
    return best[2] if best else None


def find_price(rows: list[Row], product: int | None) -> Field | None:
    """The total, or the item's own amount when several things were bought."""
    total = find_total(rows)
    if product is not None:
        amounts = []
        for row in rows[product:]:
            if ends_the_list(row):
                break
            if amount := last_amount(row):
                amounts.append(amount)
        if len(amounts) > 1:
            return Field(amounts[0].value, False)
    if total:
        return Field(total.value, total.sure and product is not None)
    amounts = [amount for row in rows if (amount := last_amount(row))]
    if not amounts:
        return None
    return Field(max(amounts, key=lambda amount: amount.number).value, False)


# --- Shop, product and numbers ----------------------------------------------


def find_shop(rows: list[Row]) -> tuple[Field, int] | None:
    for index, row in enumerate(rows):
        match = re.search(r"\bsold\s*by\s*[:\-]?\s*(.*)", text_of(row), re.IGNORECASE)
        if match:
            line = next(line for line in row if re.search(r"sold\s*by", line.text, re.I))
            name = re.sub(r"^.*?sold\s*by\s*[:\-]?\s*", "", line.text, flags=re.I)
            if not name and index + 1 < len(rows):
                line = rows[index + 1][0]
                name = line.text
            if len(name) > 2:
                return Field(name, line.score >= SURE_SCORE), index

    # Otherwise the largest text at the top, such as the name on a shop's sign.
    top = list(takewhile(lambda row: not ends_the_list(row), rows[:6]))
    candidates = [
        (index, line)
        for index, row in enumerate(top)
        if not last_amount(row)
        for line in row
        if len(re.findall(r"[^\W\d_]", line.text)) >= 3
        and not NOT_A_SHOP.search(line.text)
        # The product, when the photo leaves out the name of the shop.
        and not (find_brand(line.text) and find_category(line.text))
        and not any(find_amounts(line))
    ]
    if not candidates:
        return None
    # Slightly larger is not larger: then the first one is the name.
    tallest = max(line.height for _, line in candidates)
    index, line = next(c for c in candidates if c[1].height >= 0.85 * tallest)
    return Field(line.text, line.score >= SURE_SCORE and index <= 2), index


def find_brand(text: str) -> str | None:
    if match := BRAND.search(text):
        return BRAND_NAMES[match.group().lower()]
    return next((name for pattern, name in BRAND_OF_PRODUCT if pattern.search(text)), None)


def find_category(text: str) -> str | None:
    return next((name for name, pattern in CATEGORIES if pattern.search(text)), None)


def find_product(rows: list[Row], start: int) -> tuple[Line, int, bool] | None:
    """The line that names the item, its row, and whether it is a clear match."""
    best: tuple[int, Line, int] | None = None
    after_header = False
    for index in range(start, len(rows)):
        if ends_the_list(rows[index]):
            break
        for line in rows[index]:
            if len(re.findall(r"[^\W\d_]", line.text)) < 3:
                continue
            points = 3 * bool(find_brand(line.text)) + 3 * bool(find_category(line.text))
            if ACCESSORY.search(line.text):
                points -= 4
            if NOT_A_PRODUCT.search(line.text):
                points -= 4
            elif after_header:
                points += 1
            if points > 0 and (best is None or points > best[0]):
                best = (points, line, index)
        if is_table_header(text_of(rows[index])):
            after_header = True
    if best is None:
        return None
    points, line, index = best
    return line, index, points >= 3


def clean_name(text: str) -> str:
    text = re.sub(r"^\d{1,2}[.)]?\s+(?=[^\W\d_])", "", text)
    # An amount that was read as part of the same line.
    text = re.sub(r"\s+(?:₹|rs\.?|inr)?\s*\d[\d,]*\.\d{2}$", "", text, flags=re.IGNORECASE)
    return text.strip(" -:,.|")[:150]


SERIAL = re.compile(
    r"(?:\bserial(?:\s*(?:no|number|num))?|\bs[rl]?\.?\s*/?\s*(?:no|n)\b)[\s.:#-]*"
    r"([A-Z0-9][A-Z0-9/-]{5,29})\b",
    re.IGNORECASE,
)


def find_serial(rows: list[Row]) -> Field | None:
    for row in rows:
        for match in SERIAL.finditer(text_of(row)):
            value = match.group(1)
            if sum(char.isdigit() for char in value) >= 3:
                return Field(value, min(line.score for line in row) >= SURE_SCORE)
    return None


def is_imei(digits: str) -> bool:
    """The last digit is a checksum (Luhn), so a misread digit shows."""
    doubled = [int(d) * (1 + i % 2) for i, d in enumerate(digits)]
    return sum(d - 9 if d > 9 else d for d in doubled) % 10 == 0


def find_imei(rows: list[Row]) -> Field | None:
    for row in rows:
        match = re.search(r"(?<!\d)(\d{15})(?!\d)", text_of(row))
        if match and (is_imei(match[1]) or re.search("imei", text_of(row), re.IGNORECASE)):
            return Field(match[1], is_imei(match[1]))
    return None


SIZES = {
    "AC": (re.compile(r"(?<![\d.])(\d(?:\.\d{1,2})?)\s*(?:tons?|tr?)\b", re.I), 0.5, 10),
    "FRIDGE": (re.compile(r"(?<!\d)(\d{2,4})\s*(?:l|ltrs?|lit(?:re|er)s?)\b", re.I), 30, 2000),
    "TV": (re.compile(r"(?<![\d.])(\d{2,3})\s*(?:inch(?:es)?\b|in\b|[\"”])", re.I), 10, 200),
}


def find_size(category: str, text: str) -> str | None:
    if category not in SIZES:
        return None
    pattern, low, high = SIZES[category]
    match = pattern.search(text)
    return f"{float(match[1]):g}" if match and low <= float(match[1]) <= high else None


# --- Everything together ----------------------------------------------------


def extract(lines: list[Line], today: date) -> dict[str, Field]:
    """The details that were found, named as in the API's items."""
    rows = make_rows(lines)
    fields: dict[str, Field | None] = {}

    shop = find_shop(rows)
    product = find_product(rows, shop[1] + 1 if shop else 0)
    imei = find_imei(rows)

    fields["purchaseDate"] = find_purchase_date(rows, today)
    fields["price"] = find_price(rows, product[1] if product else None)
    fields["shopName"] = shop and shop[0]
    fields["serialNumber"] = find_serial(rows)

    category = "PHONE" if imei else None
    if product:
        line, _, is_clear = product
        sure = line.score >= SURE_SCORE
        fields["name"] = Field(clean_name(line.text), sure and is_clear)
        if brand := find_brand(line.text):
            fields["brand"] = Field(brand, sure)
        category = category or find_category(line.text)
        if category and (size := find_size(category, line.text)):
            fields["extra"] = Field(size, sure)
    if category:
        fields["category"] = Field(category, True)
    if imei:
        fields["extra"] = imei

    return {name: field for name, field in fields.items() if field}
