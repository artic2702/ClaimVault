"""Reads the text in a photo with PaddleOCR."""

from io import BytesIO
from threading import Lock

import cv2
import numpy as np
from paddleocr import PaddleOCR
from PIL import Image

from app.lines import Line, make_lines

# A small file can hold a huge picture that would fill the memory.
MAX_PIXELS = 40_000_000
# Someone is waiting. After this long it is quicker to type the details.
MAX_WAIT_SECONDS = 15


class NotAPhotoError(Exception):
    pass


class BusyError(Exception):
    pass


def open_photo(data: bytes) -> np.ndarray:
    try:
        # This reads only the size, not the whole picture.
        with Image.open(BytesIO(data), formats=["JPEG"]) as image:
            width, height = image.size
    except (OSError, Image.DecompressionBombError) as error:
        raise NotAPhotoError from error
    if width * height > MAX_PIXELS:
        raise NotAPhotoError
    photo = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if photo is None:
        raise NotAPhotoError
    return photo


class Reader:
    def __init__(self) -> None:
        self._ocr = PaddleOCR(
            # The English-only model reads the rupee sign as a 7, which turns
            # ₹38,990 into 738,990. This one knows the sign.
            text_detection_model_name="PP-OCRv6_small_det",
            text_recognition_model_name="PP-OCRv6_small_rec",
            # Turns photos that were taken sideways or upside down.
            use_doc_orientation_classify=True,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            text_det_limit_side_len=1280,
            text_det_limit_type="max",
            device="cpu",
            cpu_threads=4,
            # Faster in theory, but PaddlePaddle 3.3 crashes with it.
            enable_mkldnn=False,
        )
        # PaddleOCR does not promise that two threads can use one model.
        self._lock = Lock()

    def read(self, photo: np.ndarray) -> list[Line]:
        if not self._lock.acquire(timeout=MAX_WAIT_SECONDS):
            raise BusyError
        try:
            [result] = self._ocr.predict(photo)
        finally:
            self._lock.release()
        return make_lines(
            result["rec_texts"], result["rec_scores"], result["rec_polys"]
        )
