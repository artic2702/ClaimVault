import json
from datetime import date
from pathlib import Path

import pytest

from app.extract import Field, extract, find_amounts, is_imei
from app.lines import Line, make_lines, make_rows

TODAY = date(2026, 12, 25)
FIXTURES = Path(__file__).parent / "fixtures"


def bill(*rows, score=0.99, height=20):
    """Rows of text. A row can be a list of pieces next to each other."""
    lines = []
    for index, row in enumerate(rows):
        for column, text in enumerate([row] if isinstance(row, str) else row):
            left = column * 300
            lines.append(Line(text, score, left, left + 200, index * 40, height))
    return lines


def values(lines):
    return {name: field.value for name, field in extract(lines, TODAY).items()}


# What PaddleOCR really read in photos of three made-up bills. The photos were
# tilted, dark, blurred, sideways or upside down.
EXPECTED = {
    "vijay": {
        "name": "Voltas 1.5 Ton 3 Star Split AC 183V",
        "category": "AC",
        "extra": "1.5",
        "brand": "Voltas",
        "price": "38990.00",
        "purchaseDate": "2026-01-06",
        "shopName": "VIJAY SALES",
        "serialNumber": "4503214A21B00817",
    },
    "croma": {
        "name": "SAMSUNG GALAXY A56 5G",
        "category": "PHONE",
        "extra": "356938035643809",
        "brand": "Samsung",
        "price": "32999.00",
        "purchaseDate": "2026-12-20",
        "shopName": "Croma",
    },
    "online": {
        "name": "HP Pavilion 14 Intel Core i5 Laptop 16GB 512GB SSD",
        "category": "LAPTOP",
        "brand": "HP",
        "price": "62490.00",
        "purchaseDate": "2025-08-15",
        "shopName": "Appario Retail Private Ltd",
        "serialNumber": "5CD4210XYZ",
    },
}


@pytest.mark.parametrize("path", sorted(FIXTURES.glob("*.json")), ids=lambda p: p.stem)
def test_reads_every_detail_of_a_photographed_bill(path):
    result = json.loads(path.read_text(encoding="utf-8"))
    lines = make_lines(result["texts"], result["scores"], result["polygons"])
    assert values(lines) == EXPECTED[path.stem.split("_")[0]]


def test_nothing_is_found_in_an_empty_or_unrelated_photo():
    assert extract([], TODAY) == {}
    assert extract(bill("12", "??"), TODAY) == {}


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Date: 06/01/2026", "2026-01-06"),
        ("Date: 6-1-26", "2026-01-06"),
        ("Date 06.01.2026 18:42", "2026-01-06"),
        ("Dated 06 Jan 2026", "2026-01-06"),
        ("Dated 6th January, 2026", "2026-01-06"),
        ("Date 06-JAN-26", "2026-01-06"),
        ("Date: Jan 6, 2026", "2026-01-06"),
        ("Date 2026-01-06", "2026-01-06"),
        ("Date: 06/01/202618:42", "2026-01-06"),
    ],
)
def test_date_formats(text, expected):
    assert values(bill(text))["purchaseDate"] == expected


@pytest.mark.parametrize("text", ["Date 31/02/2026", "Date 26/12/2026", "Date 01/01/1990", "Ph 022-5550-0100"])  # fmt: skip
def test_impossible_and_future_dates_are_left_out(text):
    assert "purchaseDate" not in values(bill(text))


def test_the_bill_date_wins_over_other_dates():
    lines = bill("Order Date: 14.08.2025", ["Invoice Date", "15.08.2025"], "Due Date: 20.09.2025")
    assert extract(lines, TODAY)["purchaseDate"] == Field("2025-08-15", True)


def test_a_date_is_not_sure_when_it_is_hard_to_read_or_has_a_rival():
    assert not extract(bill("Date 06/01/2026", score=0.7), TODAY)["purchaseDate"].sure
    assert not extract(bill("06/01/2026", "07/01/2026"), TODAY)["purchaseDate"].sure
    assert not extract(bill("Warranty valid till 06/01/2026"), TODAY)["purchaseDate"].sure


def test_grand_total_wins_over_tax_and_subtotal():
    lines = bill(
        "Voltas split AC",
        ["Sub Total", "40,000.00"],
        ["CGST", "5,000.00"],
        ["Grand Total", "₹45,000.00"],
        ["Total Tax", "9,000.00"],
        ["Cash", "50,000.00"],
        ["Balance", "5,000.00"],
    )
    assert extract(lines, TODAY)["price"] == Field("45000.00", True)


def test_total_on_the_next_row_and_without_decimals():
    assert values(bill("Total", "Rs 38,990"))["price"] == "38990"
    assert values(bill(["TOTAL", "38990"]))["price"] == "38990"


def test_price_is_the_items_own_when_more_was_bought():
    lines = bill(
        ["Screen guard", "499.00"],
        ["Samsung Galaxy A56 5G", "32,999.00"],
        ["Phone cover", "799.00"],
        ["Total", "34,297.00"],
    )
    found = extract(lines, TODAY)
    assert found["name"].value == "Samsung Galaxy A56 5G"
    assert found["price"] == Field("32999.00", False)


def test_a_rupee_sign_read_as_a_digit_is_not_trusted():
    line = Line("738,990.00", 0.99, 0, 1, 0, 1)
    assert [amount.sure for amount in find_amounts(line)] == [False]
    line = Line("1,38,990.00", 0.99, 0, 1, 0, 1)
    assert [amount.sure for amount in find_amounts(line)] == [True]


def test_numbers_that_are_not_prices():
    for text in ["14%", "06/01/2026", "27AAACV1234F1Z5", "9000000001"]:
        found = find_amounts(Line(text, 0.99, 0, 1, 0, 1))
        assert not any(amount.looks_like_money for amount in found), text


def test_imei_with_a_wrong_digit_is_not_sure():
    assert is_imei("356938035643809")
    found = extract(bill("Redmi Note 14 5G", "IMEI 356938035643808"), TODAY)
    assert found["extra"] == Field("356938035643808", False)


@pytest.mark.parametrize(
    ("text", "category", "brand", "extra"),
    [
        ("Apple iPhone 17 256GB Black", "PHONE", "Apple", None),
        ("Nothing Phone (2a) 5G", "PHONE", "Nothing", None),
        ("LG 260 L Double Door Refrigerator", "FRIDGE", "LG", "260"),
        ('Sony Bravia 55" 4K Google TV', "TV", "Sony", "55"),
        ("IFB 7 Kg Front Load Washing Machine", "WASHER", "IFB", None),
        ("Philips Mixer Grinder 750W", "KITCHEN", "Philips", None),
        ("Daikin 1.5T Inverter Split AC", "AC", "Daikin", "1.5"),
        ("Dell Inspiron 15 i5", "LAPTOP", "Dell", None),
        ("Usha ceiling fan 1200mm", None, "Usha", None),
    ],
)
def test_products(text, category, brand, extra):
    found = values(bill("Sharma Electronics", text))
    assert found["name"] == text
    assert (found.get("category"), found.get("brand"), found.get("extra")) == (category, brand, extra)


def test_shop_is_not_a_heading_or_an_address():
    lines = bill("TAX INVOICE", "Sharma Electronics", "12 MG Road, Pune 411001")
    assert values(lines)["shopName"] == "Sharma Electronics"


def test_the_product_is_not_the_shop_when_the_shop_is_cut_off():
    found = values(bill(["Voltas split AC", "38,990.00"], ["Total", "38,990.00"]))
    assert found["name"] == "Voltas split AC"
    assert "shopName" not in found


def test_rows_of_a_tilted_photo_stay_together():
    # The right end is 60 px lower than the left end.
    polygons = [
        [(0, 0), (400, 24), (398, 54), (-2, 30)],
        [(1000, 60), (1200, 72), (1198, 102), (998, 90)],
        [(0, 60), (400, 84), (398, 114), (-2, 90)],
    ]
    rows = make_rows(make_lines(["Total", "38,990", "Thank you"], [1, 1, 1], polygons))
    assert [[line.text for line in row] for row in rows] == [["Total", "38,990"], ["Thank you"]]
