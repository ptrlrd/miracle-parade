import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0048"
down_revision = "0047"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("passport_recipe", postgresql.JSONB, nullable=True))


def downgrade() -> None:
    op.drop_column("users", "passport_recipe")
