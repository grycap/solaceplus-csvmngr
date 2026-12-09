import smtplib
from email.message import EmailMessage
from app.config import settings


def send_status_change_notification(
    submission_id: str,
    file_name: str,
    new_status: str,
    comment: str | None,
    holder_email: str,
    manager_emails: list[str],
) -> None:
    recipients = sorted(set([holder_email] + manager_emails))
    if not recipients:
        return

    msg = EmailMessage()
    msg["Subject"] = f"[CSV Validator] Submission {submission_id[:8]} is now '{new_status}'"
    msg["From"] = settings.SMTP_FROM
    msg["To"] = ", ".join(recipients)

    body = (
        f"Hello,\n\n"
        f"Submission ID: {submission_id}\n"
        f"CSV File: {file_name}\n"
        f"New Status: {new_status}\n"
        f"Comment: {comment or 'No comment provided.'}\n\n"
        f"Please log in to the CSV Validation Portal for details.\n"
    )
    msg.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
        server.send_message(msg)