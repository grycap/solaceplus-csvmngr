from contextlib import asynccontextmanager
from uuid import UUID
from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Query,
    BackgroundTasks,
    Response,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.database import get_db, init_db
from app.models import (
    Institution,
    User,
    FileRecord,
    Submission,
    StatusEvent,
    SubmissionStatusEnum,
    UserRoleEnum,
)
from app.schemas import (
    InstitutionOut,
    RegisterRequest,
    LoginRequest,
    LogoutRequest,
    TokenResponse,
    UserOut,
    FileOut,
    SubmissionCreate,
    SubmissionSummaryOut,
    SubmissionDetailOut,
    StatusEventCreate,
    StatusEventOut,
)
from app.keycloak_service import (
    create_keycloak_user,
    delete_keycloak_user,
    keycloak_login,
    keycloak_logout,
    get_current_user,
    require_role,
)
from app.email_service import send_status_change_notification


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="CSV Validation Service", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://node-demo.imaging.i3m.upv.es", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Helper: Latest Status Subquery & Notification Trigger
# ---------------------------------------------------------------------------
def _latest_status_subquery(db: Session):
    return (
        db.query(
            StatusEvent.submission_id.label("sub_id"),
            StatusEvent.status.label("latest_status"),
            StatusEvent.created_at.label("latest_status_timestamp"),
            StatusEvent.comment.label("latest_comment"),
            func.row_number()
            .over(
                partition_by=StatusEvent.submission_id,
                order_by=[StatusEvent.created_at.desc(), StatusEvent.id.desc()],
            )
            .label("rn"),
        )
        .subquery()
    )


def _queue_status_emails(
    background_tasks: BackgroundTasks,
    db: Session,
    submission: Submission,
    new_status: str,
    comment: str | None,
):
    holder_email = submission.user.email
    managers = db.query(User.email).filter(User.role == UserRoleEnum.DATA_MANAGER.value).all()
    manager_emails = [m.email for m in managers]

    background_tasks.add_task(
        send_status_change_notification,
        str(submission.id),
        submission.file.name,
        new_status,
        comment,
        holder_email,
        manager_emails,
    )


# ---------------------------------------------------------------------------
# Public & Authentication Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/institutions", response_model=list[InstitutionOut])
def list_institutions(db: Session = Depends(get_db)):
    return db.query(Institution).order_by(Institution.name.asc()).all()


@app.post("/api/auth/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)):
    institution = (
        db.query(Institution).filter(Institution.id == payload.institution_id).first()
    )
    if not institution:
        raise HTTPException(status_code=404, detail="Selected institution does not exist")

    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=409, detail="Email is already registered")

    kc_user_id = create_keycloak_user(
        email=payload.email,
        password=payload.password,
        first_name=payload.name,
        last_name=payload.surname,
        role=payload.role,
    )

    try:
        db_user = User(
            id=kc_user_id,
            name=payload.name,
            surname=payload.surname,
            role=payload.role.value,
            institution_id=payload.institution_id,
            email=payload.email,
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return db_user
    except Exception as exc:
        db.rollback()
        delete_keycloak_user(kc_user_id)
        raise HTTPException(status_code=500, detail=f"User registration failed: {exc}")


@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    token_data = keycloak_login(payload.email, payload.password)
    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User record not found in database")

    return TokenResponse(
        access_token=token_data["access_token"],
        refresh_token=token_data["refresh_token"],
        expires_in=token_data.get("expires_in", 300),
        user=user,
    )


@app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(payload: LogoutRequest):
    keycloak_logout(payload.refresh_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


# ---------------------------------------------------------------------------
# File Endpoints (Data Holder Upload & Shared Download)
# ---------------------------------------------------------------------------
@app.post("/api/files", response_model=FileOut, status_code=status.HTTP_201_CREATED)
async def upload_csv_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRoleEnum.DATA_HOLDER)),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are allowed")

    raw_bytes = await file.read()
    try:
        serialized_csv = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV file must be UTF-8 encoded")

    # Auto-increment version if the user previously uploaded a file with the same name
    existing_count = (
        db.query(func.count(FileRecord.id))
        .filter(
            FileRecord.uploaded_by == current_user.id,
            FileRecord.name == file.filename,
        )
        .scalar()
    )

    db_file = FileRecord(
        name=file.filename,
        content=serialized_csv,
        version=(existing_count or 0) + 1,
        uploaded_by=current_user.id,
    )
    db.add(db_file)
    db.commit()
    db.refresh(db_file)
    return db_file


@app.get("/api/files/{file_id}/download")
def download_csv_file(
    file_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_file = db.query(FileRecord).filter(FileRecord.id == file_id).first()
    if not db_file:
        raise HTTPException(status_code=404, detail="File not found")

    # Data Holders can only download their own files; Data Managers can download any
    if (
        current_user.role == UserRoleEnum.DATA_HOLDER.value
        and db_file.uploaded_by != current_user.id
    ):
        raise HTTPException(status_code=403, detail="Not authorized to download this file")

    return Response(
        content=db_file.content,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{db_file.name}"'},
    )


# ---------------------------------------------------------------------------
# Submissions & Status Events Endpoints
# ---------------------------------------------------------------------------
@app.post(
    "/api/submissions",
    response_model=SubmissionDetailOut,
    status_code=status.HTTP_201_CREATED,
)
def create_submission(
    payload: SubmissionCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRoleEnum.DATA_HOLDER)),
):
    db_file = db.query(FileRecord).filter(FileRecord.id == payload.file_id).first()
    if not db_file or db_file.uploaded_by != current_user.id:
        raise HTTPException(status_code=404, detail="Uploaded CSV file not found")

    if db.query(Submission).filter(Submission.file_id == payload.file_id).first():
        raise HTTPException(
            status_code=409, detail="This CSV file has already been submitted"
        )

    submission = Submission(user_id=current_user.id, file_id=db_file.id)
    db.add(submission)
    db.flush()

    initial_status = StatusEvent(
        submission_id=submission.id,
        status=SubmissionStatusEnum.SUBMITTED,
        comment=payload.comment,
    )
    db.add(initial_status)
    db.commit()
    db.refresh(submission)

    _queue_status_emails(
        background_tasks,
        db,
        submission,
        SubmissionStatusEnum.SUBMITTED.value,
        payload.comment,
    )

    return _build_submission_detail(submission)


@app.get("/api/submissions/me", response_model=list[SubmissionSummaryOut])
def list_my_submissions(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRoleEnum.DATA_HOLDER)),
):
    latest_sq = _latest_status_subquery(db)
    rows = (
        db.query(
            Submission,
            latest_sq.c.latest_status,
            latest_sq.c.latest_status_timestamp,
            latest_sq.c.latest_comment,
        )
        .join(latest_sq, Submission.id == latest_sq.c.sub_id)
        .options(
            joinedload(Submission.file),
            joinedload(Submission.user).joinedload(User.institution),
        )
        .filter(latest_sq.c.rn == 1, Submission.user_id == current_user.id)
        .order_by(latest_sq.c.latest_status_timestamp.desc())
        .all()
    )

    return [
        _to_submission_summary(sub, st, ts, cmt) for sub, st, ts, cmt in rows
    ]


@app.get("/api/submissions", response_model=list[SubmissionSummaryOut])
def list_all_submissions(
    status_filter: str = Query("All", alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRoleEnum.DATA_MANAGER)),
):
    latest_sq = _latest_status_subquery(db)
    query = (
        db.query(
            Submission,
            latest_sq.c.latest_status,
            latest_sq.c.latest_status_timestamp,
            latest_sq.c.latest_comment,
        )
        .join(latest_sq, Submission.id == latest_sq.c.sub_id)
        .options(
            joinedload(Submission.file),
            joinedload(Submission.user).joinedload(User.institution),
        )
        .filter(latest_sq.c.rn == 1)
    )

    if status_filter != "All":
        try:
            valid_status = SubmissionStatusEnum(status_filter)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid status filter. Allowed: All, {[s.value for s in SubmissionStatusEnum]}",
            )
        query = query.filter(latest_sq.c.latest_status == valid_status)

    rows = query.order_by(latest_sq.c.latest_status_timestamp.desc()).all()
    return [
        _to_submission_summary(sub, st, ts, cmt) for sub, st, ts, cmt in rows
    ]


@app.get("/api/submissions/{submission_id}", response_model=SubmissionDetailOut)
def get_submission_by_id(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    submission = (
        db.query(Submission)
        .options(
            joinedload(Submission.file),
            joinedload(Submission.user).joinedload(User.institution),
            joinedload(Submission.status_events),
        )
        .filter(Submission.id == submission_id)
        .first()
    )
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    if (
        current_user.role == UserRoleEnum.DATA_HOLDER.value
        and submission.user_id != current_user.id
    ):
        raise HTTPException(status_code=403, detail="Not authorized to view this submission")

    return _build_submission_detail(submission)


@app.get("/api/submissions/{submission_id}/statuses", response_model=list[StatusEventOut])
def get_submission_statuses(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    if (
        current_user.role == UserRoleEnum.DATA_HOLDER.value
        and submission.user_id != current_user.id
    ):
        raise HTTPException(status_code=403, detail="Not authorized")

    return (
        db.query(StatusEvent)
        .filter(StatusEvent.submission_id == submission_id)
        .order_by(StatusEvent.created_at.asc(), StatusEvent.id.asc())
        .all()
    )


@app.get("/api/submissions/{submission_id}/status/latest", response_model=StatusEventOut)
def get_latest_submission_status(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    if (
        current_user.role == UserRoleEnum.DATA_HOLDER.value
        and submission.user_id != current_user.id
    ):
        raise HTTPException(status_code=403, detail="Not authorized")

    latest = (
        db.query(StatusEvent)
        .filter(StatusEvent.submission_id == submission_id)
        .order_by(StatusEvent.created_at.desc(), StatusEvent.id.desc())
        .first()
    )
    if not latest:
        raise HTTPException(status_code=404, detail="No status events found")
    return latest


@app.post(
    "/api/submissions/{submission_id}/statuses",
    response_model=StatusEventOut,
    status_code=status.HTTP_201_CREATED,
)
def create_submission_status(
    submission_id: UUID,
    payload: StatusEventCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRoleEnum.DATA_MANAGER)),
):
    submission = (
        db.query(Submission)
        .options(joinedload(Submission.user), joinedload(Submission.file))
        .filter(Submission.id == submission_id)
        .first()
    )
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    event = StatusEvent(
        submission_id=submission.id,
        status=payload.status,
        comment=payload.comment,
    )
    db.add(event)
    db.commit()
    db.refresh(event)

    _queue_status_emails(
        background_tasks,
        db,
        submission,
        payload.status.value,
        payload.comment,
    )

    return event


# ---------------------------------------------------------------------------
# Mapping Helpers
# ---------------------------------------------------------------------------
def _to_submission_summary(
    sub: Submission,
    latest_status: SubmissionStatusEnum,
    latest_ts,
    latest_comment: str | None,
) -> SubmissionSummaryOut:
    return SubmissionSummaryOut(
        id=sub.id,
        user_id=sub.user_id,
        user_full_name=f"{sub.user.name} {sub.user.surname}",
        user_email=sub.user.email,
        institution_name=sub.user.institution.name,
        file_id=sub.file.id,
        file_name=sub.file.name,
        file_version=sub.file.version,
        latest_status=latest_status,
        latest_status_timestamp=latest_ts,
        latest_comment=latest_comment,
        created_at=sub.created_at,
    )


def _build_submission_detail(sub: Submission) -> SubmissionDetailOut:
    latest = sub.status_events[-1]
    return SubmissionDetailOut(
        id=sub.id,
        user_id=sub.user_id,
        user_full_name=f"{sub.user.name} {sub.user.surname}",
        user_email=sub.user.email,
        institution_name=sub.user.institution.name,
        file_id=sub.file.id,
        file_name=sub.file.name,
        file_version=sub.file.version,
        latest_status=latest.status,
        latest_status_timestamp=latest.created_at,
        latest_comment=latest.comment,
        created_at=sub.created_at,
        status_history=sub.status_events,
    )
