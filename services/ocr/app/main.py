"""Reads bills for the ClaimVault API. It has no sign-in: keep it private."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Body, FastAPI, HTTPException, Request

from app.extract import Field, extract
from app.reader import BusyError, NotAPhotoError, Reader, open_photo

INDIA = timedelta(hours=5, minutes=30)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    # Loading takes seconds, so it happens once and before the first photo.
    app.state.reader = Reader()
    yield


app = FastAPI(title="ClaimVault OCR", lifespan=lifespan)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# Not async: reading keeps the processor busy, and FastAPI runs a normal
# function in a thread, so /health still answers meanwhile.
@app.post("/read")
def read(
    request: Request,
    photo: Annotated[bytes, Body(media_type="image/jpeg")],
) -> dict[str, dict[str, Field]]:
    try:
        lines = request.app.state.reader.read(open_photo(photo))
    except NotAPhotoError as error:
        raise HTTPException(422, "This is not a photo that can be read") from error
    except BusyError as error:
        raise HTTPException(503, "Too many bills at once") from error
    today = (datetime.now(UTC) + INDIA).date()
    return {"fields": extract(lines, today)}
