from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SANDBOX_DB: str = "csv_sandbox"
    USER_DB: str = "sandbox_admin"
    PASS_DB: str = "supersecretpassword"
    DB_HOST: str = "db"
    DB_PORT: int = 5432
    DATABASE_URL: str | None = None

    KEYCLOAK_URL: str = "http://keycloak:8080"
    KEYCLOAK_REALM: str = "csv-validator"
    KEYCLOAK_CLIENT_ID: str = "csv-app"
    KEYCLOAK_CLIENT_SECRET: str = "csv-app-secret"
    KEYCLOAK_ADMIN: str = "admin"
    KEYCLOAK_ADMIN_PASSWORD: str = "adminpassword"

    SMTP_HOST: str = "mailpit"
    SMTP_PORT: int = 1025
    SMTP_FROM: str = "noreply@csv-validator.local"

    @property
    def sqlalchemy_database_uri(self) -> str:
        if self.DATABASE_URL:
            return self.DATABASE_URL
        return (
            f"postgresql://{self.USER_DB}:{self.PASS_DB}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.SANDBOX_DB}"
        )


settings = Settings()