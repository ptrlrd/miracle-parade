from sqlalchemy import create_engine

from alembic import context
from app.config import get_settings
from app.models import Base

target_metadata = Base.metadata


def run_migrations() -> None:
    url = context.get_x_argument(as_dictionary=True).get("url") or get_settings().database_url
    if context.is_offline_mode():
        context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
        with context.begin_transaction():
            context.run_migrations()
        return
    engine = create_engine(url)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


run_migrations()
