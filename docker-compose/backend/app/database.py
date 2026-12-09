from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.config import settings

engine = create_engine(settings.sqlalchemy_database_uri, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from app import models  # noqa: F401

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                DO $$ BEGIN
                    CREATE TYPE submission_status AS ENUM (
                        'Submitted',
                        'Under review',
                        'Approved',
                        'Changes needed'
                    );
                EXCEPTION
                    WHEN duplicate_object THEN null;
                END $$;
                """
            )
        )
    Base.metadata.create_all(bind=engine)