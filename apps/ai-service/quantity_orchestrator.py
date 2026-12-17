"""Provider-independent orchestration for ambiguous-quantity candidates.

The development worker does not yet create real transcripts or candidates. This
boundary can be called by the future candidate pipeline after those inputs are
validated. It never marks an AI result as contributor speech or persists it.
"""

from pathlib import Path
from typing import Any, Callable, Iterable, TypedDict


class QuantityRequest(TypedDict):
    """One already-identified ambiguous quantity and its speech timestamps."""

    id: str
    ingredient: str
    spoken_text: str
    phrase_start: float
    phrase_end: float


QuantityAnalyzer = Callable[[Path, float, float, str, str], Any]


def analyze_quantities(
    video_path: Path,
    requests: Iterable[QuantityRequest],
    analyzer: QuantityAnalyzer,
) -> list[dict[str, Any]]:
    """Analyze each candidate separately without overwriting spoken wording.

    A provider failure affects only that candidate. Provider errors can include
    private paths or request details, so they must not be returned to clients.
    """
    results = []
    for request in requests:
        result: dict[str, Any] = {
            "id": request["id"],
            "ingredient": request["ingredient"],
            "spoken_text": request["spoken_text"],
            "phrase_start": request["phrase_start"],
            "phrase_end": request["phrase_end"],
        }
        try:
            observation = analyzer(
                video_path,
                request["phrase_start"],
                request["phrase_end"],
                request["spoken_text"],
                request["ingredient"],
            )
        except Exception:
            result.update(status="analysis_unavailable", visual_result=None)
        else:
            result.update(status="analyzed", visual_result=observation)
        results.append(result)
    return results
