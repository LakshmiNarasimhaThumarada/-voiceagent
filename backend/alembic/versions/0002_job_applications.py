"""Add job_applications table for confirmed in-portal job applications.

Revision ID: 0002_job_applications
Revises: 0001_initial_schema
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_job_applications"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "job_applications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "job_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("phone", sa.String(30), nullable=True),
        sa.Column("resume_url", sa.String(500), nullable=True),
        sa.Column("cover_note", sa.Text(), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="submitted"),
        sa.Column(
            "applied_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "status IN ('submitted', 'under_review', 'shortlisted', 'rejected', 'withdrawn')",
            name="ck_job_applications_status",
        ),
    )
    op.create_index("ix_job_applications_user_applied", "job_applications", ["user_id", "applied_at"])
    op.create_index("ix_job_applications_job_status", "job_applications", ["job_id", "status"])
    op.create_index(
        "uq_job_applications_user_job",
        "job_applications",
        ["user_id", "job_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_table("job_applications")
