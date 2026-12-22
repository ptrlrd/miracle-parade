from typing import Any

from sqlalchemy.orm import Session

from app.models import Dataset

DATASET_KEY = "tags"


def list_tags(session: Session) -> list[dict[str, Any]]:
    row = session.get(Dataset, DATASET_KEY)
    found = (row.data or {}).get("tags", {}) if row is not None else {}
    return [{"id": tag_id, **found[tag_id]} for tag_id in sorted(found)]
