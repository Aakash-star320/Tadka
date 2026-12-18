import unittest
from unittest.mock import Mock

from assistant_core import answer_question

INSTRUCTIONS = [{"id": f"step-{i}", "evidenceIds": [f"speech-{i}"]} for i in range(4)]
EVIDENCE = [{"id": f"speech-{i}", "kind": "contributor_speech", "excerpt": f"spoken {i}", "timestamp": {"startSeconds": i + 1, "endSeconds": i + 1.5}} for i in range(4)] + [{"id": "visual-0", "kind": "ai_inference", "excerpt": "Suggested amount shown in the recipe"}]
INGREDIENTS = [{"id": "ingredient-0", "position": 1, "name": "salt", "quantity": {"displayText": "thoda sa", "originalSpokenText": "thoda sa", "source": "contributor_speech", "certainty": "confirmed", "evidenceIds": ["speech-0"]}, "aiQuantitySuggestion": {"displayText": "1/4 tsp", "rationale": "Visible text", "certainty": "probable", "evidenceIds": ["visual-0"]}}]


def visual_plan(count):
    return {"mode": "visual", "recipe_refs": [], "evidence_ids": [], "visual_checks": [{"instruction_id": f"step-{i}", "evidence_id": f"speech-{i}", "question": f"What happens at step {i}?"} for i in range(count)]}


class AssistantCoreTest(unittest.TestCase):
    def test_gemini_can_answer_from_saved_recipe_quantity_with_provenance(self):
        analyzer = Mock()
        context = {}
        def planner(question, ingredients, instructions, evidence):
            context.update(question=question, ingredients=ingredients, instructions=instructions, evidence=evidence)
            return {"mode": "answer", "answer": "The contributor says ‘thoda sa’; the recipe has a probable AI suggestion of 1/4 tsp.", "recipe_refs": [{"item_type": "ingredient", "item_id": "ingredient-0", "field": "quantity"}, {"item_type": "ingredient", "item_id": "ingredient-0", "field": "ai_quantity_suggestion"}], "evidence_ids": ["speech-0"]}
        result = answer_question("How much salt?", INGREDIENTS, INSTRUCTIONS, EVIDENCE, planner, analyzer, Mock())
        self.assertEqual(result["status"], "answered")
        self.assertEqual(result["sources"][0]["value"], "thoda sa")
        self.assertEqual(result["sources"][0]["provenance"], "contributor_speech")
        self.assertEqual(result["sources"][1]["value"], "1/4 tsp")
        self.assertEqual(result["sources"][1]["provenance"], "ai_inference")
        self.assertEqual(context["ingredients"], INGREDIENTS)
        self.assertEqual(context["instructions"], INSTRUCTIONS)
        self.assertEqual(context["evidence"], EVIDENCE)
        analyzer.assert_not_called()

    def test_multiple_checks_get_separate_questions_and_trusted_times(self):
        analyzer = Mock(side_effect=lambda check: {"status": "answered", "observation": check["question"]})
        synth = Mock(return_value="Supported visual answer")
        result = answer_question("Two things?", INGREDIENTS, INSTRUCTIONS, EVIDENCE, lambda *_: visual_plan(2), analyzer, synth)
        self.assertEqual(result["status"], "answered")
        self.assertEqual([item["speech_start"] for item in result["sources"]], [1, 2])
        self.assertEqual({call.args[0]["question"] for call in analyzer.call_args_list}, {"What happens at step 0?", "What happens at step 1?"})

    def test_over_limit_refuses_without_visual_calls(self):
        analyzer = Mock()
        result = answer_question("Too broad", INGREDIENTS, INSTRUCTIONS, EVIDENCE, lambda *_: visual_plan(4), analyzer, Mock())
        self.assertEqual(result["status"], "too_many_instructions")
        analyzer.assert_not_called()

    def test_unlinked_evidence_is_rejected(self):
        plan = visual_plan(1)
        plan["visual_checks"][0]["evidence_id"] = "speech-1"
        analyzer = Mock()
        with self.assertRaises(ValueError): answer_question("Question", INGREDIENTS, INSTRUCTIONS, EVIDENCE, lambda *_: plan, analyzer, Mock())
        analyzer.assert_not_called()

    def test_partial_and_unavailable_visual_results_are_not_fabricated(self):
        def analyze(check):
            if check["instruction_id"] == "step-1": raise RuntimeError("provider failed")
            return {"status": "answered", "observation": "Mixes dough"}
        result = answer_question("Question", INGREDIENTS, INSTRUCTIONS, EVIDENCE, lambda *_: visual_plan(2), analyze, lambda *_: "One part is visible; the other is unclear.")
        self.assertEqual(result["status"], "partial")
        self.assertEqual(result["sources"][1]["status"], "insufficient_evidence")
