import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    String,
    Integer,
    Text,
    DateTime,
    ForeignKey,
    Enum as SqlEnum,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database import Base


class SubmissionStatusEnum(str, enum.Enum):
    SUBMITTED = "Submitted"
    UNDER_REVIEW = "Under review"
    APPROVED = "Approved"
    CHANGES_NEEDED = "Changes needed"


class UserRoleEnum(str, enum.Enum):
    DATA_HOLDER = "Data Holder"
    DATA_MANAGER = "Data Manager"


class Institution(Base):
    __tablename__ = "institutions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, nullable=False)
    country = Column(String(100), nullable=False)

    users = relationship("User", back_populates="institution")


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True)
    name = Column(String(100), nullable=False)
    surname = Column(String(100), nullable=False)
    role = Column(String(50), nullable=False)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    email = Column(String(255), unique=True, nullable=False)

    institution = relationship("Institution", back_populates="users")
    submissions = relationship("Submission", back_populates="user")


class FileRecord(Base):
    __tablename__ = "files"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    version = Column(Integer, nullable=False, default=1)
    uploaded_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at = Column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    submission = relationship("Submission", back_populates="file", uselist=False)


class Submission(Base):
    __tablename__ = "submissions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    file_id = Column(
        UUID(as_uuid=True), ForeignKey("files.id"), unique=True, nullable=False
    )
    created_at = Column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    user = relationship("User", back_populates="submissions")
    file = relationship("FileRecord", back_populates="submission")
    status_events = relationship(
        "StatusEvent",
        back_populates="submission",
        cascade="all, delete-orphan",
        order_by="StatusEvent.created_at.asc(), StatusEvent.id.asc()",
    )


class StatusEvent(Base):
    __tablename__ = "status_events"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(
        UUID(as_uuid=True),
        ForeignKey("submissions.id", ondelete="CASCADE"),
        nullable=False,
    )
    status = Column(
        SqlEnum(
            SubmissionStatusEnum,
            name="submission_status",
            values_callable=lambda obj: [e.value for e in obj],
            create_type=False,
        ),
        nullable=False,
    )
    comment = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    submission = relationship("Submission", back_populates="status_events")