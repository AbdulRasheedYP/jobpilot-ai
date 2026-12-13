"""add plan_tier, quota credits, and billing_transactions table

Revision ID: 0006_add_plan_and_billing
Revises: 0005_add_token_version
Create Date: 2026-12-13 23:52:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '0006_add_plan_and_billing'
down_revision: Union[str, None] = '0005_add_token_version'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'user_profiles' in tables:
        cols = {c['name'] for c in inspector.get_columns('user_profiles')}
        if 'plan_tier' not in cols:
            op.add_column('user_profiles', sa.Column('plan_tier', sa.String(length=32), nullable=False, server_default=sa.text("'free'")))
        if 'plan_expires_at' not in cols:
            op.add_column('user_profiles', sa.Column('plan_expires_at', sa.DateTime(timezone=True), nullable=True))
        if 'extra_run_credits' not in cols:
            op.add_column('user_profiles', sa.Column('extra_run_credits', sa.Integer(), nullable=False, server_default=sa.text('0')))
        if 'extra_cv_credits' not in cols:
            op.add_column('user_profiles', sa.Column('extra_cv_credits', sa.Integer(), nullable=False, server_default=sa.text('0')))

    if 'billing_transactions' not in tables:
        op.create_table(
            'billing_transactions',
            sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column('user_profile_id', postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column('plan_id', sa.String(length=32), nullable=False),
            sa.Column('amount_paise', sa.Integer(), nullable=False),
            sa.Column('currency', sa.String(length=10), nullable=False, server_default=sa.text("'INR'")),
            sa.Column('razorpay_order_id', sa.String(length=128), nullable=False),
            sa.Column('razorpay_payment_id', sa.String(length=128), nullable=False),
            sa.Column('status', sa.String(length=32), nullable=False, server_default=sa.text("'paid'")),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(['user_profile_id'], ['user_profiles.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('razorpay_payment_id', name='uq_billing_razorpay_payment_id'),
        )
        op.create_index('ix_billing_transactions_user_profile_id', 'billing_transactions', ['user_profile_id'])
        op.create_index('ix_billing_transactions_razorpay_order_id', 'billing_transactions', ['razorpay_order_id'])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()
    if 'billing_transactions' in tables:
        op.drop_table('billing_transactions')
    if 'user_profiles' in tables:
        cols = {c['name'] for c in inspector.get_columns('user_profiles')}
        for col in ('extra_cv_credits', 'extra_run_credits', 'plan_expires_at', 'plan_tier'):
            if col in cols:
                op.drop_column('user_profiles', col)
