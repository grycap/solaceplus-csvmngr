import uuid
import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import User, UserRoleEnum

bearer_scheme = HTTPBearer()
_jwks_cache: dict | None = None


def _get_admin_token() -> str:
    url = f"{settings.KEYCLOAK_URL}/realms/master/protocol/openid-connect/token"
    data = {
        "client_id": "admin-cli",
        "username": settings.KEYCLOAK_ADMIN,
        "password": settings.KEYCLOAK_ADMIN_PASSWORD,
        "grant_type": "password",
    }
    res = httpx.post(url, data=data, timeout=10.0)
    if res.status_code != 200:
        raise HTTPException(
            status_code=502, detail="Failed to authenticate with Keycloak Admin API"
        )
    return res.json()["access_token"]


def create_keycloak_user(
    email: str, password: str, first_name: str, last_name: str, role: UserRoleEnum
) -> uuid.UUID:
    admin_token = _get_admin_token()
    headers = {"Authorization": f"Bearer {admin_token}"}
    base_admin = f"{settings.KEYCLOAK_URL}/admin/realms/{settings.KEYCLOAK_REALM}"

    # 1. Create user in Keycloak as DISABLED until validated by a Keycloak admin
    user_payload = {
        "username": email,
        "email": email,
        "firstName": first_name,
        "lastName": last_name,
        "enabled": False,
        "emailVerified": True,
        "credentials": [
            {"type": "password", "value": password, "temporary": False}
        ],
    }
    create_res = httpx.post(
        f"{base_admin}/users", json=user_payload, headers=headers, timeout=10.0
    )
    if create_res.status_code == 409:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )
    if create_res.status_code != 201:
        raise HTTPException(
            status_code=502,
            detail=f"Keycloak user creation failed: {create_res.text}",
        )

    location = create_res.headers.get("Location", "")
    user_id_str = location.rstrip("/").split("/")[-1]
    user_uuid = uuid.UUID(user_id_str)

    # 2. Fetch realm role representation & assign to user
    role_res = httpx.get(
        f"{base_admin}/roles/{role.value}", headers=headers, timeout=10.0
    )
    if role_res.status_code == 200:
        role_rep = role_res.json()
        httpx.post(
            f"{base_admin}/users/{user_id_str}/role-mappings/realm",
            json=[role_rep],
            headers=headers,
            timeout=10.0,
        )

    return user_uuid


def delete_keycloak_user(user_id: uuid.UUID) -> None:
    admin_token = _get_admin_token()
    headers = {"Authorization": f"Bearer {admin_token}"}
    url = f"{settings.KEYCLOAK_URL}/admin/realms/{settings.KEYCLOAK_REALM}/users/{user_id}"
    httpx.delete(url, headers=headers, timeout=10.0)


def keycloak_login(email: str, password: str) -> dict:
    url = f"{settings.KEYCLOAK_URL}/realms/{settings.KEYCLOAK_REALM}/protocol/openid-connect/token"
    data = {
        "client_id": settings.KEYCLOAK_CLIENT_ID,
        "client_secret": settings.KEYCLOAK_CLIENT_SECRET,
        "grant_type": "password",
        "username": email,
        "password": password,
    }
    res = httpx.post(url, data=data, timeout=10.0)
    if res.status_code != 200:
        err_desc = ""
        try:
            err_desc = res.json().get("error_description", "")
        except Exception:
            pass

        if "disabled" in err_desc.lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is pending validation by an administrator.",
            )

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    return res.json()


def keycloak_logout(refresh_token: str) -> None:
    url = f"{settings.KEYCLOAK_URL}/realms/{settings.KEYCLOAK_REALM}/protocol/openid-connect/logout"
    data = {
        "client_id": settings.KEYCLOAK_CLIENT_ID,
        "client_secret": settings.KEYCLOAK_CLIENT_SECRET,
        "refresh_token": refresh_token,
    }
    res = httpx.post(url, data=data, timeout=10.0)
    if res.status_code not in (200, 204):
        raise HTTPException(status_code=400, detail="Failed to log out from Keycloak")


def _get_jwks() -> dict:
    global _jwks_cache
    if _jwks_cache is None:
        url = f"{settings.KEYCLOAK_URL}/realms/{settings.KEYCLOAK_REALM}/protocol/openid-connect/certs"
        res = httpx.get(url, timeout=10.0)
        res.raise_for_status()
        _jwks_cache = res.json()
    return _jwks_cache


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    token = creds.credentials
    try:
        jwks = _get_jwks()
        payload = jwt.decode(
            token,
            jwks,
            algorithms=["RS256"],
            options={"verify_aud": False},
        )
        sub = payload.get("sub")
        if not sub:
            raise HTTPException(status_code=401, detail="Invalid token payload")
        user_uuid = uuid.UUID(sub)
    except (JWTError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
        )

    user = db.query(User).filter(User.id == user_uuid).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found in application database",
        )
    return user


def require_role(required_role: UserRoleEnum):
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role != required_role.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Operation requires {required_role.value} privileges",
            )
        return current_user

    return role_checker
