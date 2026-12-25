from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import reader
from app.main import app

BILL = (Path(__file__).parent / "fixtures" / "bill.jpg").read_bytes()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as client:
        yield client


def send(client, data):
    return client.post("/read", content=data, headers={"Content-Type": "image/jpeg"})


def jpeg(image):
    return cv2.imencode(".jpg", image)[1].tobytes()


def test_reads_a_real_photo(client):
    response = send(client, BILL)
    assert response.status_code == 200
    fields = response.json()["fields"]
    assert fields["name"] == {"value": "Voltas 1.5 Ton 3 Star Split AC 183V", "sure": True}
    assert fields["price"] == {"value": "38990.00", "sure": True}
    assert fields["purchaseDate"] == {"value": "2026-01-06", "sure": True}


def test_a_photo_without_text_gives_no_fields(client):
    response = send(client, jpeg(np.full((800, 600, 3), 200, np.uint8)))
    assert response.status_code == 200
    assert response.json() == {"fields": {}}


@pytest.mark.parametrize("data", [b"", b"hello", BILL[:300], b"\x89PNG\r\n\x1a\n"])
def test_refuses_files_that_are_not_photos(client, data):
    assert send(client, data).status_code == 422


def test_refuses_a_huge_picture_in_a_small_file(client, monkeypatch):
    monkeypatch.setattr(reader, "MAX_PIXELS", 1000)
    assert send(client, jpeg(np.zeros((40, 40, 3), np.uint8))).status_code == 422


def test_says_so_when_it_is_busy(client, monkeypatch):
    monkeypatch.setattr(reader, "MAX_WAIT_SECONDS", 0.01)
    with app.state.reader._lock:
        assert send(client, BILL).status_code == 503
        assert client.get("/health").status_code == 200
