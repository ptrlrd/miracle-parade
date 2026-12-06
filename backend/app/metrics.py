from prometheus_client import Counter

from app.kinds import ENTITY_KINDS

entity_views = Counter("mp_entity_views_total", "Detail lookups of one entry", ["kind", "surface"])
list_views = Counter("mp_list_views_total", "List requests per kind", ["kind", "surface"])
search_queries = Counter(
    "mp_search_queries_total",
    "Searches, by language and whether anything was found",
    ["lang", "outcome"],
)
exports = Counter("mp_exports_total", "Whole-dataset downloads from /v1/export")
rate_limited = Counter("mp_rate_limited_total", "Requests refused by a rate limit", ["surface"])
edits = Counter(
    "mp_edits_total",
    "Editing actions: submitted, published, approved, rejected, reverted, created",
    ["action", "kind"],
)


def surface(path: str) -> str:
    return "v1" if path.startswith("/v1") else "site"


def kind_label(kind: str) -> str:
    return kind if kind in ENTITY_KINDS else "other"
