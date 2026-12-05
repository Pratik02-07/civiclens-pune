import base64
import binascii
from io import BytesIO
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from PIL import Image
from pydantic import BaseModel, Field


class Photo(BaseModel):
    jpeg: str = Field(min_length=4, max_length=2_000_000)
    consent: Literal[True]


class Recheck(BaseModel):
    request_id: UUID
    kind: Literal["Still present", "Partly fixed", "Looks fixed"]
    photo: Photo


def clean_jpeg(encoded: str) -> bytes:
    try:
        payload = base64.b64decode(encoded, validate=True)
        with Image.open(BytesIO(payload), formats=["JPEG"]) as source:
            if max(source.size) > 1280:
                raise ValueError("Image dimensions exceed preview limits")
            output = BytesIO()
            source.convert("RGB").save(output, format="JPEG", quality=88)
            return output.getvalue()
    except (ValueError, OSError, binascii.Error, Image.DecompressionBombError) as exc:
        raise HTTPException(422,"Use a JPEG from the photo preview.") from exc
