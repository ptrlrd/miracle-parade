import re
from typing import Any

DATA_INDEX_PATH = "/systems"

RETIRED_TABLE_PATHS = {
    "flower-breeding": "/tools/flower-breeding",
    "redeem-codes": "/redeemable-codes",
    "minicorner-tags": "/minicorner",
    "outfit-sets": "/outfit-sets",
    "greenmarket-crops": "/greennote#gn-selling",
    "bond-levels": "/neighbors#bond-levels",
    "friendship": "/neighbors#friendship",
    "letters": "/neighbors#letters",
    "luca-fruits": "/neighbors#luca-fruits",
    "neighbor-homes": "/neighbors#homi-decor",
    "neighbor-keepsakes": "/neighbors#keepsakes",
    "neighbor-planner": "/neighbors#planner",
    "neighbor-requests": "/neighbors#requests",
    "neighbor-routines": "/neighbors#routines",
    "neighbor-services": "/neighbors#services",
    "neighbor-stories": "/neighbors#stories",
    "quests": "/memos",
    "reactions": "/neighbors#reactions",
    "traffic-quiz": "/neighbors/harpeno#data-traffic-quiz",
    "icons": "/images#icons",
    "furniture-sets": "/furniture-sets",
    "catching": "/gallery#how-catching-works",
    "creature-sizes": "/gallery#creature-sizes",
    "creature-trivia": "/gallery/trivia",
    "omni-gallery": "/gallery#omni-gallery",
    "omnidex": "/gallery#omnidex-ranks",
    "drops": "/gallery#drops",
    "crop-grades": "/greennote#crops",
    "farming": "/greennote#grades",
    "growth-stages": "/greennote#stages",
    "hair-dye": "/tools/flower-breeding#hair-dye",
    "events": "/calendar#events",
    "luca-arbor": "/tools/luca-arbor-planner#luca-arbor-nodes",
    "furniture-dyeing": "/furniture#dyeing",
    "home-rating": "/guides/home-rating#home-rating-data",
    "upgrades": "/guides/house-upgrades#upgrades-data",
    "vignettes": "/vignettes",
    "ranks-and-collectibles": "/minicorner#ranks",
    "achievements": "/achievements",
    "titles": "/achievements#titles",
    "daily-tasks": "/dailies#footprints",
    "weather": "/guides/weather-and-snow#weather-data",
    "cooking": "/recipes",
    "shops": "/shops",
    "currencies": "/currencies",
    "item-sources": "/items",
    "rhythm-game": "/beat-boogie",
    "islets": "/starsea",
    "galaxy-comparison": "/starsea#galaxy-comparison",
    "voyage-companions": "/neighbors#planner",
    "starsea-call-pools": "/starsea-call",
    "season-of-snowfall": "/guides/season-of-snowfall",
}

RETIRED_SECTION_PATHS = {
    "ranks-and-collectibles/stardash-delivery-skill": "/dailies#stardash",
    "ranks-and-collectibles/archiboo-colors": "/currencies#archiboos",
    "ranks-and-collectibles/archiboo-status": "/currencies#archiboos",
    "ranks-and-collectibles/ground-decals": "/furniture#ground-decals",
    "ranks-and-collectibles/tool-skins": "/items",
    "cooking/chef-levels": "/recipes#chef-levels",
    "cooking/proficiency": "/recipes#proficiency",
    "cooking/miracle-feasts": "/recipes#miracle-feasts",
    "cooking/miracle-feast-chance": "/recipes#miracle-feast-chance",
    "cooking/cookware": "/recipes#cookware",
    "cooking/meal-effects": "/recipes#meal-effects",
    "shops/glenn-outfits": "/shops/glenns-goods#glenn-outfits",
    "shops/glenn-tops": "/shops/glenns-goods#glenn-tops",
    "shops/glenn-bottoms": "/shops/glenns-goods#glenn-bottoms",
    "shops/glenn-footwear": "/shops/glenns-goods#glenn-footwear",
    "shops/glenn-socks": "/shops/glenns-goods#glenn-socks",
    "shops/glenn-accessories": "/shops/glenns-goods#glenn-accessories",
    "shops/glenn-hats": "/shops/glenns-goods#glenn-hats",
    "shops/glenn-furniture": "/shops/glenns-goods#glenn-furniture",
    "shops/glenn-home-goods": "/shops/glenns-goods#glenn-home-goods",
    "shops/glenn-flooring": "/shops/glenns-goods#glenn-flooring",
    "shops/glenn-walls": "/shops/glenns-goods#glenn-walls",
    "shops/glenn-dividers": "/shops/glenns-goods#glenn-dividers",
    "shops/glenn-fences": "/shops/glenns-goods#glenn-fences",
    "shops/glenn-garden-walls": "/shops/glenns-goods#glenn-garden-walls",
    "shops/glenn-paths": "/shops/glenns-goods#glenn-paths",
    "shops/glenn-themed-set": "/shops/glenns-goods#glenn-themed-set",
    "shops/glenn-supplies": "/shops/glenns-goods#glenn-supplies",
    "shops/glenn-offers": "/shops/glenns-goods#glenn-offers",
    "shops/glenn-flower-tree-seeds": "/shops/glenns-goods#glenn-flower-tree-seeds",
    "shops/glenn-crop-seeds-daily": "/shops/glenns-goods#glenn-crop-seeds-daily",
    "shops/glenn-crop-seeds": "/shops/glenns-goods#glenn-crop-seeds",
    "shops/glenn-inspo-boxes": "/shops/glenns-goods#glenn-inspo-boxes",
    "shops/loomix-starter-picks": "/shops/loomix-mart#loomix-starter-picks",
    "shops/loomix-featured-outfits": "/shops/loomix-mart#loomix-featured-outfits",
    "shops/loomix-tops": "/shops/loomix-mart#loomix-tops",
    "shops/loomix-bottoms": "/shops/loomix-mart#loomix-bottoms",
    "shops/loomix-hats": "/shops/loomix-mart#loomix-hats",
    "shops/loomix-footwear": "/shops/loomix-mart#loomix-footwear",
    "shops/loomix-socks-accessories": "/shops/loomix-mart#loomix-socks-accessories",
    "shops/loomix-hairstyles": "/shops/loomix-mart#loomix-hairstyles",
    "shops/loomix-eye-styles": "/shops/loomix-mart#loomix-eye-styles",
    "shops/loomix-inspo-cards": "/shops/loomix-mart#loomix-inspo-cards",
    "shops/loomix-umbrellas": "/shops/loomix-mart#loomix-umbrellas",
    "shops/loomix-trendy-picks": "/shops/loomix-mart#loomix-trendy-picks",
    "shops/loomix-stellar-paths": "/shops/loomix-mart#loomix-stellar-paths",
    "shops/loomix-event-starry-surprise": "/shops/loomix-mart#loomix-event-starry-surprise",
    "shops/loomix-star-anchor": "/shops/loomix-mart#loomix-star-anchor",
    "shops/prize-kiosk-81": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-81",
    "shops/prize-kiosk-82": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-82",
    "shops/prize-kiosk-83": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-83",
    "shops/prize-kiosk-84": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-84",
    "shops/wardrobe": "/shops/neighbor-wardrobe#wardrobe",
    "shops/wardrobe-winter-banquet": "/shops/neighbor-wardrobe#wardrobe-winter-banquet",
    "rhythm-game/songs": "/beat-boogie#songs",
    "rhythm-game/ranks": "/beat-boogie#ranks",
    "rhythm-game/jelly-rewards": "/beat-boogie#jelly-rewards",
    "rhythm-game/limits": "/beat-boogie#limits",
    "rhythm-game/after-limit": "/beat-boogie#after-limit",
    "currencies/exchange": "/currencies/lucasprout#currency-exchange",
    "currencies/packs": "/currencies/starberry#currency-packs",
    "islets/hexia-h83": "/starsea#hexia-h83",
    "islets/season-of-snowfall-h84": "/starsea#season-of-snowfall-h84",
    "islets/taffeh-t31": "/starsea#taffeh-t31",
    "islets/encounters": "/starsea#encounters",
    "galaxy-comparison/planet-choice": "/starsea#planet-choice",
    "galaxy-comparison/starmap-neighbors": "/starsea#starmap-neighbors",
    "galaxy-comparison/planet-exclusive-creatures": "/starsea#planet-exclusive-creatures",
    "galaxy-comparison/islet-specialty-creatures": "/starsea#islet-specialty-creatures",
    "voyage-companions/skills": "/neighbors#planner",
    "starsea-call-pools/pool-10001": "/starsea-call#pool-10001",
    "starsea-call-pools/exchange-10001": "/starsea-call#exchange-10001",
    "starsea-call-pools/pool-10002": "/starsea-call#pool-10002",
    "starsea-call-pools/exchange-10002": "/starsea-call#exchange-10002",
    "starsea-call-pools/pool-10003": "/starsea-call#pool-10003",
    "starsea-call-pools/exchange-10003": "/starsea-call#exchange-10003",
    "starsea-call-pools/pool-10004": "/starsea-call#pool-10004",
    "starsea-call-pools/exchange-10004": "/starsea-call#exchange-10004",
    "starsea-call-pools/pool-10005": "/starsea-call#pool-10005",
    "starsea-call-pools/exchange-10005": "/starsea-call#exchange-10005",
    "starsea-call-pools/pool-10006": "/starsea-call#pool-10006",
    "starsea-call-pools/exchange-10006": "/starsea-call#exchange-10006",
    "season-of-snowfall/neighbor-keepsakes": "/guides/season-of-snowfall#neighbor-keepsakes",
    "season-of-snowfall/wonder-keepsakes": "/guides/season-of-snowfall#wonder-keepsakes",
    "season-of-snowfall/omnidex": "/guides/season-of-snowfall#omnidex",
    "season-of-snowfall/story": "/guides/season-of-snowfall#story",
    "season-of-snowfall/travel-pass": "/guides/season-of-snowfall#travel-pass",
}


def table_path(key: str, section: str | None = None) -> str:
    own = RETIRED_SECTION_PATHS.get(f"{key}/{section}") if section else None
    if own:
        return own
    retired = RETIRED_TABLE_PATHS.get(key)
    if retired:
        return retired
    return DATA_INDEX_PATH


RENAMED_TABLES = {"crop-rules": "farming"}
OLD_TABLE_LINK = re.compile(
    r"(?<![\w@./-])"
    r"(?P<origin>https://miracleparade\.com)?"
    r"(?P<locale>/[a-z]{3})?"
    r"/data(?:/(?P<key>[a-z0-9-]+)(?:\.json)?)?"
    r"(?:#(?P<section>[\w-]+))?"
    r"(?=$|[)\s\"'])"
)


def _current(found: re.Match[str]) -> str:
    key = found["key"] or ""
    path = table_path(RENAMED_TABLES.get(key, key), found["section"])
    return f"{found['origin'] or ''}{found['locale'] or ''}{path}"


def with_current_links(value: Any) -> Any:
    if isinstance(value, str):
        return OLD_TABLE_LINK.sub(_current, value) if "/data" in value else value
    if isinstance(value, dict):
        return {key: with_current_links(child) for key, child in value.items()}
    if isinstance(value, list):
        return [with_current_links(child) for child in value]
    return value
