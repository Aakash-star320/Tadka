"""Internal, provider-independent routing for recipe-grounded questions.

The caller must load recipe evidence under the authenticated owner and enforce
the repository's media privacy boundary before supplying a visual analyzer.
This module does not open files, call external services, or expose an API.
"""
from __future__ import annotations

import math
from concurrent.futures import ThreadPoolExecutor

MAX_CLIPS = 3


def _text(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValueError("Invalid assistant input")
    return value.strip()


def _recipe_source(ref, ingredient_map, instruction_map):
    if not isinstance(ref, dict):
        raise ValueError("Invalid recipe source")
    item_type, item_id, field = ref.get("item_type"), ref.get("item_id"), ref.get("field")
    if item_type == "ingredient" and item_id in ingredient_map:
        item = ingredient_map[item_id]
        allowed = {
            "name": (item.get("name"), None, None, None, []),
            "preparation_note": (item.get("preparationNote"), None, None, None, item.get("evidenceIds", [])),
        }
        quantity = item.get("quantity") or {}
        suggestion = item.get("aiQuantitySuggestion") or {}
        allowed["quantity"] = (quantity.get("displayText"), quantity.get("source"), quantity.get("certainty"), None, quantity.get("evidenceIds", []))
        allowed["ai_quantity_suggestion"] = (suggestion.get("displayText"), "ai_inference" if suggestion else None, suggestion.get("certainty"), suggestion.get("rationale"), suggestion.get("evidenceIds", []))
        value, provenance, certainty, rationale, evidence_ids = allowed.get(field, (None, None, None, None, []))
        label = item.get("name", "Ingredient")
    elif item_type == "instruction" and item_id in instruction_map:
        item = instruction_map[item_id]
        allowed = {
            "text": item.get("text"),
            "tip": item.get("tip"),
            "visual_cue": item.get("visualCue"),
        }
        value = allowed.get(field)
        provenance, certainty, rationale, evidence_ids = None, None, None, item.get("evidenceIds", [])
        label = f"Step {item.get('position', '')}".strip()
    else:
        raise ValueError("Unknown recipe source")
    if not isinstance(value, str) or not value.strip() or len(value) > 8000:
        raise ValueError("Recipe source has no value")
    if not isinstance(evidence_ids, list):
        evidence_ids = []
    source = {
        "kind": "recipe_field", "recipe_item_type": item_type, "item_id": item_id,
        "field": field, "label": label, "value": value,
    }
    if provenance: source["provenance"] = provenance
    if certainty: source["certainty"] = certainty
    if rationale: source["rationale"] = rationale
    if evidence_ids: source["evidence_ids"] = evidence_ids
    return source


def _recipe_sources(refs, ingredient_map, instruction_map):
    if not isinstance(refs, list) or len(refs) > 30:
        raise ValueError("Invalid recipe sources")
    output, seen = [], set()
    for ref in refs:
        source = _recipe_source(ref, ingredient_map, instruction_map)
        key = (source["recipe_item_type"], source["item_id"], source["field"])
        if key not in seen:
            output.append(source)
            seen.add(key)
    return output


def answer_question(question, ingredients, instructions, evidence, planner, visual_analyzer, synthesizer):
    """Ask Gemini to use saved recipe context and, when needed, up to three clips.

    The planner provides IDs and focused questions, never timestamps. Every
    visual check must reference speech evidence linked to its instruction.
    Provider failures do not become guesses, and >3 checks run no visual calls.
    """
    question = _text(question, 2000)
    ingredient_map = {item["id"]: item for item in ingredients if item.get("id")}
    instruction_map = {item["id"]: item for item in instructions}
    speech = {item["id"]: item for item in evidence if item.get("kind") == "contributor_speech" and item.get("excerpt")}
    plan = planner(question, ingredients, instructions, evidence)
    if not isinstance(plan, dict) or plan.get("mode") not in ("answer", "visual", "unavailable"):
        raise ValueError("Invalid assistant plan")
    if plan["mode"] == "unavailable":
        return {"status": "insufficient_evidence", "answer": "I couldn't find enough information in this recipe video to answer.", "sources": []}
    recipe_sources = _recipe_sources(plan.get("recipe_refs", []), ingredient_map, instruction_map)
    ids = plan.get("evidence_ids", [])
    if not isinstance(ids, list) or len(ids) > 20 or any(not isinstance(i, str) or i not in speech for i in ids):
        return {"status": "insufficient_evidence", "answer": "I couldn't find enough information in this recipe video to answer.", "sources": []}
    speech_sources = [speech[i] for i in dict.fromkeys(ids)]
    speech_citations = [{"kind": "speech", "evidence_id": item["id"], "timestamp": item.get("timestamp")} for item in speech_sources]
    if plan["mode"] == "answer":
        if not recipe_sources and not speech_citations:
            raise ValueError("An answer must cite recipe or speech evidence")
        answer = _text(plan.get("answer"), 8000)
        return {"status": "answered", "answer": answer, "sources": recipe_sources + speech_citations}
    if plan["mode"] == "visual":
        pass
    else:
        raise ValueError("Invalid assistant mode")
    checks = plan.get("visual_checks")
    if not isinstance(checks, list) or not checks:
        raise ValueError("Invalid visual checks")
    if len(checks) > MAX_CLIPS:
        return {"status": "too_many_instructions", "answer": "This question needs more than three parts of the video. Please ask about a smaller part.", "sources": []}
    work = []
    seen = set()
    for check in checks:
        if not isinstance(check, dict):
            raise ValueError("Invalid visual check")
        instruction_id, evidence_id = check.get("instruction_id"), check.get("evidence_id")
        if not isinstance(instruction_id, str) or not isinstance(evidence_id, str) or instruction_id not in instruction_map or evidence_id not in speech or instruction_id in seen:
            raise ValueError("Invalid visual evidence")
        instruction = instruction_map[instruction_id]
        item = speech[evidence_id]
        if evidence_id not in instruction.get("evidenceIds", []):
            raise ValueError("Evidence is not linked to instruction")
        timestamp = item.get("timestamp") or {}
        start, end = timestamp.get("startSeconds"), timestamp.get("endSeconds")
        if any(isinstance(v, bool) or not isinstance(v, (float, int)) or not math.isfinite(v) for v in (start, end)) or start < 0 or end <= start:
            raise ValueError("Invalid speech timestamp")
        seen.add(instruction_id)
        work.append({"instruction_id": instruction_id, "evidence_id": evidence_id, "question": _text(check.get("question"), 2000), "spoken_excerpt": item["excerpt"], "speech_start": start, "speech_end": end})

    def run(check):
        try:
            result = visual_analyzer(check)
            if not isinstance(result, dict) or result.get("status") not in ("answered", "insufficient_evidence"):
                raise ValueError("Invalid visual response")
            if result["status"] == "answered":
                return {**check, "status": "answered", "observation": _text(result.get("observation"), 4000)}
        except Exception:
            pass
        return {**check, "status": "insufficient_evidence"}

    with ThreadPoolExecutor(max_workers=MAX_CLIPS) as pool:
        results = list(pool.map(run, work))
    if not speech_sources and not recipe_sources and all(item["status"] == "insufficient_evidence" for item in results):
        return {"status": "insufficient_evidence", "answer": "I couldn't find enough visual evidence in those video clips.", "sources": results}
    answer = _text(synthesizer(question, ingredients, instructions, evidence, recipe_sources, speech_sources, results), 8000)
    citations = recipe_sources + speech_citations
    return {"status": "partial" if any(item["status"] != "answered" for item in results) else "answered", "answer": answer, "sources": citations + results}
