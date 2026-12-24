import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0053"
down_revision = "0052"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("passport_prices", postgresql.JSONB, nullable=True))
    op.add_column("anonymous_passports", sa.Column("prices", postgresql.JSONB, nullable=True))


def downgrade() -> None:
    op.drop_column("anonymous_passports", "prices")
    op.drop_column("users", "passport_prices")
