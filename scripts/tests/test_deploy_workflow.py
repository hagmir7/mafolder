"""Verify GitHub cannot deploy production on push."""

import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]


class DeploymentWorkflowTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workflow = json.loads(subprocess.check_output([
            "php", "-r",
            'require "backend/vendor/autoload.php"; echo json_encode(Symfony\\Component\\Yaml\\Yaml::parseFile(".github/workflows/deploy-production.yml"));',
        ], cwd=ROOT, text=True))

    def test_no_push_pull_request_or_scheduled_trigger(self):
        self.assertEqual(set(self.workflow["on"]), {"workflow_dispatch"})

    def test_workflow_only_displays_instructions_and_cannot_connect_to_production(self):
        self.assertEqual(set(self.workflow["jobs"]), {"instructions"})
        for step in self.workflow["jobs"]["instructions"]["steps"]:
            self.assertNotIn("uses", step)
            for line in step["run"].splitlines():
                self.assertTrue(line.startswith("echo "), line)
        self.assertNotIn("secrets.", json.dumps(self.workflow))


if __name__ == "__main__":
    unittest.main()
