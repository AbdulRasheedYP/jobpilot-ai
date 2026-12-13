"""add posted_within_days to job_preferences

Revision ID: 0002_add_posted_within_days
Revises: 0001_initial_schema
Create Date: 2026-12-13 14:26:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '0002_add_posted_within_days'
down_revision: Union[str, None] = '0001_initial_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'job_preferences' in inspector.get_table_names():
        existing_cols = {c['name'] for c in inspector.get_columns('job_preferences')}
        if 'posted_within_days' not in existing_cols:
            op.add_column('job_preferences', sa.Column('posted_within_days', sa.Integer(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'job_preferences' in inspector.get_table_names():
        existing_cols = {c['name'] for c in inspector.get_columns('job_preferences')}
        if 'posted_within_days' in existing_cols:
            op.drop_column('job_preferences', 'posted_within_days')
