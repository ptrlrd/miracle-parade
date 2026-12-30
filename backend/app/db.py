from collections.abc import Callable, Iterator
from contextlib import ExitStack, contextmanager
from functools import wraps
from typing import Any

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings

engine = create_engine(
    get_settings().database_url, pool_pre_ping=True, pool_size=20, max_overflow=20
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


@contextmanager
def ended(session: Session) -> Iterator[None]:
    try:
        yield
        session.commit()
    except BaseException:
        session.rollback()
        raise


def ending(call: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(call)
    def handler(*args: Any, **values: Any) -> Any:
        with ExitStack() as held:
            for value in values.values():
                if isinstance(value, Session):
                    held.enter_context(ended(value))
            return call(*args, **values)

    return handler


def get_session() -> Iterator[Session]:
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
