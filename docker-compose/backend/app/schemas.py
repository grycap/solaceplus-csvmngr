from datetime import datetime
from uuid import UUID
from pydantic import BaseModel, EmailStr, ConfigDict
from app.models import SubmissionStatusEnum, UserRoleEnum


class InstitutionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    country: str


class RegisterRequest(BaseModel):
    name: str
    surname: str
    email: EmailStr
    password: str
    institution_id: int
    role: UserRoleEnum = UserRoleEnum.DATA_HOLDER


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class LogoutRequest(BaseModel):
    refresh_token: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    surname: str
    email: str
    role: str
    institution_id: int


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    expires_in: int
    user: UserOut


class FileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    version: int
    created_at: datetime


class StatusEventCreate(BaseModel):
    status: SubmissionStatusEnum
    comment: str | None = None


class StatusEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    submission_id: UUID
    status: SubmissionStatusEnum
    comment: str | None
    created_at: datetime


class SubmissionCreate(BaseModel):
    file_id: UUID
    comment: str | None = None


class SubmissionSummaryOut(BaseModel):
    id: UUID
    user_id: UUID
    user_full_name: str
    user_email: str
    institution_name: str
    file_id: UUID
    file_name: str
    file_version: int
    latest_status: SubmissionStatusEnum
    latest_status_timestamp: datetime
    latest_comment: str | None
    created_at: datetime


class SubmissionDetailOut(SubmissionSummaryOut):
    status_history: list[StatusEventOut]