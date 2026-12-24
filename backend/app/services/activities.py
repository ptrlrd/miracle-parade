from app.services.editing import Invalid

ACTIVITY_IDS = (
    "decorating",
    "blueprints",
    "farming",
    "flowerBreeding",
    "bugCatching",
    "fishing",
    "beachcombing",
    "cooking",
    "outfits",
    "photography",
    "visitingFriends",
    "bazaarGames",
)
MAX_ACTIVITIES = 3
ID_ECHO = 40


def checked_activities(ids: list[str]) -> list[str]:
    if len(ids) > MAX_ACTIVITIES:
        raise Invalid(f"Pick up to {MAX_ACTIVITIES} hobbies.")
    if len(set(ids)) != len(ids):
        raise Invalid("Each hobby can be picked once.")
    unknown = [each for each in ids if each not in ACTIVITY_IDS]
    if unknown:
        raise Invalid(f"'{unknown[0][:ID_ECHO]}' is not a hobby.")
    return list(ids)
