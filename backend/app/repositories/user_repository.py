from typing import Optional

from sqlalchemy.orm import Session

from app.models.user import User, UserAuthIdentity


class UserRepository:
    @staticmethod
    def get_by_email(db: Session, email: str) -> Optional[User]:
        return db.query(User).filter(User.email == email).first()

    @staticmethod
    def get_google_identity(db: Session, subject: str) -> Optional[UserAuthIdentity]:
        return (
            db.query(UserAuthIdentity)
            .filter(
                UserAuthIdentity.provider == "google",
                UserAuthIdentity.provider_subject == subject,
            )
            .first()
        )

    @staticmethod
    def get_user_google_identity(db: Session, user_id: int) -> Optional[UserAuthIdentity]:
        return (
            db.query(UserAuthIdentity)
            .filter(
                UserAuthIdentity.provider == "google",
                UserAuthIdentity.user_id == user_id,
            )
            .first()
        )
