from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_users_role", "users", type_="check")
    op.execute("update users set role = 'editor' where role = 'senior_editor'")
    op.execute("update users set role = 'member' where role = 'reader'")
    op.alter_column("users", "role", server_default="member")
    op.create_check_constraint("ck_users_role", "users", "role in ('member','editor','admin')")


def downgrade() -> None:
    op.drop_constraint("ck_users_role", "users", type_="check")
    op.execute("update users set role = 'reader' where role = 'member'")
    op.alter_column("users", "role", server_default="reader")
    op.create_check_constraint(
        "ck_users_role", "users", "role in ('reader','editor','senior_editor','admin')"
    )
