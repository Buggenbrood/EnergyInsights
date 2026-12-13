import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import update


def release(tag, pre=False, draft=False):
    return dict(tag_name=tag, prerelease=pre, draft=draft)


class Releases(unittest.TestCase):
    @patch("update.api")
    def test_numeric_version_order(self, api):
        api.return_value = [release("v0.10.0")]
        self.assertEqual(update.latest("a/b", "0.9.9"), "v0.10.0")
        self.assertIsNone(update.latest("a/b", "0.10.0"))
        self.assertIsNone(update.latest("a/b", "1.0.0"))

    @patch("update.api")
    def test_no_release(self, api):
        api.return_value = []
        self.assertIsNone(update.latest("a/b", "1.0.0", True))
        api.side_effect = HTTPError("https://example.invalid", 404, "", {}, None)
        with self.assertRaises(HTTPError):
            update.latest("a/b", "1.0.0")

    @patch("update.api")
    def test_channels(self, api):
        api.return_value = [
            release("v1.1.0"), release("v1.2.0-alpha.10", True),
            release("v1.2.0-alpha.2", True), release("2.0.0", draft=True),
            release("latest"), release("1.1.1-beta.1"), release("1.1.2", True)]
        self.assertEqual(update.latest("a/b", "1.0.0"), "v1.1.0")
        self.assertEqual(update.latest("a/b", "1.0.0", True), "v1.2.0-alpha.10")
        self.assertIsNone(update.latest("a/b", "1.2.0-alpha.10"))

    @patch("update.api")
    def test_final_after_rc(self, api):
        api.return_value = [release("1.0.0"), release("1.0.0-rc.2", True)]
        for channel in (True, False):
            self.assertEqual(update.latest("a/b", "1.0.0-rc.1", channel), "1.0.0")

    @patch("update.api")
    def test_pagination(self, api):
        api.side_effect = [[release("0.1.1")] * 100, [release("1.0.0-beta", True)]]
        self.assertEqual(update.latest("a/b", "0.1.0", True), "1.0.0-beta")
        api.assert_called_with("a/b", "releases?per_page=100&page=2")

    def test_current_commit_is_included(self):
        head = update.read("git", "rev-parse", "HEAD")
        self.assertTrue(update.included(head))
        self.assertFalse(update.included("0" * 40))

    def test_semver(self):
        ordered = ["alpha", "alpha.1", "alpha.beta", "beta", "beta.2",
                   "beta.11", "rc.1"]
        keys = [update.version("v1.0.0-" + suffix) for suffix in ordered]
        self.assertTrue(all(a < b for a, b in zip(keys, keys[1:])))
        self.assertEqual(update.version("1.0.0+build.8"), update.version("v1.0.0"))
        for value in ("v2", "latest", "../main", "0.1.01", "1.0.0-alpha.01", "1.0.0-"):
            with self.assertRaises(ValueError):
                update.version(value)


if __name__ == "__main__":
    unittest.main()
