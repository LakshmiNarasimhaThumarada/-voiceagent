"""Idempotent CLI to create or update the dedicated Administrator account.

Usage:
    python -m app.db.seed_admin
Override defaults via environment variables ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME.
"""

import asyncio
import os

from sqlalchemy import select

from app.auth.security import hash_password
from app.db.models import User
from app.db.session import AsyncSessionLocal

DEFAULT_ADMIN_EMAIL = "admin@voicepilot.com"
DEFAULT_ADMIN_PASSWORD = "ChangeMeAdmin!2026"
DEFAULT_ADMIN_NAME = "Portal Administrator"


async def seed_admin() -> tuple[str, bool]:
    email = os.getenv("ADMIN_EMAIL", DEFAULT_ADMIN_EMAIL).strip().lower()
    password = os.getenv("ADMIN_PASSWORD", DEFAULT_ADMIN_PASSWORD)
    full_name = os.getenv("ADMIN_NAME", DEFAULT_ADMIN_NAME).strip()

    async with AsyncSessionLocal() as db:
        existing = await db.scalar(select(User).where(User.email == email))
        if existing is None:
            db.add(
                User(
                    email=email,
                    full_name=full_name,
                    password_hash=hash_password(password),
                    role="admin",
                    is_active=True,
                )
            )
            await db.commit()
            return email, True

        existing.role = "admin"
        existing.is_active = True
        existing.full_name = full_name
        existing.password_hash = hash_password(password)
        await db.commit()
        return email, False


async def main() -> None:
    email, created = await seed_admin()
    action = "Created" if created else "Updated"
    print(f"{action} administrator account: {email}")


if __name__ == "__main__":
    asyncio.run(main())
