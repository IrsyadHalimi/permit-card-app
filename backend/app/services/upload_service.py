import io
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

from app.core.config import get_settings

ALLOWED_PHOTO_EXT = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_DOC_EXT = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
MAX_PHOTO_BYTES = 10 * 1024 * 1024
MAX_DOC_BYTES = 15 * 1024 * 1024


async def save_card_photo(upload: UploadFile) -> str:
    """Validate, center-crop to 3:4 passport ratio (450x600), and save employee card photo."""
    filename = upload.filename or "photo.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_PHOTO_EXT:
        raise HTTPException(
            status_code=400,
            detail="Invalid photo format. Please upload JPG, PNG, or WEBP image.",
        )

    raw = await upload.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded photo file is empty.")
    if len(raw) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=400, detail="Photo file exceeds maximum size of 10 MB.")

    try:
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img).convert("RGB")
        # Crisp 3:4 portrait crop for ID / Permit / SIMPER / KIMPER photo frame
        fitted = ImageOps.fit(img, (450, 600), method=Image.Resampling.LANCZOS)
    except Exception:
        raise HTTPException(status_code=400, detail="Unable to read image file. Please upload a valid photo.")

    settings = get_settings()
    photos_dir = settings.upload_path / "photos"
    photos_dir.mkdir(parents=True, exist_ok=True)
    out_name = f"photo_{uuid.uuid4().hex[:12]}.jpg"
    out_path = photos_dir / out_name
    fitted.save(out_path, format="JPEG", quality=92, optimize=True)
    return f"/uploads/photos/{out_name}"


async def save_supporting_doc(upload: UploadFile) -> str:
    filename = upload.filename or "document.pdf"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_DOC_EXT:
        raise HTTPException(
            status_code=400,
            detail="Invalid supporting document format. Allowed: PDF, JPG, PNG, WEBP.",
        )

    raw = await upload.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded document file is empty.")
    if len(raw) > MAX_DOC_BYTES:
        raise HTTPException(status_code=400, detail="Document exceeds maximum size of 15 MB.")

    settings = get_settings()
    docs_dir = settings.upload_path / "docs"
    docs_dir.mkdir(parents=True, exist_ok=True)
    out_name = f"doc_{uuid.uuid4().hex[:12]}{ext}"
    out_path = docs_dir / out_name
    out_path.write_bytes(raw)
    return f"/uploads/docs/{out_name}"
