import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

VISIBILITIES = ("public", "unnamed", "held", "dormant")
ROLES = ("member", "editor", "admin")
REVISION_STATUSES = ("pending", "approved", "rejected", "reverted")
CHANGE_TYPES = ("added", "updated", "corrected", "verified")


class Base(DeclarativeBase):
    pass


def _uuid() -> uuid.UUID:
    return uuid.uuid4()


class Entity(Base):
    __tablename__ = "entities"
    __table_args__ = (
        UniqueConstraint("section", "slug", name="uq_entities_section_slug"),
        UniqueConstraint("section", "catalog_no", name="uq_entities_section_catalog_no"),
        Index("ix_entities_kind_visibility", "kind", "visibility"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    key: Mapped[str] = mapped_column(Text, unique=True)
    game_id: Mapped[str | None] = mapped_column(Text, unique=True)
    kind: Mapped[str] = mapped_column(Text)
    section: Mapped[str] = mapped_column(Text)
    slug: Mapped[str | None] = mapped_column(Text)
    catalog_no: Mapped[int] = mapped_column(Integer)
    visibility: Mapped[str] = mapped_column(Text, default="unnamed")
    added_in_patch: Mapped[str | None] = mapped_column(Text)
    icon: Mapped[str | None] = mapped_column(Text)
    name: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    description: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    notes: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    game: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    override: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    markers: Mapped[dict[str, dict[str, Any]]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    locale_locks: Mapped[dict[str, list[str]]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class SlugHistory(Base):
    __tablename__ = "slug_history"
    __table_args__ = (UniqueConstraint("section", "slug", name="uq_slug_history_section_slug"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("entities.id", ondelete="CASCADE"), index=True
    )
    section: Mapped[str] = mapped_column(Text)
    slug: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    discord_id: Mapped[str | None] = mapped_column(Text, unique=True)
    username: Mapped[str] = mapped_column(Text)
    avatar: Mapped[str | None] = mapped_column(Text)
    role: Mapped[str] = mapped_column(Text, default="member")
    is_bot: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    planet: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    passport_photo: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    passport_show_uid: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false")
    )
    passport_token: Mapped[str | None] = mapped_column(Text, unique=True)
    passport_shape: Mapped[str] = mapped_column(Text, default="wide", server_default=text("'wide'"))
    passport_theme: Mapped[str] = mapped_column(
        Text, default="classic", server_default=text("'classic'")
    )
    passport_recipe: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    passport_prices: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    passport_activities: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )


class UserSession(Base):
    __tablename__ = "sessions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    token_hash: Mapped[str] = mapped_column(Text, unique=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    csrf_token: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship()


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    endpoint: Mapped[str] = mapped_column(Text, unique=True)
    p256dh: Mapped[str] = mapped_column(Text)
    auth: Mapped[str] = mapped_column(Text)
    locale: Mapped[str] = mapped_column(Text, default="eng", server_default=text("'eng'"))
    reset_hour: Mapped[int] = mapped_column(Integer, default=11, server_default=text("11"))
    wants_reset: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    wants_market: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ApiKey(Base):
    __tablename__ = "api_keys"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(Text)
    key_hash: Mapped[str] = mapped_column(Text, unique=True)
    prefix: Mapped[str] = mapped_column(Text)
    scopes: Mapped[list[str]] = mapped_column(JSONB, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    owner: Mapped[User] = relationship()


class Revision(Base):
    __tablename__ = "revisions"
    __table_args__ = (
        Index("ix_revisions_entity_created", "entity_id", "created_at"),
        Index("ix_revisions_status", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entities.id", ondelete="CASCADE"))
    author_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(Text, default="edit")
    status: Mapped[str] = mapped_column(Text, default="pending")
    by_bot: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    patch: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    diff: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB)
    comment: Mapped[str] = mapped_column(Text, default="")
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    review_note: Mapped[str | None] = mapped_column(Text)
    reverts_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("revisions.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    entity: Mapped[Entity] = relationship()
    author: Mapped[User | None] = relationship(foreign_keys=[author_id])
    reviewer: Mapped[User | None] = relationship(foreign_keys=[reviewer_id])


class Update(Base):
    __tablename__ = "updates"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    key: Mapped[str | None] = mapped_column(Text, unique=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("entities.id", ondelete="CASCADE"), index=True
    )
    revision_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("revisions.id", ondelete="CASCADE")
    )
    date: Mapped[date] = mapped_column(Date)
    patch: Mapped[str] = mapped_column(Text, default="")
    change: Mapped[str] = mapped_column(Text)
    summary: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    entity: Mapped[Entity] = relationship()


class Dataset(Base):
    __tablename__ = "datasets"

    key: Mapped[str] = mapped_column(Text, primary_key=True)
    data: Mapped[Any] = mapped_column(JSONB)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class NewsBody(Base):
    __tablename__ = "news_bodies"

    official_id: Mapped[str] = mapped_column(Text, primary_key=True)
    locale: Mapped[str] = mapped_column(Text, primary_key=True)
    raw: Mapped[str] = mapped_column(Text)
    digest: Mapped[str] = mapped_column(Text)
    image: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class SearchSubmission(Base):
    __tablename__ = "search_submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    url_count: Mapped[int] = mapped_column(Integer)


class FriendCard(Base):
    __tablename__ = "friend_cards"
    __table_args__ = (Index("ix_friend_cards_listing", "expires_at", "saved_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    star_code: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    server: Mapped[str] = mapped_column(Text)
    galaxy: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    languages: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    looking_for: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    play_time: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    adult: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CommunityPost(Base):
    __tablename__ = "community_posts"
    __table_args__ = (
        UniqueConstraint("user_id", "kind", name="uq_community_posts_owner_kind"),
        CheckConstraint("kind IN ('event', 'team')", name="ck_community_posts_kind"),
        Index("ix_community_posts_listing", "kind", "expires_at", "saved_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    code: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    link: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    server: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    star_code: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    ends_on: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CatchRecord(Base):
    __tablename__ = "catch_records"
    __table_args__ = (
        UniqueConstraint("user_id", "creature", name="uq_catch_records_owner_creature"),
        CheckConstraint("size_cm > 0", name="ck_catch_records_size"),
        Index("ix_catch_records_ranking", "creature", "size_cm"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    creature: Mapped[str] = mapped_column(Text)
    size_cm: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    anonymous: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class TradeListing(Base):
    __tablename__ = "trade_listings"
    __table_args__ = (
        CheckConstraint("kind IN ('sell', 'wanted')", name="ck_trade_listings_kind"),
        CheckConstraint("quantity > 0", name="ck_trade_listings_quantity"),
        Index("ix_trade_listings_board", "kind", "expires_at", "saved_at"),
        Index("ix_trade_listings_owner", "user_id", "kind"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(Text)
    item: Mapped[str] = mapped_column(Text)
    quantity: Mapped[int] = mapped_column(Integer)
    price: Mapped[int | None] = mapped_column(Integer)
    server: Mapped[str] = mapped_column(Text)
    star_code: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class TradeReport(Base):
    __tablename__ = "trade_reports"
    __table_args__ = (
        UniqueConstraint("listing_id", "reporter_hash", name="uq_trade_reports_reporter"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    listing_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("trade_listings.id", ondelete="CASCADE"), index=True
    )
    reason: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    reporter_hash: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class Question(Base):
    __tablename__ = "questions"
    __table_args__ = (Index("ix_questions_activity", "active_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(Text)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class QuestionReply(Base):
    __tablename__ = "question_replies"
    __table_args__ = (Index("ix_question_replies_thread", "question_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    question_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AskedQuestion(Base):
    __tablename__ = "asked_questions"
    __table_args__ = (
        UniqueConstraint("question_key", "locale", name="uq_asked_questions_key_locale"),
        Index("ix_asked_questions_popular", "hits"),
        Index("ix_asked_questions_signature", "locale", "signature"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    question_key: Mapped[str] = mapped_column(Text)
    locale: Mapped[str] = mapped_column(Text)
    answer: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    sources: Mapped[list[dict[str, str]]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    covered: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    content_version: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    hits: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    signature: Mapped[str | None] = mapped_column(Text)
    via: Mapped[str | None] = mapped_column(Text)
    via_hits: Mapped[dict[str, int]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_asked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AskLog(Base):
    __tablename__ = "ask_log"
    __table_args__ = (
        Index("ix_ask_log_asked_at", "asked_at"),
        Index("ix_ask_log_chat", "chat"),
        Index("ix_ask_log_source_asked_at", "source", "asked_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    asked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    question: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    question_key: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    locale: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(Text)
    via: Mapped[str] = mapped_column(Text, default="none", server_default=text("'none'"))
    answer: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    sources: Mapped[list[str]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    score: Mapped[float | None] = mapped_column(Float)
    ms: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    model_ms: Mapped[int | None] = mapped_column(Integer)
    upstream_ms: Mapped[int | None] = mapped_column(Integer)
    reasoning_tokens: Mapped[int | None] = mapped_column(Integer)
    chat: Mapped[str | None] = mapped_column(Text)
    source: Mapped[str] = mapped_column(Text, default="site", server_default=text("'site'"))
    entry: Mapped[str | None] = mapped_column(Text)
    reported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    report_reason: Mapped[str | None] = mapped_column(Text)
    report_note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    handled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class MarketListing(Base):
    __tablename__ = "market_listings"
    __table_args__ = (
        CheckConstraint(
            "num_nonnulls(user_id, token_hash, owner_ref_hash) = 1",
            name="ck_market_listings_one_owner",
        ),
        Index("ix_market_listings_board", "server", "expires_at", "saved_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    token_hash: Mapped[str | None] = mapped_column(Text, unique=True)
    owner_ref_hash: Mapped[str | None] = mapped_column(Text, unique=True)
    star_code: Mapped[str] = mapped_column(Text)
    server: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    crops: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    shop: Mapped[list[Any]] = mapped_column(JSONB, default=list)
    linked_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    scanned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    crops_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    stock_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    stock_count: Mapped[int | None] = mapped_column(Integer)
    shop_saved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class PlanetScan(Base):
    __tablename__ = "planet_scans"
    __table_args__ = (
        CheckConstraint(
            "num_nonnulls(user_id, token_hash, owner_ref_hash) = 1",
            name="ck_planet_scans_one_owner",
        ),
        Index("ix_planet_scans_state", "state", "checked_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    token_hash: Mapped[str | None] = mapped_column(Text, unique=True)
    owner_ref_hash: Mapped[str | None] = mapped_column(Text, unique=True)
    linked_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    star_code: Mapped[str] = mapped_column(Text)
    server: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    state: Mapped[str] = mapped_column(Text)
    keep: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    automatic: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    job_id: Mapped[int | None] = mapped_column(BigInteger)
    resent: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    position: Mapped[int | None] = mapped_column(Integer)
    wait_seconds: Mapped[int | None] = mapped_column(Integer)
    paused: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    reason: Mapped[str | None] = mapped_column(Text)
    dismissed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    retry_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PlanetKeep(Base):
    __tablename__ = "planet_keeps"
    __table_args__ = (
        CheckConstraint(
            "num_nonnulls(user_id, token_hash, owner_ref_hash) = 1",
            name="ck_planet_keeps_one_owner",
        ),
        Index("ix_planet_keeps_next", "next_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    token_hash: Mapped[str | None] = mapped_column(Text, unique=True)
    owner_ref_hash: Mapped[str | None] = mapped_column(Text, unique=True)
    linked_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    star_code: Mapped[str] = mapped_column(Text)
    server: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    misses: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    kept_since: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    until: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    next_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PlanetKeepFlag(Base):
    __tablename__ = "planet_keep_flags"

    star_code: Mapped[str] = mapped_column(Text, primary_key=True)
    set_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    asked_on: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    tries: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    next_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class PlanetScanPause(Base):
    __tablename__ = "planet_scan_pauses"

    key_mark: Mapped[str] = mapped_column(Text, primary_key=True)
    until: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class PartnerMarket(Base):
    __tablename__ = "partner_markets"

    server: Mapped[str] = mapped_column(Text, primary_key=True)
    planets: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    planets_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    planets_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    stock: Mapped[list[list[int]]] = mapped_column(JSONB, default=list)
    stock_planets: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    stock_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    stock_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    asked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PartnerSellers(Base):
    __tablename__ = "partner_sellers"

    server: Mapped[str] = mapped_column(Text, primary_key=True)
    item_number: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    sellers: Mapped[list[list[Any]]] = mapped_column(JSONB, default=list)
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    until: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AnonymousPassport(Base):
    __tablename__ = "anonymous_passports"
    __table_args__ = (Index("ix_anonymous_passports_expires", "expires_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    token_hash: Mapped[str] = mapped_column(Text, unique=True)
    public_token: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    planet_name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    server: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    star_code: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    uid: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    show_uid: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    neighbor: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    friends: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    shape: Mapped[str] = mapped_column(Text, default="wide", server_default=text("'wide'"))
    theme: Mapped[str] = mapped_column(Text, default="classic", server_default=text("'classic'"))
    photo: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    recipe: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    look: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    frame: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    prices: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    activities: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AnonymousPassportReport(Base):
    __tablename__ = "anonymous_passport_reports"
    __table_args__ = (
        UniqueConstraint("passport_id", "reporter_hash", name="uq_anonymous_passport_reporter"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    passport_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("anonymous_passports.id", ondelete="CASCADE"), index=True
    )
    reason: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    reporter_hash: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class MarketObservation(Base):
    __tablename__ = "market_history"
    __table_args__ = (
        UniqueConstraint(
            "server",
            "kind",
            "item",
            "window_start",
            "planet_hash",
            name="uq_market_history_sighting",
        ),
        CheckConstraint("kind in ('crop', 'shop')", name="ck_market_history_kind"),
        Index("ix_market_history_item", "server", "kind", "item", "window_start"),
        Index("ix_market_history_observed", "observed_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    server: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(Text)
    item: Mapped[str] = mapped_column(Text)
    price: Mapped[int | None] = mapped_column(Integer)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    planet_hash: Mapped[str] = mapped_column(Text)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MarketReport(Base):
    __tablename__ = "market_reports"
    __table_args__ = (
        UniqueConstraint("listing_id", "reporter_hash", name="uq_market_reports_reporter"),
        CheckConstraint("source IN ('site', 'bot')", name="ck_market_reports_source"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    listing_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("market_listings.id", ondelete="CASCADE"), index=True
    )
    reason: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    reporter_hash: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(Text, default="site", server_default=text("'site'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class PageViewDay(Base):
    __tablename__ = "page_view_days"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    path: Mapped[str] = mapped_column(Text, primary_key=True)
    lang: Mapped[str] = mapped_column(Text, primary_key=True)
    views: Mapped[int] = mapped_column(Integer, default=0)


class SearchDay(Base):
    __tablename__ = "search_days"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    query: Mapped[str] = mapped_column(Text, primary_key=True)
    lang: Mapped[str] = mapped_column(Text, primary_key=True)
    searches: Mapped[int] = mapped_column(Integer, default=0)
    empty: Mapped[int] = mapped_column(Integer, default=0)
    clicked: Mapped[int] = mapped_column(Integer, default=0)


class BotReport(Base):
    __tablename__ = "bot_reports"

    name: Mapped[str] = mapped_column(Text, primary_key=True)
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    reported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class CodeReport(Base):
    __tablename__ = "code_reports"
    __table_args__ = (UniqueConstraint("code", "reporter_hash", name="uq_code_reports_reporter"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    code: Mapped[str] = mapped_column(Text, index=True)
    reporter_hash: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AskStickerCount(Base):
    __tablename__ = "ask_sticker_counts"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    sticker: Mapped[str] = mapped_column(Text, primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0)


class Blueprint(Base):
    __tablename__ = "blueprints"
    __table_args__ = (
        CheckConstraint(
            "server IN ('', 'america', 'europe', 'asia', 'tw')", name="ck_blueprints_server"
        ),
        CheckConstraint("kind IN ('blueprint', 'outfit')", name="ck_blueprints_kind"),
        Index("ix_blueprints_listing", "hidden", "created_at"),
        Index("ix_blueprints_kind_listing", "kind", "hidden", "created_at"),
        Index("ix_blueprints_owner", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(Text, default="blueprint", server_default=text("'blueprint'"))
    look: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    server: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    title: Mapped[str] = mapped_column(Text)
    code: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    creator: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    place_tags: Mapped[list[int]] = mapped_column(
        ARRAY(Integer), default=list, server_default=text("'{}'")
    )
    style_tags: Mapped[list[int]] = mapped_column(
        ARRAY(Integer), default=list, server_default=text("'{}'")
    )
    pieces: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'")
    )
    piece_count: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    image: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    images: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    remix_of: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("blueprints.id", ondelete="SET NULL"), nullable=True
    )
    comments: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    likes: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    reports: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    hidden: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintLike(Base):
    __tablename__ = "blueprint_likes"

    blueprint_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("blueprints.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintReport(Base):
    __tablename__ = "blueprint_reports"

    blueprint_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("blueprints.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


def _user_key(**options: Any) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), **options)


class BlueprintCreator(Base):
    __tablename__ = "blueprint_creators"

    user_id: Mapped[uuid.UUID] = _user_key(primary_key=True)
    handle: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[str] = mapped_column(Text)
    bio: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    server: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    galaxy: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    planet_name: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    home_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    greeting: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    languages: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    looking_for: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    play_time: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    adult: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    neighbors: Mapped[list[str]] = mapped_column(
        ARRAY(Text), default=list, server_default=text("'{}'")
    )
    wearing: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default=text("'[]'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintFollow(Base):
    __tablename__ = "blueprint_follows"

    follower_id: Mapped[uuid.UUID] = _user_key(primary_key=True)
    creator_id: Mapped[uuid.UUID] = _user_key(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintCollection(Base):
    __tablename__ = "blueprint_collections"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = _user_key()
    title: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    public: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    is_saved: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintCollectionItem(Base):
    __tablename__ = "blueprint_collection_items"

    collection_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("blueprint_collections.id", ondelete="CASCADE"), primary_key=True
    )
    blueprint_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("blueprints.id", ondelete="CASCADE"), primary_key=True
    )
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintComment(Base):
    __tablename__ = "blueprint_comments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    blueprint_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("blueprints.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID] = _user_key()
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("blueprint_comments.id", ondelete="CASCADE"), nullable=True
    )
    body: Mapped[str] = mapped_column(Text)
    reports: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    hidden: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BlueprintCommentReport(Base):
    __tablename__ = "blueprint_comment_reports"

    comment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("blueprint_comments.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = _user_key(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = _user_key()
    kind: Mapped[str] = mapped_column(Text)
    actor_id: Mapped[uuid.UUID | None] = _user_key(nullable=True)
    blueprint_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("blueprints.id", ondelete="CASCADE"), nullable=True
    )
    comment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("blueprint_comments.id", ondelete="CASCADE"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class OverlayLink(Base):
    __tablename__ = "overlay_links"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    poll_hash: Mapped[str] = mapped_column(Text, unique=True)
    code: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    token_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    port: Mapped[int | None] = mapped_column(Integer)
    grant_hash: Mapped[str | None] = mapped_column(Text)


class OverlayToken(Base):
    __tablename__ = "overlay_tokens"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(Text, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship()


class UninstallFeedback(Base):
    __tablename__ = "uninstall_feedback"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    reason: Mapped[str | None] = mapped_column(Text)
    reason_detail: Mapped[str | None] = mapped_column(Text)
    rating: Mapped[int | None] = mapped_column(Integer)
    improvement: Mapped[str | None] = mapped_column(Text)
    would_return: Mapped[str | None] = mapped_column(Text)
    app_version: Mapped[str | None] = mapped_column(Text)
    lang: Mapped[str | None] = mapped_column(Text)


class StudioCard(Base):
    __tablename__ = "studio_cards"

    code: Mapped[str] = mapped_column(Text, primary_key=True)
    key: Mapped[str] = mapped_column(Text)
    uploader_hash: Mapped[str] = mapped_column(Text, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    removed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))


class ScanEvent(Base):
    __tablename__ = "scan_events"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    source: Mapped[str] = mapped_column(Text)
    signed_in: Mapped[bool] = mapped_column(Boolean, default=False)
    pictures: Mapped[int] = mapped_column(Integer, default=0)
    dress_up: Mapped[int] = mapped_column(Integer, default=0)
    ordinary: Mapped[int] = mapped_column(Integer, default=0)
    by_name: Mapped[int] = mapped_column(Integer, default=0)
    by_icon: Mapped[int] = mapped_column(Integer, default=0)
    by_visual: Mapped[int] = mapped_column(Integer, default=0)
    found_nothing: Mapped[int] = mapped_column(Integer, default=0)
    skipped_covered: Mapped[int] = mapped_column(Integer, default=0)
    confidence: Mapped[float | None] = mapped_column(Float)
    outcome: Mapped[str] = mapped_column(Text)
    duration_ms: Mapped[int | None] = mapped_column(Integer)
    changed: Mapped[int | None] = mapped_column(Integer)


def _link_key(**kwargs: Any) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey("hoyolab_links.user_id", ondelete="CASCADE"), **kwargs)


class HoyolabUsage(Base):
    __tablename__ = "hoyolab_usage"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    day: Mapped[date] = mapped_column(Date)
    calls_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    manual_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    codes_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    links_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    troubles_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    pause_exempt_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HoyolabLink(Base):
    __tablename__ = "hoyolab_links"
    __table_args__ = (
        Index(
            "uq_hoyolab_links_verified_game_uid",
            "game_uid",
            unique=True,
            postgresql_where=text("game_uid IS NOT NULL"),
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    game_uid: Mapped[str | None] = mapped_column(Text)
    region: Mapped[str | None] = mapped_column(Text)
    key_id: Mapped[str] = mapped_column(Text)
    secret: Mapped[bytes] = mapped_column(LargeBinary)
    has_redeem: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    checkin_status: Mapped[str] = mapped_column(
        Text, default="pending", server_default=text("'pending'")
    )
    redeem_status: Mapped[str] = mapped_column(
        Text, default="pending", server_default=text("'pending'")
    )
    checkin_fails: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    redeem_fails: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    checkin_unknowns: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    redeem_unknowns: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    paused_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_checkin_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    last_checkin_day: Mapped[date | None] = mapped_column(Date)
    checkin_tried_day: Mapped[date | None] = mapped_column(Date)
    checkin_skipped_day: Mapped[date | None] = mapped_column(Date)
    auto_checkin: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    auto_redeem: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    notify: Mapped[str] = mapped_column(Text, default="problems", server_default=text("'problems'"))
    source: Mapped[str] = mapped_column(Text, default="site", server_default=text("'site'"))
    consent_version: Mapped[int] = mapped_column(Integer)
    consented_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    excluded_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    excluded_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class HoyolabRedemption(Base):
    __tablename__ = "hoyolab_redemptions"

    user_id: Mapped[uuid.UUID] = _link_key(primary_key=True)
    code: Mapped[str] = mapped_column(Text, primary_key=True, index=True)
    outcome: Mapped[str] = mapped_column(Text)
    retcode: Mapped[int | None] = mapped_column(Integer)
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    next_try_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    tried_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HoyolabJob(Base):
    __tablename__ = "hoyolab_jobs"
    __table_args__ = (Index("ix_hoyolab_jobs_state_created_at", "state", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = _link_key(index=True)
    kind: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(Text)
    code: Mapped[str | None] = mapped_column(Text)
    state: Mapped[str] = mapped_column(Text, default="queued", server_default=text("'queued'"))
    result: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    not_before: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HoyolabNotice(Base):
    __tablename__ = "hoyolab_notices"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    user_id: Mapped[uuid.UUID] = _link_key(index=True)
    kind: Mapped[str] = mapped_column(Text)
    details: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HoyolabWorker(Base):
    __tablename__ = "hoyolab_worker"
    __table_args__ = (CheckConstraint("id = 1", name="ck_hoyolab_worker_single_row"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False, default=1)
    heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    calls_day: Mapped[date | None] = mapped_column(Date)
    calls_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    checkin_calls_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    verify_calls_today: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    paused_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    pause_reason: Mapped[str | None] = mapped_column(Text)
    pauses_in_a_row: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    retired_codes: Mapped[dict[str, str]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
