import sqlalchemy as sa

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("entities")}
    if "game" in columns:
        return
    old = next(name for name in columns if name not in KNOWN)
    op.alter_column("entities", old, new_column_name="game")
    op.execute(f"ALTER INDEX IF EXISTS ix_entities_{old} RENAME TO ix_entities_game")


def downgrade() -> None:
    pass


KNOWN = {
    "id",
    "key",
    "game_id",
    "kind",
    "section",
    "slug",
    "catalog_no",
    "visibility",
    "added_in_patch",
    "icon",
    "name",
    "description",
    "notes",
    "override",
    "locale_locks",
    "created_at",
    "updated_at",
}
