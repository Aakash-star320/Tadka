"""Locate transcript-grounded ambiguous ingredient phrases for visual analysis."""
from __future__ import annotations

import math
import re
import unicodedata


def _tokens(value: str) -> list[str]:
    text = unicodedata.normalize("NFKC", value).casefold()
    return re.findall(r"[^\W_]+(?:[\u0900-\u097f]*[^\W_]*)*", text, re.UNICODE)


def _matches(words: list[dict], phrase: str) -> list[tuple[int, int]]:
    target = _tokens(phrase)
    if not target:
        return []
    matches = []
    for begin in range(len(words)):
        combined = []
        for end in range(begin, min(len(words), begin + len(target) + 2)):
            if end > begin and words[end]["start"] - words[end - 1]["end"] > 1.5:
                break
            combined.extend(_tokens(words[end]["text"]))
            if combined == target:
                matches.append((begin, end))
                break
            if len(combined) >= len(target):
                break
    return matches


def build_quantity_requests(candidate: dict) -> list[dict]:
    """Use only cited transcript words and never invent speech timestamps.

    When a phrase or ingredient cannot be matched unambiguously, leave it for
    user review instead of selecting an unsupported moment in the recording.
    """
    requests = []
    for index, ingredient in enumerate(candidate.get("ingredients", [])):
        if not isinstance(ingredient, dict) or ingredient.get("ambiguous_quantity") is not True:
            continue
        name, quantity = ingredient.get("name"), ingredient.get("spoken_quantity")
        if not isinstance(name, str) or not name.strip() or (quantity is not None and not isinstance(quantity, str)):
            continue
        word_map = {}
        for excerpt in ingredient.get("source_excerpts", []):
            if not isinstance(excerpt, dict):
                continue
            for word in excerpt.get("words", []):
                try:
                    identifier, text = word["id"], word["text"]
                    start, end = float(word["start"]), float(word["end"])
                    if type(identifier) is not int or not isinstance(text, str) or not math.isfinite(start) or not math.isfinite(end) or start < 0 or end <= start:
                        continue
                    word_map[identifier] = {"id": identifier, "text": text, "start": start, "end": end}
                except (KeyError, TypeError, ValueError):
                    continue
        words = sorted(word_map.values(), key=lambda word: (word["start"], word["id"]))
        names = _matches(words, name)
        quantities = _matches(words, quantity) if quantity and quantity.strip() else []
        if quantity and quantity.strip():
            pairs = []
            for q0, q1 in quantities:
                for n0, n1 in names:
                    lo, hi = min(q0, n0), max(q1, n1)
                    if words[hi]["end"] - words[lo]["start"] <= 4 and all(words[i]["start"] - words[i - 1]["end"] <= 1.5 for i in range(lo + 1, hi + 1)):
                        pairs.append((hi - lo, lo, hi))
            pairs.sort()
            if not pairs or (len(pairs) > 1 and pairs[0][0] == pairs[1][0] and pairs[0][1:] != pairs[1][1:]):
                continue
            _, lo, hi = pairs[0]
        else:
            if len(names) != 1:
                continue
            lo, hi = names[0]
        requests.append({"id": str(index), "ingredient": name,
                         "spoken_text": " ".join(word["text"] for word in words[lo:hi + 1]),
                         "phrase_start": words[lo]["start"], "phrase_end": words[hi]["end"]})
    return requests
