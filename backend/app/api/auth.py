from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.auth.security import (
    clear_auth_cookie,
    create_access_token,
    hash_password,
    set_auth_cookie,
    verify_password,
)
from app.core.redis import get_redis_client
from app.db.models import SeekerProfile, User
from app.db.session import get_db
from app.schemas.auth import LoginIn, RegisterIn, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new job seeker account",
)
async def register(
    payload: RegisterIn,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    normalized_email = str(payload.email).lower().strip()
    existing = await db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    # Always assign lowest-privilege interactive role; never trust client-supplied role.
    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="seeker",
        is_active=True,
    )
    db.add(user)
    await db.flush()
    db.add(SeekerProfile(user_id=user.id))
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user_id=user.id, role=user.role)
    set_auth_cookie(response, token)
    return UserOut.model_validate(user)


@router.post("/login", response_model=UserOut, summary="Sign in with email and password")
async def login(
    payload: LoginIn,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    client_ip = request.client.host if request.client else "unknown"
    try:
        redis = get_redis_client()
        rl_key = f"rl:login:{client_ip}"
        attempts = await redis.incr(rl_key)
        if attempts == 1:
            await redis.expire(rl_key, 60)
        if attempts > 20:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts. Please wait a minute.",
            )
    except HTTPException:
        raise
    except Exception:
        pass

    normalized_email = str(payload.email).lower().strip()
    user = await db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(user_id=user.id, role=user.role)
    set_auth_cookie(response, token)
    return UserOut.model_validate(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Sign out")
async def logout(response: Response) -> None:
    clear_auth_cookie(response)


@router.get("/me", response_model=UserOut, summary="Get authenticated user")
async def get_me(user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(user)
