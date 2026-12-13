"""add email_otps table and user auth_provider / email_verified columns

Revision ID: 0004_auth_otp_and_oauth
Revises: 0003_add_saved_jobs
Create Date: 2026-12-13 21:50:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '0004_auth_otp_and_oauth'
down_revision: Union[str, None] = '0003_add_saved_jobs'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'user_profiles' in tables:
        cols = {c['name'] for c in inspector.get_columns('user_profiles')}
        if 'email_verified' not in cols:
            op.add_column(
                'user_profiles',
                sa.Column('email_verified', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            )
        if 'auth_provider' not in cols:
            op.add_column(
                'user_profiles',
                sa.Column('auth_provider', sa.String(length=32), nullable=False, server_default=sa.text("'email'")),
            )

    if 'email_otps' not in tables:
        op.create_table(
            'email_otps',
            sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column('email', sa.String(length=255), nullable=False),
            sa.Column('purpose', sa.String(length=32), nullable=False),
            sa.Column('code_hash', sa.String(length=128), nullable=False),
            sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('attempts', sa.Integer(), nullable=False, server_default=sa.text('0')),
            sa.Column('used', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_email_otps_email', 'email_otps', ['email'])
        op.create_index('ix_email_otps_purpose', 'email_otps', ['purpose'])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()
    if 'email_otps' in tables:
        op.drop_table('email_otps')
    if 'user_profiles' in tables:
        cols = {c['name'] for c in inspector.get_columns('user_profiles')}
        if 'auth_provider' in cols:
            op.drop_column('user_profiles', 'auth_provider')
        if 'email_verified' in cols:
            op.drop_column('user_profiles', 'email_verified')
