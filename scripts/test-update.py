import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import update


class Releases(unittest.TestCase):
    @patch("update.api")
    def test_numeric_version_order(self, api):
        api.return_value = dict(draft=False, prerelease=False, tag_name="v0.10.0")
        self.assertEqual(update.latest("a/b", "0.9.9"), "v0.10.0")
        self.assertIsNone(update.latest("a/b", "0.10.0"))
        self.assertIsNone(update.latest("a/b", "1.0.0"))

    @patch("update.api")
    def test_no_release(self, api):
        missing = HTTPError("https://example.invalid", 404, "", {}, None)
        api.side_effect = [missing, {}]
        self.assertIsNone(update.latest("a/b", "1.0.0"))
        api.side_effect = [missing, missing]
        with self.assertRaises(HTTPError):
            update.latest("a/b", "1.0.0")

    @patch("update.api")
    def test_unstable(self, api):
        api.return_value = dict(draft=False, prerelease=True, tag_name="v1.0.0")
        with self.assertRaises(ValueError):
            update.latest("a/b", "0.1.0")
        for value in ("v1.0.1-rc.1", "v2", "latest", "../main", "0.1.01"):
            with self.assertRaises(ValueError):
                update.version(value)


if __name__ == "__main__":
    unittest.main()
