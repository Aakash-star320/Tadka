import unittest
from quantity_requests import build_quantity_requests


def word(index, text, start, end):
    return {"id": index, "text": text, "start": str(start), "end": str(end)}


class QuantityRequestsTest(unittest.TestCase):
    def test_uses_cited_exact_hindi_words_and_times(self):
        candidate = {"ingredients": [{"name": "नमक", "spoken_quantity": "थोड़ा सा", "ambiguous_quantity": True,
                     "source_excerpts": [{"words": [word(1, "थोड़ा", 25.079, 25.319), word(2, "सा", 25.319, 25.44), word(3, "नमक", 25.44, 25.76)]}]}]}
        self.assertEqual(build_quantity_requests(candidate), [{"id": "0", "ingredient": "नमक", "spoken_text": "थोड़ा सा नमक", "phrase_start": 25.079, "phrase_end": 25.76}])

    def test_never_guesses_when_words_do_not_match(self):
        candidate = {"ingredients": [{"name": "salt", "spoken_quantity": "a little", "ambiguous_quantity": True,
                     "source_excerpts": [{"words": [word(1, "salt", 1, 2)]}]}]}
        self.assertEqual(build_quantity_requests(candidate), [])

    def test_uses_name_when_quantity_not_spoken(self):
        candidate = {"ingredients": [{"name": "पानी", "spoken_quantity": None, "ambiguous_quantity": True,
                     "source_excerpts": [{"words": [word(2, "पानी", 48.63, 48.83)]}]}]}
        self.assertEqual(build_quantity_requests(candidate)[0]["phrase_start"], 48.63)

    def test_repeated_unresolved_occurrences_are_skipped(self):
        candidate = {"ingredients": [{"name": "salt", "spoken_quantity": "a little", "ambiguous_quantity": True,
                     "source_excerpts": [{"words": [word(1, "a", 1, 1.1), word(2, "little", 1.1, 1.2), word(3, "salt", 1.2, 1.3), word(4, "a", 4, 4.1), word(5, "little", 4.1, 4.2), word(6, "salt", 4.2, 4.3)]}]}]}
        self.assertEqual(build_quantity_requests(candidate), [])


if __name__ == "__main__":
    unittest.main()
