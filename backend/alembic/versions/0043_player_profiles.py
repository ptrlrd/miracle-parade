import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0043"
down_revision = "0042"
branch_labels = None
depends_on = None

EMPTY_TEXT = sa.text("''")
EMPTY_ARRAY = sa.text("'{}'")


def _text(name: str) -> sa.Column:
    return sa.Column(name, sa.Text, nullable=False, server_default=EMPTY_TEXT)


def _tags(name: str) -> sa.Column:
    return sa.Column(name, postgresql.ARRAY(sa.Text), nullable=False, server_default=EMPTY_ARRAY)


def _adult() -> sa.Column:
    return sa.Column("adult", sa.Boolean, nullable=False, server_default=sa.text("false"))


def upgrade() -> None:
    for column in (_tags("languages"), _tags("looking_for"), _text("play_time"), _adult()):
        op.add_column("friend_cards", column)
    for column in (
        _text("server"),
        _text("galaxy"),
        _text("planet_name"),
        sa.Column("home_level", sa.Integer, nullable=True),
        _text("greeting"),
        _tags("languages"),
        _tags("looking_for"),
        _text("play_time"),
        _adult(),
        _tags("neighbors"),
        sa.Column(
            "wearing",
            postgresql.JSONB,
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    ):
        op.add_column("blueprint_creators", column)
    op.create_check_constraint(
        "ck_blueprint_creators_home_level",
        "blueprint_creators",
        "home_level IS NULL OR home_level BETWEEN 1 AND 5",
    )


def downgrade() -> None:
    op.drop_constraint("ck_blueprint_creators_home_level", "blueprint_creators", type_="check")
    for name in (
        "wearing",
        "neighbors",
        "adult",
        "play_time",
        "looking_for",
        "languages",
        "greeting",
        "home_level",
        "planet_name",
        "galaxy",
        "server",
    ):
        op.drop_column("blueprint_creators", name)
    for name in ("adult", "play_time", "looking_for", "languages"):
        op.drop_column("friend_cards", name)
