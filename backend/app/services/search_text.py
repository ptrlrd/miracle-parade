import re
from typing import Annotated

from pydantic import AfterValidator

QUOTE_MARKS = '"“”„‟«»‹›「」『』〝〞〟＂《》〈〉【】〔〕（）［］*<>{}|~…–—'
_MARKS = re.compile(f"[{re.escape(QUOTE_MARKS)}]+")
_BREAKS = re.compile(r"[\t-\r]+")
_CONTROLS = re.compile(r"[\x00-\x1f\x7f-\x9f]")
_EDGES = "'’‘‚‛`´＇ "


def has_controls(text: str) -> bool:
    return _CONTROLS.search(_BREAKS.sub("", text)) is not None


def without_controls(text: str) -> str:
    return _CONTROLS.sub("", _BREAKS.sub(" ", text))


TypedQuery = Annotated[str, AfterValidator(without_controls)]


def plain_query(text: str) -> str:
    words = (word.strip(_EDGES) for word in _MARKS.sub(" ", text).split())
    return " ".join(word for word in words if word)
