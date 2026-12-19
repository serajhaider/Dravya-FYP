from email.message import EmailMessage
from email.utils import parseaddr
import smtplib
import ssl
from urllib.parse import quote

from fastapi import HTTPException, status

from app.core.config import get_settings


class EmailService:
    @staticmethod
    def _send(recipient: str, subject: str, body: str) -> None:
        settings = get_settings()
        sender_address = parseaddr(settings.SMTP_FROM or "")[1]
        sender_domain = sender_address.rpartition("@")[2].lower()
        if not settings.SMTP_HOST or not sender_address or sender_domain.endswith(".local"):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Email delivery is not configured. Contact the administrator.",
            )

        message = EmailMessage()
        message["Subject"] = subject
        message["From"] = settings.SMTP_FROM
        message["To"] = recipient
        message.set_content(body)

        try:
            if settings.SMTP_USE_SSL:
                with smtplib.SMTP_SSL(
                    settings.SMTP_HOST,
                    settings.SMTP_PORT,
                    timeout=15,
                    context=ssl.create_default_context(),
                ) as server:
                    EmailService._deliver(server, settings, message)
            else:
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
                    if settings.SMTP_USE_STARTTLS or settings.SMTP_PORT == 587:
                        server.starttls(context=ssl.create_default_context())
                    EmailService._deliver(server, settings, message)
        except (OSError, smtplib.SMTPException) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Email could not be delivered. Please try again later.",
            ) from exc

    @staticmethod
    def _deliver(server, settings, message: EmailMessage) -> None:
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(message)

    @staticmethod
    def send_otp(recipient: str, name: str, otp_code: str, language: str = "en") -> None:
        if language == "ne":
            body = (
                f"नमस्ते {name},\n\nतपाईंको द्रव्य इमेल प्रमाणीकरण कोड {otp_code} हो। "
                "यो १० मिनेटमा म्याद सकिन्छ।\n\n"
                "यदि तपाईंले यो अनुरोध गर्नुभएको होइन भने, यो इमेल बेवास्ता गर्नुहोस्।"
            )
        else:
            body = (
                f"Hello {name},\n\nYour Dravya email verification code is {otp_code}. "
                "It expires in 10 minutes.\n\n"
                "If you did not request this, ignore this email."
            )
        EmailService._send(
            recipient,
            "Dravya email verification code",
            body,
        )

    @staticmethod
    def send_password_reset(recipient: str, reset_token: str) -> None:
        settings = get_settings()
        reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={quote(reset_token)}"
        EmailService._send(
            recipient,
            "Reset your Dravya password",
            f"Use this link within 45 minutes to choose a new password:\n{reset_url}\n\n"
            "If you did not request this, ignore this email.",
        )

    @staticmethod
    def send_email_change(recipient: str, confirmation_token: str) -> None:
        settings = get_settings()
        confirm_url = (
            f"{settings.FRONTEND_URL.rstrip('/')}/settings?email_change_token="
            f"{quote(confirmation_token)}"
        )
        EmailService._send(
            recipient,
            "Confirm your Dravya email address",
            f"Confirm this email address for your Dravya account within 30 minutes:\n{confirm_url}\n\n"
            "If you did not request this change, ignore this email.",
        )
