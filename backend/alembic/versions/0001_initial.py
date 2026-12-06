import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _now() -> sa.Column:
    return sa.Column(
        "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
    )


def _jsonb(name: str, default: str = "{}") -> sa.Column:
    return sa.Column(name, JSONB, nullable=False, server_default=sa.text(f"'{default}'::jsonb"))


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    op.create_table(
        "entities",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("key", sa.Text, nullable=False, unique=True),
        sa.Column("game_id", sa.Text, unique=True),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("section", sa.Text, nullable=False),
        sa.Column("slug", sa.Text),
        sa.Column("catalog_no", sa.Integer, nullable=False),
        sa.Column("visibility", sa.Text, nullable=False, server_default="unnamed"),
        sa.Column("added_in_patch", sa.Text),
        sa.Column("icon", sa.Text),
        _jsonb("name"),
        _jsonb("description"),
        _jsonb("notes"),
        _jsonb("game"),
        _jsonb("override"),
        _jsonb("locale_locks"),
        _now(),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("section", "slug", name="uq_entities_section_slug"),
        sa.UniqueConstraint("section", "catalog_no", name="uq_entities_section_catalog_no"),
        sa.CheckConstraint(
            "visibility in ('public','unnamed','held','dormant')", name="ck_entities_visibility"
        ),
        sa.CheckConstraint(
            "kind in ('neighbor','critter','crop','forage','furniture','recipe','planetoid')",
            name="ck_entities_kind",
        ),
        sa.CheckConstraint(
            "visibility <> 'public' or (coalesce(name->>'eng', '') <> '' and slug is not null)",
            name="ck_entities_public_is_named",
        ),
    )
    op.create_index("ix_entities_kind_visibility", "entities", ["kind", "visibility"])
    op.execute(
        "CREATE INDEX ix_entities_name_eng_trgm ON entities "
        "USING gin ((name->>'eng') gin_trgm_ops)"
    )
    op.execute("CREATE INDEX ix_entities_game ON entities USING gin (game jsonb_path_ops)")

    op.create_table(
        "slug_history",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column(
            "entity_id",
            UUID(as_uuid=True),
            sa.ForeignKey("entities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("section", sa.Text, nullable=False),
        sa.Column("slug", sa.Text, nullable=False),
        _now(),
        sa.UniqueConstraint("section", "slug", name="uq_slug_history_section_slug"),
    )
    op.create_index("ix_slug_history_entity_id", "slug_history", ["entity_id"])

    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("discord_id", sa.Text, unique=True),
        sa.Column("username", sa.Text, nullable=False),
        sa.Column("avatar", sa.Text),
        sa.Column("role", sa.Text, nullable=False, server_default="reader"),
        sa.Column("is_bot", sa.Boolean, nullable=False, server_default=sa.text("false")),
        _now(),
        sa.Column("last_login_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "role in ('reader','editor','senior_editor','admin')", name="ck_users_role"
        ),
    )

    op.create_table(
        "sessions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("token_hash", sa.Text, nullable=False, unique=True),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("csrf_token", sa.Text, nullable=False),
        _now(),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"])

    op.create_table(
        "api_keys",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "owner_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("key_hash", sa.Text, nullable=False, unique=True),
        sa.Column("prefix", sa.Text, nullable=False),
        _jsonb("scopes", "[]"),
        _now(),
        sa.Column("last_used_at", sa.DateTime(timezone=True)),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_api_keys_owner_id", "api_keys", ["owner_id"])

    op.create_table(
        "revisions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "entity_id",
            UUID(as_uuid=True),
            sa.ForeignKey("entities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("author_id", UUID(as_uuid=True), sa.ForeignKey("users.id")),
        sa.Column("action", sa.Text, nullable=False, server_default="edit"),
        sa.Column("status", sa.Text, nullable=False, server_default="pending"),
        sa.Column("by_bot", sa.Boolean, nullable=False, server_default=sa.text("false")),
        _jsonb("patch"),
        sa.Column("diff", JSONB),
        sa.Column("comment", sa.Text, nullable=False, server_default=""),
        sa.Column("reviewer_id", UUID(as_uuid=True), sa.ForeignKey("users.id")),
        sa.Column("review_note", sa.Text),
        sa.Column("reverts_id", UUID(as_uuid=True), sa.ForeignKey("revisions.id")),
        _now(),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "status in ('pending','approved','rejected','reverted')", name="ck_revisions_status"
        ),
        sa.CheckConstraint(
            "action in ('edit','revert','visibility','import')", name="ck_revisions_action"
        ),
        sa.CheckConstraint(
            "not by_bot or status in ('pending','rejected') or reviewer_id <> author_id",
            name="ck_revisions_bot_needs_reviewer",
        ),
    )
    op.create_index("ix_revisions_entity_created", "revisions", ["entity_id", "created_at"])
    op.create_index("ix_revisions_status", "revisions", ["status"])

    op.create_table(
        "updates",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("key", sa.Text, unique=True),
        sa.Column(
            "entity_id",
            UUID(as_uuid=True),
            sa.ForeignKey("entities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "revision_id", UUID(as_uuid=True), sa.ForeignKey("revisions.id", ondelete="CASCADE")
        ),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("patch", sa.Text, nullable=False, server_default=""),
        sa.Column("change", sa.Text, nullable=False),
        _jsonb("summary"),
        _now(),
        sa.CheckConstraint(
            "change in ('added','updated','corrected','verified')", name="ck_updates_change"
        ),
    )
    op.create_index("ix_updates_entity_id", "updates", ["entity_id"])
    op.create_index("ix_updates_date", "updates", ["date"])


def downgrade() -> None:
    for table in ("updates", "revisions", "api_keys", "sessions", "slug_history", "users"):
        op.drop_table(table)
    op.drop_table("entities")
