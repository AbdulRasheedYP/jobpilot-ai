"""add saved_jobs table for candidate bookmarks

Revision ID: 0003_add_saved_jobs
Revises: 0002_add_posted_within_days
Create Date: 2026-12-13 19:40:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '0003_add_saved_jobs'
down_revision: Union[str, None] = '0002_add_posted_within_days'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'saved_jobs' not in inspector.get_table_names():
        op.create_table(
            'saved_jobs',
            sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column('job_id', postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column('user_profile_id', postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(['job_id'], ['jobs.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['user_profile_id'], ['user_profiles.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('job_id', 'user_profile_id', name='uq_saved_jobs_job_user'),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'saved_jobs' in inspector.get_table_names():
        op.drop_table('saved_jobs')
