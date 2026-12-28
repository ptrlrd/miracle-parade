import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.kinds import (
    COMMUNITY_MARK,
    COMMUNITY_PAGE,
    ENTITY_KINDS,
    HAND_MADE_FACTS,
    HAND_MADE_REQUIRED,
    KIND_FIELDS,
    KIND_SECTION,
    MAX_BODY,
    MAX_TEXT,
    TEXT_FIELDS,
    WRITTEN_KINDS,
    FieldError,
    slugify,
    validate_override,
    validate_value,
)
from app.markers import (
    MAP_DIRECTION,
    MapError,
    clean_markers,
    map_change,
    marked_counts,
    refuse_overflow,
)
from app.models import VISIBILITIES, Entity, Revision, SlugHistory, Update, User
from app.serialize import entity_payload

REVIEWER_ROLES = ("editor", "admin")
MAX_NAME = 200
MAX_COMMENT = 1000

SCOPE_READ = "queue:read"
SCOPE_WRITE = "edits:write"
ALL_SCOPES = (SCOPE_READ, SCOPE_WRITE)
SCOPE_COLLECTIONS = "collections:read"
SCOPE_MARKET = "market:write"
SCOPE_PROFILE = "profile:write"
SCOPE_RECORDS = "records:write"
SCOPE_HOYOLAB = "hoyolab:link"
SCOPE_HOYOLAB_COOKIES = "hoyolab:link-cookies"
KNOWN_SCOPES = (
    *ALL_SCOPES,
    SCOPE_COLLECTIONS,
    SCOPE_MARKET,
    SCOPE_PROFILE,
    SCOPE_RECORDS,
    SCOPE_HOYOLAB,
    SCOPE_HOYOLAB_COOKIES,
)


class ServiceError(Exception):
    status = 400

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message

    def details(self) -> dict[str, Any]:
        return {}

    def headers(self) -> dict[str, str]:
        return {}


class Forbidden(ServiceError):
    status = 403


class NotFound(ServiceError):
    status = 404


class Conflict(ServiceError):
    status = 409


class Invalid(ServiceError):
    status = 422


@dataclass(frozen=True)
class Actor:
    user_id: uuid.UUID
    role: str
    is_bot: bool = False
    scopes: frozenset[str] = frozenset()

    @property
    def is_reviewer(self) -> bool:
        return self.role in REVIEWER_ROLES and not self.is_bot


def require_reader_of_queue(actor: Actor) -> None:
    if actor.is_bot and SCOPE_READ not in actor.scopes and SCOPE_WRITE not in actor.scopes:
        raise Forbidden("This API key lacks the queue:read scope.")


def require_writer(actor: Actor) -> None:
    if actor.is_bot and SCOPE_WRITE not in actor.scopes:
        raise Forbidden("This API key lacks the edits:write scope.")


def require_reviewer(actor: Actor) -> None:
    if not actor.is_reviewer:
        raise Forbidden("Editors and admins only.")


def _changes_the_map(raw: dict[str, Any]) -> bool:
    return bool(raw.get("markers")) or MAP_DIRECTION in (raw.get("override") or {})


def _visible_to(actor: Actor, entity: Entity) -> bool:
    return actor.is_reviewer or entity.visibility in ("public", "unnamed")


def _load_entity(session: Session, actor: Actor, key: str, *, lock: bool = False) -> Entity:
    query = select(Entity).where(Entity.key == key)
    if lock:
        query = query.with_for_update()
    entity = session.scalar(query)
    if entity is None or not _visible_to(actor, entity):
        raise NotFound("No such entry.")
    return entity


def normalize_patch(entity: Entity, raw: dict[str, Any]) -> dict[str, Any]:
    kind = entity.kind
    locales = get_settings().locale_list
    patch: dict[str, Any] = {}
    for field in TEXT_FIELDS:
        texts = raw.get(field)
        if not texts:
            continue
        if not isinstance(texts, dict):
            raise Invalid(f"{field}: expected an object of locale -> text")
        cleaned: dict[str, str | None] = {}
        for locale, text in texts.items():
            if locale not in locales:
                raise Invalid(f"{field}: unknown locale '{locale}'")
            if text is None or (isinstance(text, str) and not text.strip()):
                cleaned[locale] = None
                continue
            limit = {"name": MAX_NAME, "notes": MAX_BODY}.get(field, MAX_TEXT)
            if not isinstance(text, str) or len(text.strip()) > limit:
                raise Invalid(f"{field}.{locale}: expected text of at most {limit} characters")
            cleaned[locale] = text.strip()
        patch[field] = cleaned
    overrides = raw.get("override")
    if overrides:
        if not isinstance(overrides, dict):
            raise Invalid("override: expected an object of field -> value")
        cleaned_overrides: dict[str, Any] = {}
        for field, value in overrides.items():
            spec = KIND_FIELDS[kind].get(field)
            if spec is None or not spec.provenance:
                raise Invalid(f"override.{field}: not a field of {kind} that takes a correction")
            try:
                cleaned_overrides[field] = (
                    None if value is None else validate_override(kind, field, value)
                )
            except FieldError as exc:
                raise Invalid(f"override.{exc}") from None
        patch["override"] = cleaned_overrides
    if _changes_the_map(raw):
        if not entity.game.get("map"):
            raise Invalid("This entry has no map.")
        if markers := raw.get("markers"):
            try:
                patch["markers"] = clean_markers(entity.game["map"], entity.markers or {}, markers)
            except FieldError as exc:
                raise Invalid(f"markers.{exc}") from None
    if not patch:
        raise Invalid("The edit changes nothing.")
    return patch


def compute_diff(entity: Entity, patch: dict[str, Any]) -> list[dict[str, Any]]:
    diff = []
    for field in TEXT_FIELDS:
        current = getattr(entity, field) or {}
        for locale, text in (patch.get(field) or {}).items():
            if current.get(locale) != text:
                diff.append(
                    {"path": f"{field}.{locale}", "before": current.get(locale), "after": text}
                )
    for field, value in (patch.get("override") or {}).items():
        before = entity.override.get(field)
        if before != value:
            diff.append({"path": f"override.{field}", "before": before, "after": value})
    for spot_id, marker in (patch.get("markers") or {}).items():
        before = (entity.markers or {}).get(spot_id)
        if before != marker:
            diff.append({"path": f"markers.{spot_id}", "before": before, "after": marker})
    visibility = patch.get("visibility")
    if visibility and visibility != entity.visibility:
        diff.append({"path": "visibility", "before": entity.visibility, "after": visibility})
    return diff


def _locked_paths(entity: Entity, diff: list[dict[str, Any]]) -> list[str]:
    locks = entity.locale_locks or {}
    hits = []
    for change in diff:
        head, _, tail = change["path"].partition(".")
        if head in TEXT_FIELDS and tail in locks.get(head, []):
            hits.append(change["path"])
        elif head == "override" and KIND_FIELDS[entity.kind][tail].is_localized:
            changed = _changed_locales(entity, tail, change)
            hits += [f"{tail}.{locale}" for locale in locks.get(tail, []) if locale in changed]
    return hits


def _changed_locales(entity: Entity, field: str, change: dict[str, Any]) -> set[str]:
    game = entity.game.get(field) or {}
    before = change["before"] if change["before"] is not None else game
    after = change["after"] if change["after"] is not None else game
    return {loc for loc in set(before) | set(after) if before.get(loc) != after.get(loc)}


def _add_locks(entity: Entity, diff: list[dict[str, Any]]) -> None:
    locks = {field: list(locales) for field, locales in (entity.locale_locks or {}).items()}

    def lock(field: str, locale: str) -> None:
        if locale not in locks.setdefault(field, []):
            locks[field].append(locale)

    for change in diff:
        head, _, tail = change["path"].partition(".")
        if head in TEXT_FIELDS:
            lock(head, tail)
        elif head == "override" and KIND_FIELDS[entity.kind][tail].is_localized:
            for locale in sorted(_changed_locales(entity, tail, change)):
                lock(tail, locale)
    entity.locale_locks = locks


def _unique_slug(session: Session, entity: Entity, base: str) -> str:
    base = base or slugify(entity.key) or "entry"
    candidate, n = base, 1
    while True:
        taken = session.scalar(
            select(func.count())
            .select_from(Entity)
            .where(
                Entity.section == entity.section,
                Entity.slug == candidate,
                Entity.id != entity.id,
            )
        ) or session.scalar(
            select(func.count())
            .select_from(SlugHistory)
            .where(
                SlugHistory.section == entity.section,
                SlugHistory.slug == candidate,
                SlugHistory.entity_id != entity.id,
            )
        )
        if not taken:
            return candidate
        n += 1
        candidate = f"{base}-{n}"


def _set_slug(session: Session, entity: Entity, slug: str) -> None:
    old = entity.slug
    if old == slug:
        return
    session.execute(
        delete(SlugHistory).where(
            SlugHistory.entity_id == entity.id,
            SlugHistory.section == entity.section,
            SlugHistory.slug == slug,
        )
    )
    if old:
        session.add(SlugHistory(entity_id=entity.id, section=entity.section, slug=old))
    entity.slug = slug


def apply_changes(
    session: Session,
    entity: Entity,
    patch: dict[str, Any],
    *,
    source: str,
    by_bot: bool = False,
) -> list[dict[str, Any]]:
    assert source in ("edit", "visibility", "revert", "import")
    was = entity.visibility
    if source == "edit" and "visibility" in patch:
        raise Invalid("An edit cannot change release state.")
    target = patch.get("visibility")
    if target is not None and target not in VISIBILITIES:
        raise Invalid(f"Unknown release state '{target}'.")

    diff = compute_diff(entity, patch)
    if by_bot and (locked := _locked_paths(entity, diff)):
        raise Conflict(
            "Locked by a human edit, a bot cannot change: " + ", ".join(sorted(locked)) + "."
        )

    with session.no_autoflush:
        old_english = (entity.name or {}).get("eng")
        for field in TEXT_FIELDS:
            if field in patch:
                texts = dict(getattr(entity, field) or {})
                for locale, text in patch[field].items():
                    if text is None:
                        texts.pop(locale, None)
                    else:
                        texts[locale] = text
                setattr(entity, field, texts)
        if "override" in patch:
            override = dict(entity.override or {})
            for field, value in patch["override"].items():
                if value is None:
                    override.pop(field, None)
                else:
                    override[field] = value
            entity.override = override
        if "markers" in patch:
            markers = dict(entity.markers or {})
            for spot_id, marker in patch["markers"].items():
                if marker is None:
                    markers.pop(spot_id, None)
                else:
                    markers[spot_id] = marker
            try:
                refuse_overflow(entity.game.get("map") or {}, entity.markers or {}, markers)
            except MapError as exc:
                raise Invalid(str(exc)) from None
            entity.markers = markers
        english = (entity.name or {}).get("eng")

        if target is not None:
            entity.visibility = target
        elif source == "edit" and was == "unnamed" and english:
            entity.visibility = "public"
            diff.append({"path": "visibility", "before": was, "after": "public"})

        if was == "dormant" and entity.visibility != "dormant" and source != "import":
            raise Conflict("A dormant entry stays hidden until an import lifts it.")
        if entity.visibility == "public" and not english:
            raise Invalid("A public entry needs an English name.")

        if english and english != old_english and not (was == "public" and entity.slug):
            before = entity.slug
            _set_slug(session, entity, _unique_slug(session, entity, slugify(english)))
            if entity.slug != before:
                diff.append({"path": "slug", "before": before, "after": entity.slug})
        if entity.visibility == "public" and not entity.slug:
            _set_slug(session, entity, _unique_slug(session, entity, slugify(english or "")))

    if source == "edit" and not by_bot:
        _add_locks(entity, diff)
    session.flush()
    return diff


def _words(camel: str) -> str:
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", camel).lower()


def _changelog(session: Session, revision: Revision, entity: Entity, diff: list[dict]) -> None:
    diff = [change for change in diff if not map_change(change["path"])]
    if entity.visibility != "public" or not diff:
        return
    paths = [change["path"] for change in diff]
    if any(c["path"] == "visibility" and c["after"] == "public" for c in diff):
        change, summary = "added", "added."
    elif corrected := [p.split(".", 1)[1] for p in paths if p.startswith("override.")]:
        change = "corrected"
        summary = f"{', '.join(_words(f) for f in corrected)} corrected."
    else:
        fields = list(dict.fromkeys(p.split(".")[0] for p in paths if p != "slug"))
        if not fields:
            return
        change, summary = "updated", f"{', '.join(fields)} updated."
    session.add(
        Update(
            entity_id=entity.id,
            revision_id=revision.id,
            date=datetime.now(UTC).date(),
            patch=get_settings().current_patch or entity.added_in_patch or "",
            change=change,
            summary={"eng": summary},
        )
    )


def _clean_comment(comment: str | None) -> str:
    comment = (comment or "").strip()
    if len(comment) > MAX_COMMENT:
        raise Invalid(f"Comment is longer than {MAX_COMMENT} characters.")
    return comment


def _publish(session: Session, revision: Revision, entity: Entity, reviewer_id: uuid.UUID) -> None:
    diff = apply_changes(session, entity, revision.patch, source="edit", by_bot=revision.by_bot)
    if not diff:
        raise Conflict("This edit no longer changes anything.")
    revision.diff = diff
    revision.status = "approved"
    revision.reviewer_id = reviewer_id
    revision.reviewed_at = datetime.now(UTC)
    session.flush()
    _changelog(session, revision, entity, diff)


def submit_edit(
    session: Session, actor: Actor, key: str, raw: dict[str, Any], comment: str | None = None
) -> Revision:
    require_writer(actor)
    entity = _load_entity(session, actor, key, lock=True)
    if _changes_the_map(raw) and not actor.is_reviewer:
        raise Forbidden("Only editors and admins can mark spots or turn a map.")
    patch = normalize_patch(entity, raw)
    diff = compute_diff(entity, patch)
    if not diff:
        raise Invalid("The edit changes nothing.")
    if (
        entity.visibility == "public"
        and "eng" in patch.get("name", {})
        and not patch["name"]["eng"]
    ):
        raise Invalid("A public entry needs an English name.")
    if actor.is_bot and (locked := _locked_paths(entity, diff)):
        raise Conflict(
            "Locked by a human edit, a bot cannot change: " + ", ".join(sorted(locked)) + "."
        )
    if not actor.is_reviewer and not actor.is_bot:
        waiting = session.scalar(
            select(func.count())
            .select_from(Revision)
            .where(Revision.author_id == actor.user_id, Revision.status == "pending")
        )
        if waiting >= get_settings().max_pending_per_member:
            raise Conflict(
                "You have a lot of suggestions waiting for review. "
                "Please wait for an editor to look at them before sending more."
            )
    revision = Revision(
        entity_id=entity.id,
        author_id=actor.user_id,
        action="edit",
        status="pending",
        by_bot=actor.is_bot,
        patch=patch,
        comment=_clean_comment(comment),
    )
    session.add(revision)
    session.flush()
    if actor.is_reviewer:
        _publish(session, revision, entity, actor.user_id)
    return revision


def create_entry(
    session: Session,
    actor: Actor,
    kind: str,
    raw: dict[str, Any],
    facts: dict[str, Any] | None = None,
    comment: str | None = None,
) -> tuple[Entity, Revision]:
    require_writer(actor)
    if kind not in ENTITY_KINDS:
        raise Invalid(f"Unknown kind '{kind}'.")
    english = ((raw.get("name") or {}).get("eng") or "").strip()
    if not english:
        raise Invalid("A new page needs an English name.")
    if not slugify(english):
        raise Invalid("The English name needs at least one letter or digit.")
    written = kind in WRITTEN_KINDS
    seed: dict[str, Any] = {}
    allowed = HAND_MADE_FACTS.get(kind, ())
    for field, value in (facts or {}).items():
        if field not in allowed:
            raise Invalid(f"facts.{field}: cannot be set when adding a {kind} by hand")
        try:
            seed[field] = validate_value(kind, field, value)
        except FieldError as exc:
            raise Invalid(f"facts.{exc}") from None
    for field in HAND_MADE_REQUIRED.get(kind, ()):
        if field not in seed:
            raise Invalid(f"facts.{field}: needed to add a {kind}")
    if not written:
        section_clash = session.scalar(
            select(Entity.id).where(
                Entity.kind == kind,
                Entity.visibility == "public",
                func.lower(Entity.name["eng"].astext) == english.lower(),
            )
        )
        if section_clash:
            raise Conflict(f"There is already a {kind} named '{english}'.")
    section = KIND_SECTION[kind]
    last = session.scalar(select(func.max(Entity.catalog_no)).where(Entity.section == section))
    mark = "" if written else COMMUNITY_MARK
    entity = Entity(
        key=f"{kind}.{mark}{uuid.uuid4().hex[:12]}",
        kind=kind,
        section=section,
        catalog_no=(last or 0) + 1,
        visibility="unnamed",
        game=seed,
    )
    session.add(entity)
    session.flush()
    return entity, submit_edit(session, actor, entity.key, raw, comment)


def create_guide(
    session: Session, actor: Actor, raw: dict[str, Any], comment: str | None = None
) -> tuple[Entity, Revision]:
    return create_entry(session, actor, "guide", raw, None, comment)


def _load_revision(session: Session, revision_id: uuid.UUID) -> Revision:
    revision = session.scalar(select(Revision).where(Revision.id == revision_id).with_for_update())
    if revision is None:
        raise NotFound("No such revision.")
    return revision


def _lock_entity(session: Session, entity_id: uuid.UUID) -> Entity:
    return session.scalars(select(Entity).where(Entity.id == entity_id).with_for_update()).one()


def approve(session: Session, actor: Actor, revision_id: uuid.UUID, note: str | None = None):
    require_reviewer(actor)
    revision = _load_revision(session, revision_id)
    if revision.status != "pending":
        raise Conflict(f"This edit is already {revision.status}.")
    revision.review_note = _clean_comment(note) or None
    _publish(session, revision, _lock_entity(session, revision.entity_id), actor.user_id)
    return revision


def reject(session: Session, actor: Actor, revision_id: uuid.UUID, note: str | None) -> Revision:
    require_reviewer(actor)
    note = _clean_comment(note)
    if not note:
        raise Invalid("A rejection needs a note for the author.")
    revision = _load_revision(session, revision_id)
    if revision.status != "pending":
        raise Conflict(f"This edit is already {revision.status}.")
    revision.status = "rejected"
    revision.reviewer_id = actor.user_id
    revision.review_note = note
    revision.reviewed_at = datetime.now(UTC)
    session.flush()
    return revision


def _current_value(entity: Entity, path: str) -> Any:
    head, _, tail = path.partition(".")
    if head == "visibility":
        return entity.visibility
    if head == "override":
        return entity.override.get(tail)
    return (getattr(entity, head) or {}).get(tail)


def revert(
    session: Session, actor: Actor, revision_id: uuid.UUID, comment: str | None = None
) -> Revision:
    require_reviewer(actor)
    original = _load_revision(session, revision_id)
    if original.status != "approved" or not original.diff:
        raise Conflict("Only an applied revision can be reverted.")
    entity = _lock_entity(session, original.entity_id)

    inverse: dict[str, Any] = {}
    for change in original.diff:
        path = change["path"]
        if path == "slug":
            continue
        if _current_value(entity, path) != change["after"]:
            raise Conflict(
                f"'{path}' was changed again after this revision. Revert the later one first."
            )
        head, _, tail = path.partition(".")
        if head == "visibility":
            inverse["visibility"] = change["before"]
        else:
            inverse.setdefault(head, {})[tail] = change["before"]

    now = datetime.now(UTC)
    revision = Revision(
        entity_id=entity.id,
        author_id=actor.user_id,
        action="revert",
        status="approved",
        patch=inverse,
        comment=_clean_comment(comment),
        reviewer_id=actor.user_id,
        reviewed_at=now,
        reverts_id=original.id,
    )
    revision.diff = apply_changes(session, entity, inverse, source="revert")
    session.add(revision)
    original.status = "reverted"
    session.execute(delete(Update).where(Update.revision_id == original.id))
    session.flush()
    return revision


def set_visibility(
    session: Session, actor: Actor, key: str, visibility: str, comment: str | None = None
) -> Revision:
    require_reviewer(actor)
    if visibility not in VISIBILITIES:
        raise Invalid(f"Unknown release state '{visibility}'.")
    entity = _load_entity(session, actor, key, lock=True)
    if entity.visibility == visibility:
        raise Invalid(f"The entry is already {visibility}.")
    now = datetime.now(UTC)
    revision = Revision(
        entity_id=entity.id,
        author_id=actor.user_id,
        action="visibility",
        status="approved",
        patch={"visibility": visibility},
        comment=_clean_comment(comment),
        reviewer_id=actor.user_id,
        reviewed_at=now,
    )
    revision.diff = apply_changes(session, entity, revision.patch, source="visibility")
    session.add(revision)
    session.flush()
    _changelog(session, revision, entity, revision.diff)
    return revision


def _user_payload(user: User | None) -> dict[str, Any] | None:
    if user is None:
        return None
    return {"id": str(user.id), "username": user.username, "isBot": user.is_bot}


def _diff_for_display(entity: Entity, diff: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for change in diff:
        head, _, tail = change["path"].partition(".")
        if head == "override" and entity.game.get(tail) is not None:
            change = {**change, "game": entity.game[tail]}
        elif head == "markers":
            imported = ((entity.game.get("map") or {}).get("spots") or {}).get(tail)
            if imported and not imported.get("held"):
                change = {**change, "game": imported}
        out.append(change)
    return out


def revision_payload(revision: Revision) -> dict[str, Any]:
    entity = revision.entity
    described = {
        "id": entity.key,
        "kind": entity.kind,
        "slug": entity.slug,
        "name": entity.name,
        "visibility": entity.visibility,
    }
    if entity.kind == COMMUNITY_PAGE:
        described["section"] = entity.game.get("section") or ""
        described["sectionSlug"] = slugify(described["section"])
    return {
        "id": str(revision.id),
        "entity": described,
        "action": revision.action,
        "status": revision.status,
        "byBot": revision.by_bot,
        "author": _user_payload(revision.author),
        "comment": revision.comment,
        "patch": revision.patch,
        "diff": _diff_for_display(
            entity,
            revision.diff if revision.diff is not None else compute_diff(entity, revision.patch),
        ),
        "reviewer": _user_payload(revision.reviewer),
        "reviewNote": revision.review_note,
        "revertsId": str(revision.reverts_id) if revision.reverts_id else None,
        "createdAt": revision.created_at.isoformat(),
        "reviewedAt": revision.reviewed_at.isoformat() if revision.reviewed_at else None,
    }


def editor_entity_payload(session: Session, actor: Actor, entity: Entity) -> dict[str, Any]:
    payload = entity_payload(entity, None, show_held=actor.is_reviewer)
    payload["localeLocks"] = entity.locale_locks or {}
    payload["pendingEdits"] = session.scalar(
        select(func.count())
        .select_from(Revision)
        .where(Revision.entity_id == entity.id, Revision.status == "pending")
    )
    return payload


def naming_queue(
    session: Session, actor: Actor, kind: str | None = None, limit: int = 50, offset: int = 0
) -> dict[str, Any]:
    require_reader_of_queue(actor)
    if kind is not None and kind not in ENTITY_KINDS:
        raise Invalid(f"Unknown kind '{kind}'.")
    where = [
        Entity.visibility == "unnamed",
        Entity.kind.not_in(WRITTEN_KINDS),
        Entity.key.not_like(f"%.{COMMUNITY_MARK}%"),
    ]
    if kind:
        where.append(Entity.kind == kind)
    total = session.scalar(select(func.count()).select_from(Entity).where(*where))
    rows = session.scalars(
        select(Entity)
        .where(*where)
        .order_by(Entity.section, Entity.catalog_no)
        .limit(limit)
        .offset(offset)
    )
    return {"total": total, "items": [editor_entity_payload(session, actor, e) for e in rows]}


def get_entity(session: Session, actor: Actor, key: str) -> dict[str, Any]:
    require_reader_of_queue(actor)
    return editor_entity_payload(session, actor, _load_entity(session, actor, key))


def islet_maps(session: Session, actor: Actor) -> list[dict[str, Any]]:
    require_reviewer(actor)
    rows = session.scalars(
        select(Entity)
        .where(Entity.kind == "islet", Entity.visibility == "public", Entity.game.has_key("map"))
        .order_by(Entity.game["zone"]["section"].astext.nulls_last(), Entity.catalog_no, Entity.key)
    )
    return [
        {"id": entity.key, "name": entity.name, **marked_counts(entity.game["map"], entity.markers)}
        for entity in rows
        if entity.game["map"]
    ]


def my_edits(
    session: Session, actor: Actor, status: str | None = None, limit: int = 50, offset: int = 0
) -> list[dict[str, Any]]:
    require_reader_of_queue(actor)
    query = select(Revision).where(Revision.author_id == actor.user_id)
    if status:
        query = query.where(Revision.status == status)
    rows = session.scalars(query.order_by(Revision.created_at.desc()).limit(limit).offset(offset))
    return [revision_payload(r) for r in rows]


def review_queue(
    session: Session, actor: Actor, kind: str | None = None, limit: int = 50, offset: int = 0
) -> list[dict[str, Any]]:
    require_reviewer(actor)
    query = select(Revision).join(Entity).where(Revision.status == "pending")
    if kind:
        query = query.where(Entity.kind == kind)
    rows = session.scalars(query.order_by(Revision.created_at).limit(limit).offset(offset))
    return [revision_payload(r) for r in rows]


def history(session: Session, actor: Actor, key: str) -> list[dict[str, Any]]:
    require_reader_of_queue(actor)
    entity = _load_entity(session, actor, key)
    rows = session.scalars(
        select(Revision)
        .where(Revision.entity_id == entity.id)
        .order_by(Revision.created_at.desc(), Revision.id)
    )
    return [revision_payload(r) for r in rows]
