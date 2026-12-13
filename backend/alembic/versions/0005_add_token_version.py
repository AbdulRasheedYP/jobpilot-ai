"""add token_version to user_profiles for JWT revocation

Revision ID: 0005_add_token_version
Revises: 0004_auth_otp_and_oauth
Create Date: 2026-12-13 23:05:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0005_add_token_version'
down_revision: Union[str, None] = '0004_auth_otp_and_oauth'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'user_profiles' in inspector.get_table_names():
        cols = {c['name'] for c in inspector.get_columns('user_profiles')}
        if 'token_version' not in cols:
            op.add_column(
                'user_profiles',
                sa.Column('token_version', sa.Integer(), nullable=False, server_default=sa.text('1')),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'user_profiles' in inspector.get_table_names():
        cols = {c['name'] for c in inspector.get_columns('user_profiles')}
        if 'token_version' in cols:
            op.drop_column('user_profiles', 'token_version')
