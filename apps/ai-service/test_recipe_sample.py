import json
import unittest
from recipe_sample import generate

DOCUMENT = {"results": {"items": [{"type": "pronunciation", "start_time": "1", "end_time": "2", "alternatives": [{"content": "नमक"}]}]}}

class Client:
    def __init__(self, response): self.response = response
    def converse(self, **kwargs): return {"stopReason": "end_turn", "output": {"message": {"content": [{"text": json.dumps(self.response)}]}}, "usage": {}}

class RecipeSampleTest(unittest.TestCase):
    def test_attaches_real_source_words(self):
        candidate = {"title": "Test", "ingredients": [{"name": "salt", "spoken_quantity": None, "source_item_ids": [0]}], "steps": [{"text": "Add salt", "source_item_ids": [0]}], "uncertainties": []}
        output = generate(DOCUMENT, Client(candidate))
        self.assertEqual(output["candidate"]["steps"][0]["source_excerpts"][0]["start"], "1")
        self.assertTrue(output["requires_review"])

    def test_rejects_invented_word_id(self):
        with self.assertRaises(ValueError):
            generate(DOCUMENT, Client({"title": "Test", "ingredients": [], "steps": [{"text": "Mix", "source_item_ids": [100]}]}))

if __name__ == "__main__": unittest.main()
