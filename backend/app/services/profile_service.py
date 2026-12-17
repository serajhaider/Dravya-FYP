from io import BytesIO
import logging
from pathlib import Path
import uuid

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.user import User

logger = logging.getLogger("dravya.profile")
MAX_IMAGE_PIXELS = 10_000_000


class ProfileService:
    @staticmethod
    async def upload_photo(db: Session, user: User, upload: UploadFile) -> User:
        settings = get_settings()
        max_bytes = settings.MAX_PROFILE_PHOTO_SIZE_MB * 1024 * 1024
        content = await upload.read(max_bytes + 1)
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Choose a profile photo to upload.")
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Profile photo must be smaller than {settings.MAX_PROFILE_PHOTO_SIZE_MB} MB.",
            )

        try:
            with Image.open(BytesIO(content)) as source:
                if source.format not in {"JPEG", "PNG", "WEBP"}:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Profile photos must be JPG, PNG, or WEBP images.",
                    )
                if source.width * source.height > MAX_IMAGE_PIXELS:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail="Profile photo dimensions are too large.",
                    )
                source.verify()
            with Image.open(BytesIO(content)) as source:
                image = ImageOps.exif_transpose(source).convert("RGB")
                image.thumbnail((1024, 1024))
                output = BytesIO()
                image.save(output, format="JPEG", quality=86, optimize=True)
                normalized = output.getvalue()
        except HTTPException:
            raise
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The uploaded profile photo is not a valid image.",
            ) from exc

        user_dir = settings.storage_path / f"user_{user.id}"
        user_dir.mkdir(parents=True, exist_ok=True)
        new_path = user_dir / f"profile_{uuid.uuid4().hex}.jpg"
        previous_path = Path(user.profile_photo_path) if user.profile_photo_path else None
        new_path.write_bytes(normalized)
        try:
            user.profile_photo_path = str(new_path)
            user.profile_photo_mime_type = "image/jpeg"
            db.commit()
            db.refresh(user)
        except Exception:
            db.rollback()
            new_path.unlink(missing_ok=True)
            raise

        if previous_path and previous_path != new_path and previous_path.exists():
            try:
                previous_path.unlink()
            except OSError:
                logger.warning("Could not remove replaced profile image for user %s", user.id)
        return user

    @staticmethod
    def remove_photo(db: Session, user: User) -> User:
        previous_path = Path(user.profile_photo_path) if user.profile_photo_path else None
        user.profile_photo_path = None
        user.profile_photo_mime_type = None
        user.avatar_url = None
        db.commit()
        db.refresh(user)
        if previous_path and previous_path.exists():
            try:
                previous_path.unlink()
            except OSError:
                logger.warning("Could not remove profile image for user %s", user.id)
        return user
