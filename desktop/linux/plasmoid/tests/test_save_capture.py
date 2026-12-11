import os
import sys
import base64
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'package' / 'contents' / 'code'))
from save_capture import MAX_CAPTURE_CHARACTERS, normalise_root, save_capture


class SaveCaptureTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_markdown_has_metadata_and_exact_body(self):
        body = 'first line\nsecond line — café 🧠'
        result = save_capture(body, self.root)
        path = Path(result['path'])
        self.assertTrue(path.is_file())
        document = path.read_text(encoding='utf-8')
        self.assertIn('status: unprocessed', document)
        self.assertIn('source: kde-quick-capture', document)
        self.assertTrue(document.endswith(body + '\n'))

    def test_captures_are_separate_files(self):
        first = save_capture('one', self.root)
        second = save_capture('two', self.root)
        self.assertNotEqual(first['path'], second['path'])
        self.assertEqual(len(list((self.root / 'inbox').rglob('*.md'))), 2)

    def test_cli_honours_custom_root_with_spaces(self):
        root = self.root / "My Journal Repository"
        script = Path(__file__).resolve().parents[1] / 'package' / 'contents' / 'code' / 'save_capture.py'
        payload = base64.b64encode("capture from custom repo".encode("utf-8")).decode("ascii")
        result = subprocess.run(
            [sys.executable, str(script), "--root", str(root), "--content-base64", payload],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr or result.stdout)
        response = json.loads(result.stdout)
        self.assertTrue(response["ok"])
        self.assertTrue(Path(response["path"]).is_relative_to(root))
        self.assertEqual(response["repository_root"], str(root))
        self.assertEqual(len(list((root / "inbox").rglob("*.md"))), 1)

    def test_accepts_local_file_url(self):
        root = self.root / "Journal With Spaces"
        url = root.as_uri()
        self.assertEqual(normalise_root(url), root)

    def test_expands_home_token(self):
        expected = Path.home() / "journal"
        self.assertEqual(normalise_root("$HOME/journal"), expected)

    def test_rejects_relative_custom_root(self):
        with self.assertRaises(ValueError):
            normalise_root("journal")

    def test_rejects_blank_capture(self):
        with self.assertRaises(ValueError):
            save_capture(' \n ', self.root)

    def test_rejects_oversized_capture(self):
        with self.assertRaises(ValueError):
            save_capture('x' * (MAX_CAPTURE_CHARACTERS + 1), self.root)


if __name__ == '__main__':
    unittest.main()
