import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0044"
down_revision = "0043"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("passport_photo", sa.Text, nullable=False, server_default=sa.text("''")),
    )
    op.add_column(
        "users",
        sa.Column("passport_show_uid", sa.Boolean, nullable=False, server_default=sa.text("false")),
    )
    op.add_column("users", sa.Column("passport_token", sa.Text, nullable=True))
    op.create_unique_constraint("uq_users_passport_token", "users", ["passport_token"])
    op.add_column(
        "market_listings",
        sa.Column(
            "linked_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("market_listings", "linked_user_id")
    op.drop_constraint("uq_users_passport_token", "users", type_="unique")
    op.drop_column("users", "passport_token")
    op.drop_column("users", "passport_show_uid")
    op.drop_column("users", "passport_photo")
