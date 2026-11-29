"""Exercise deployment polling with local repositories and a stub deployment."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]
BASH = os.environ.get("MAFOLDER_TEST_BASH") or (r"C:\laragon\bin\git\bin\bash.exe" if os.name == "nt" else shutil.which("bash"))


class DeploymentPullTest(unittest.TestCase):
    def git(self, *arguments, cwd=None):
        return subprocess.check_output([shutil.which("git"), *arguments], cwd=cwd or self.seed, text=True, stderr=subprocess.PIPE).strip()

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)
        self.seed = self.base / "seed"
        self.seed.mkdir()
        self.remote = self.base / "remote.git"
        self.production = self.base / "production"
        self.git("init", "--bare", str(self.remote))
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Deployment test")
        self.git("config", "user.email", "deploy@example.test")
        (self.seed / "scripts").mkdir()
        shutil.copyfile(ROOT / "scripts/deploy-pull.sh", self.seed / "scripts/deploy-pull.sh")
        (self.seed / "scripts/deploy-production.sh").write_text(
            '#!/usr/bin/env bash\n'
            'echo attempt >> .git/test-deploy-log\n'
            '[[ ! -f .git/fail-deploy ]]\n', encoding="utf-8")
        (self.seed / "content.txt").write_text("Initial version\n", encoding="utf-8")
        self.git("add", ".")
        self.git("commit", "-m", "Initial fixture")
        self.git("remote", "add", "origin", str(self.remote))
        self.git("push", "origin", "main")
        self.git("clone", "--branch", "main", str(self.remote), str(self.production))
        self.fake_bin = self.base / "bin"
        self.fake_bin.mkdir()
        (self.fake_bin / "flock").write_text('#!/usr/bin/env bash\n[[ "${TEST_LOCKED:-0}" != 1 ]]\n', encoding="utf-8")
        (self.fake_bin / "flock").chmod(0o755)
        # Git for Windows reports drive-letter paths; emulate Linux's root output under Git Bash.
        if os.name == "nt":
            real_git = Path(shutil.which("git")).as_posix()
            (self.fake_bin / "git").write_text(
                '#!/usr/bin/env bash\n'
                'if [[ "$*" == "rev-parse --show-toplevel" ]]; then pwd -P; else\n'
                f'  exec "{real_git}" "$@"\nfi\n', encoding="utf-8")
        self.environment = {
            **os.environ,
            "PATH": str(self.fake_bin) + os.pathsep + os.environ["PATH"],
            "MAFOLDER_DEPLOY_CONFIG": str(self.base / "absent-config"),
            "GIT_TERMINAL_PROMPT": "0",
        }

    def poll(self, *arguments, **environment):
        # Set PATH inside Bash to avoid its Windows startup PATH normalization removing the fixture bin.
        command = 'fixture_bin=$1; if command -v cygpath >/dev/null; then fixture_bin=$(cygpath -u "$fixture_bin"); fi; export PATH="$fixture_bin:$PATH"; shift; bash scripts/deploy-pull.sh "$@"'
        return subprocess.run([BASH, "--noprofile", "--norc", "-c", command, "test", self.fake_bin.as_posix(), *arguments],
                              cwd=self.production, env={**self.environment, **environment}, capture_output=True, text=True)

    def attempts(self):
        log = self.production / ".git/test-deploy-log"
        return len(log.read_text().splitlines()) if log.exists() else 0

    def push_change(self):
        with (self.seed / "content.txt").open("a") as content:
            content.write("New version\n")
        self.git("add", "content.txt")
        self.git("commit", "-m", "Update fixture")
        self.git("push", "origin", "main")
        return self.git("rev-parse", "HEAD")

    def test_first_run_deploys_and_unchanged_commits_are_skipped(self):
        result = self.poll()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.attempts(), 1)
        self.assertEqual(self.poll().returncode, 0)
        self.assertEqual(self.attempts(), 1)

    def test_new_commit_fast_forwards_and_deploys(self):
        self.assertEqual(self.poll().returncode, 0)
        expected = self.push_change()
        result = self.poll()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.git("rev-parse", "HEAD", cwd=self.production), expected)
        self.assertEqual((self.production / ".git/mafolder-last-deployed").read_text().strip(), expected)
        self.assertEqual(self.attempts(), 2)

    def test_failed_deployment_waits_then_can_retry_without_a_new_commit(self):
        (self.production / ".git/fail-deploy").touch()
        result = self.poll()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Deployment failed", result.stderr)
        self.assertFalse((self.production / ".git/mafolder-last-deployed").exists())
        self.assertEqual(self.poll().returncode, 0)
        self.assertEqual(self.attempts(), 1)
        (self.production / ".git/fail-deploy").unlink()
        result = self.poll("--force")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.attempts(), 2)

    def test_tracked_production_edits_are_preserved_and_block_deployment(self):
        (self.production / "content.txt").write_text("Production edit\n")
        result = self.poll()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("local edits", result.stderr)
        self.assertEqual((self.production / "content.txt").read_text(), "Production edit\n")
        self.assertEqual(self.attempts(), 0)

    def test_existing_deployment_lock_skips_another_poll(self):
        self.assertEqual(self.poll(TEST_LOCKED="1").returncode, 0)
        self.assertEqual(self.attempts(), 0)

    def test_divergent_production_commit_is_not_overwritten(self):
        self.git("config", "user.name", "Deployment test", cwd=self.production)
        self.git("config", "user.email", "deploy@example.test", cwd=self.production)
        (self.production / "local.txt").write_text("Local commit\n")
        self.git("add", "local.txt", cwd=self.production)
        self.git("commit", "-m", "Local commit", cwd=self.production)
        self.push_change()
        before = self.git("rev-parse", "HEAD", cwd=self.production)
        result = self.poll()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("cannot fast-forward", result.stderr)
        self.assertEqual(self.git("rev-parse", "HEAD", cwd=self.production), before)
        self.assertEqual(self.attempts(), 0)


if __name__ == "__main__":
    unittest.main()
