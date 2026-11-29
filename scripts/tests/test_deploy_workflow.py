"""Verify workflow firewall behavior without contacting production or cPanel."""

import contextlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse


ROOT = Path(__file__).resolve().parents[2]


class DeploymentFirewallTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        workflow = json.loads(subprocess.check_output([
            "php", "-r",
            'require "backend/vendor/autoload.php"; echo json_encode(Symfony\\Component\\Yaml\\Yaml::parseFile(".github/workflows/deploy-production.yml"));',
        ], cwd=ROOT, text=True))
        cls.steps = {step["name"]: step["run"] for step in workflow["jobs"]["deploy"]["steps"]}

    def setUp(self):
        self.calls = []
        self.entries = []
        self.count = 0
        self.reject = False
        self.add_timeout = False

    def response(self, request, **kwargs):
        url = request if isinstance(request, str) else request.full_url
        self.calls.append(url)
        if url == "https://api.ipify.org?format=json":
            result = {"ip": "203.0.113.7"}
        elif url.endswith("/SshWhitelist/list"):
            result = {"status": 0} if self.reject else {"status": 1, "data": {"count": self.count, "list": self.entries}}
        elif "/SshWhitelist/add?" in url:
            if self.add_timeout:
                raise TimeoutError("Simulated API timeout")
            result = {"status": 1}
        elif "/SshWhitelist/remove?" in url:
            result = {"status": 1}
        else:
            raise AssertionError(f"Unexpected request: {url}")
        return io.BytesIO(json.dumps(result).encode())

    def execute(self, name, environment):
        script = re.search(r"python3 - <<'PY'\n(.*?)\nPY", self.steps[name], re.S).group(1)
        with patch.dict(os.environ, environment), patch("urllib.request.urlopen", self.response), contextlib.redirect_stdout(io.StringIO()):
            exec(compile(script, name, "exec"), {})

    @contextlib.contextmanager
    def environment(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "output"
            yield {
                "CPANEL_SERVER": "hosting.example.test", "CPANEL_API_TOKEN": "fixture-token",
                "SSH_USER": "fixture_user", "SSH_HOST": "192.0.2.10", "SSH_PORT": "22",
                "GITHUB_OUTPUT": str(output),
            }, output

    def outputs(self, path):
        return dict(line.split("=", 1) for line in path.read_text().splitlines())

    def cleanup(self, environment, output):
        values = self.outputs(output)
        self.execute("Remove temporary runner IP authorization", {
            **environment, "RUNNER_IP": values["runner_ip"],
            "CLEANUP_IN": values["cleanup_in"], "CLEANUP_OUT": values["cleanup_out"],
        })

    def test_new_runner_is_added_and_only_its_two_entries_are_removed(self):
        self.entries = [{"address": "198.51.100.9", "port": 22, "direction": "in"}]
        self.count = 1
        with self.environment() as (environment, output):
            self.execute("Authorize runner IP on o2switch", environment)
            self.assertEqual(self.outputs(output)["needs_cleanup"], "true")
            self.cleanup(environment, output)
        mutations = [url for url in self.calls if "/add?" in url or "/remove?" in url]
        self.assertEqual(len(mutations), 3)
        for url in mutations:
            self.assertEqual(parse_qs(urlparse(url).query)["address"], ["203.0.113.7"])
        self.assertFalse(any("remove_all" in url for url in self.calls))

    def test_preexisting_runner_entries_are_neither_added_nor_removed(self):
        self.entries = [{"address": "203.0.113.7", "port": 22, "direction": direction} for direction in ["in", "out"]]
        with self.environment() as (environment, output):
            self.execute("Authorize runner IP on o2switch", environment)
            self.assertEqual(self.outputs(output)["needs_cleanup"], "false")
            self.cleanup(environment, output)
        self.assertEqual(len(self.calls), 2)

    def test_partial_existing_authorization_is_preserved_during_cleanup(self):
        self.entries = [{"address": "203.0.113.7", "port": 22, "direction": "in"}]
        with self.environment() as (environment, output):
            self.execute("Authorize runner IP on o2switch", environment)
            self.cleanup(environment, output)
        removals = [parse_qs(urlparse(url).query)["direction"] for url in self.calls if "/remove?" in url]
        self.assertEqual(removals, [["out"]])

    def test_full_exception_list_stops_without_deleting_existing_entries(self):
        self.count = 5
        with self.environment() as (environment, output), self.assertRaises(SystemExit):
            self.execute("Authorize runner IP on o2switch", environment)
        self.assertFalse(any("/add?" in url or "/remove" in url for url in self.calls))

    def test_rejected_token_stops_before_attempting_authorization(self):
        self.reject = True
        with self.environment() as (environment, output), self.assertRaises(SystemExit):
            self.execute("Authorize runner IP on o2switch", environment)
        self.assertEqual(len(self.calls), 2)

    def test_uncertain_add_timeout_still_records_cleanup_for_the_runner(self):
        self.add_timeout = True
        with self.environment() as (environment, output):
            with self.assertRaises(SystemExit):
                self.execute("Authorize runner IP on o2switch", environment)
            self.cleanup(environment, output)
        self.assertEqual(len([url for url in self.calls if "/remove?" in url]), 2)


if __name__ == "__main__":
    unittest.main()
