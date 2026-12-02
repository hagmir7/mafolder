"""Exercise the real dependency-install block without deploying or downloading packages."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]
BASH = os.environ.get("MAFOLDER_TEST_BASH") or (r"C:\laragon\bin\git\bin\bash.exe" if os.name == "nt" else shutil.which("bash"))


class DeploymentDependenciesTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.backend = self.root / "backend"
        self.backend.mkdir()
        self.manifest = self.backend / "composer.json"
        self.lock = self.backend / "composer.lock"
        self.manifest.write_text('{"config":{"optimize-autoloader":false}}', encoding="utf-8")
        self.lock.write_text('{"packages":[]}', encoding="utf-8")
        source = (ROOT / "scripts/deploy-production.sh").read_text(encoding="utf-8")
        block = source.split('cd "$app_root/backend"', 1)[1].split('cd "$app_root/frontend"', 1)[0]
        self.script = self.root / "install.sh"
        self.script.write_bytes(('''set -euo pipefail
app_root=$1
PHP_BINARY=$2
COMPOSER_BINARY=fixture_composer
fixture_composer() {
  printf '%s\\n' "$*" >> "$app_root/composer-calls"
  if [[ "${TEST_COMPOSER_FAIL:-0}" == 1 ]]; then return 1; fi
  mkdir -p vendor/composer
  touch vendor/autoload.php
}
cd "$app_root/backend"
''' + block).encode("utf-8"))

    def install(self, fail=False):
        return subprocess.run([BASH, "--noprofile", "--norc", self.script.as_posix(), self.root.as_posix(), Path(shutil.which("php")).as_posix()],
                              env={**os.environ, "TEST_COMPOSER_FAIL": "1" if fail else "0"}, capture_output=True, text=True)

    def calls(self):
        path = self.root / "composer-calls"
        return path.read_text().splitlines() if path.exists() else []

    def test_first_install_is_not_optimized_and_unchanged_dependencies_skip_composer(self):
        result = self.install()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--no-dev", self.calls()[0])
        self.assertNotIn("--optimize-autoloader", self.calls()[0])
        config = json.loads((ROOT / "backend/composer.json").read_text())["config"]
        self.assertFalse(config["optimize-autoloader"])
        result = self.install()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("skipping Composer", result.stdout)
        self.assertEqual(len(self.calls()), 1)

    def test_manifest_and_lock_changes_each_trigger_installation(self):
        self.assertEqual(self.install().returncode, 0)
        self.manifest.write_text('{"config":{"optimize-autoloader":false},"name":"fixture/app"}')
        self.assertEqual(self.install().returncode, 0)
        self.lock.write_text('{"packages":[],"content-hash":"changed"}')
        self.assertEqual(self.install().returncode, 0)
        self.assertEqual(len(self.calls()), 3)

    def test_missing_autoloader_triggers_reinstallation(self):
        self.assertEqual(self.install().returncode, 0)
        (self.backend / "vendor/autoload.php").unlink()
        self.assertEqual(self.install().returncode, 0)
        self.assertEqual(len(self.calls()), 2)

    def test_failed_install_is_not_recorded_as_successful_and_can_retry(self):
        result = self.install(fail=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.backend / "vendor/composer/.mafolder-dependency-hash").exists())
        self.assertEqual(self.install().returncode, 0)
        self.assertEqual(len(self.calls()), 2)


if __name__ == "__main__":
    unittest.main()
