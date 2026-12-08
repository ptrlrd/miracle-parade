import sqlalchemy as sa

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "page_view_days",
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("path", sa.Text, primary_key=True),
        sa.Column("lang", sa.Text, primary_key=True),
        sa.Column("views", sa.Integer, nullable=False, server_default="0"),
    )
    op.create_table(
        "search_days",
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("query", sa.Text, primary_key=True),
        sa.Column("lang", sa.Text, primary_key=True),
        sa.Column("searches", sa.Integer, nullable=False, server_default="0"),
        sa.Column("empty", sa.Integer, nullable=False, server_default="0"),
        sa.Column("clicked", sa.Integer, nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_table("search_days")
    op.drop_table("page_view_days")
