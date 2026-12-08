import re
import unicodedata

TLDS = (
    "com|net|org|gg|io|me|co|xyz|ru|cn|jp|kr|de|fr|uk|tv|ly|app|dev|info|link|site|top|club|"
    "shop|online|biz|cc|to|us|eu|tw|hk|id|vn|th|br|es|it|tr|in|live|fun|vip|page|store"
)
LINK = re.compile(rf"https?:|://|www\.|discord\.gg|discord\.com|[a-z0-9]\.(?:{TLDS})(?![a-z0-9])")
HIDDEN_CATEGORIES = ("Cc", "Cf", "Zl", "Zp", "Co", "Cs", "Cn")
STACKED_MARKS = re.compile(
    "[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{2,}"
)
DOT_LOOKALIKES = str.maketrans(dict.fromkeys("\u3002\uff61\u2024\u00b7\u2027", "."))


def tidy(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).split())


def has_unusable_characters(text: str) -> bool:
    hidden = any(unicodedata.category(char) in HIDDEN_CATEGORIES for char in text)
    return hidden or bool(STACKED_MARKS.search(text))


def contact_objection(text: str) -> str | None:
    if "@" in text:
        return "cannot have an @ mention"
    if LINK.search(text.lower().translate(DOT_LOOKALIKES)):
        return "cannot have a link or a web address"
    return None
