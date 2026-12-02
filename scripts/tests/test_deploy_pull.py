"""Exercise deployment after manual pulls with local repositories and a stub deployment."""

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
        shutil.copyfile(ROOT / "scripts/install-deploy-hook.sh", self.seed / "scripts/install-deploy-hook.sh")
        (self.seed / "scripts/git-hooks").mkdir()
        shutil.copyfile(ROOT / "scripts/git-hooks/post-merge", self.seed / "scripts/git-hooks/post-merge")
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

    def run_in_production(self, *arguments, **environment):
        # Set PATH inside Bash to avoid its Windows startup PATH normalization removing the fixture bin.
        command = 'fixture_bin=$1; if command -v cygpath >/dev/null; then fixture_bin=$(cygpath -u "$fixture_bin"); fi; export PATH="$fixture_bin:$PATH"; shift; "$@"'
        return subprocess.run([BASH, "--noprofile", "--norc", "-c", command, "test", self.fake_bin.as_posix(), *arguments],
                              cwd=self.production, env={**self.environment, **environment}, capture_output=True, text=True)

    def poll(self, *arguments, **environment):
        return self.run_in_production("bash", "scripts/deploy-pull.sh", *arguments, **environment)

    def install_hook(self):
        result = self.run_in_production("bash", "scripts/install-deploy-hook.sh")
        self.assertEqual(result.returncode, 0, result.stderr)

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
        skipped = self.poll()
        self.assertEqual(skipped.returncode, 0)
        self.assertIn("already deployed", skipped.stdout)
        self.assertEqual(self.attempts(), 1)

    def test_new_commit_deploys_automatically_only_when_the_server_pulls(self):
        self.install_hook()
        self.assertEqual(self.poll().returncode, 0)
        expected = self.push_change()
        skipped = self.poll()
        self.assertEqual(skipped.returncode, 0)
        self.assertIn("already deployed", skipped.stdout)
        self.assertEqual(self.attempts(), 1)
        self.assertNotEqual(self.git("rev-parse", "HEAD", cwd=self.production), expected)
        result = self.run_in_production("git", "pull", "--ff-only", "origin", "main")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.git("rev-parse", "HEAD", cwd=self.production), expected)
        self.assertEqual((self.production / ".git/mafolder-last-deployed").read_text().strip(), expected)
        self.assertEqual(self.attempts(), 2)
        self.assertEqual(self.run_in_production("git", "pull", "--ff-only", "origin", "main").returncode, 0)
        self.assertEqual(self.attempts(), 2)

    def test_failed_deployment_waits_then_can_retry_without_a_new_commit(self):
        (self.production / ".git/fail-deploy").touch()
        result = self.poll()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Deployment failed", result.stderr)
        self.assertFalse((self.production / ".git/mafolder-last-deployed").exists())
        skipped = self.poll()
        self.assertNotEqual(skipped.returncode, 0)
        self.assertIn("--force", skipped.stderr)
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
        skipped = self.poll(TEST_LOCKED="1")
        self.assertEqual(skipped.returncode, 0)
        self.assertIn("already running", skipped.stdout)
        self.assertEqual(self.attempts(), 0)

    def test_divergent_production_commit_is_not_overwritten(self):
        self.install_hook()
        self.git("config", "user.name", "Deployment test", cwd=self.production)
        self.git("config", "user.email", "deploy@example.test", cwd=self.production)
        (self.production / "local.txt").write_text("Local commit\n")
        self.git("add", "local.txt", cwd=self.production)
        self.git("commit", "-m", "Local commit", cwd=self.production)
        self.push_change()
        before = self.git("rev-parse", "HEAD", cwd=self.production)
        result = self.run_in_production("git", "pull", "--ff-only", "origin", "main")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("fast-forward", result.stderr)
        self.assertEqual(self.git("rev-parse", "HEAD", cwd=self.production), before)
        self.assertEqual(self.attempts(), 0)

    def test_existing_post_merge_hook_is_preserved(self):
        hook = self.production / ".git/hooks/post-merge"
        content = "#!/usr/bin/env bash\necho existing-hook\n"
        hook.write_text(content)
        result = self.run_in_production("bash", "scripts/install-deploy-hook.sh")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("preserved", result.stderr)
        self.assertEqual(hook.read_text(), content)

    def test_custom_hook_directory_is_preserved(self):
        self.git("config", "core.hooksPath", "custom-hooks", cwd=self.production)
        result = self.run_in_production("bash", "scripts/install-deploy-hook.sh")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("core.hooksPath", result.stderr)
        self.assertEqual(self.git("config", "core.hooksPath", cwd=self.production), "custom-hooks")

    def test_failed_hook_keeps_the_pulled_commit_and_can_retry_without_another_pull(self):
        self.install_hook()
        self.assertEqual(self.poll().returncode, 0)
        previous = self.git("rev-parse", "HEAD", cwd=self.production)
        (self.production / ".git/fail-deploy").touch()
        expected = self.push_change()
        result = self.run_in_production("git", "pull", "--ff-only", "origin", "main")
        self.assertIn("deployment failed", result.stderr.lower())
        self.assertEqual(self.git("rev-parse", "HEAD", cwd=self.production), expected)
        self.assertEqual((self.production / ".git/mafolder-last-deployed").read_text().strip(), previous)
        (self.production / ".git/fail-deploy").unlink()
        self.assertEqual(self.poll("--force").returncode, 0)
        self.assertEqual((self.production / ".git/mafolder-last-deployed").read_text().strip(), expected)

    def test_other_branches_do_not_trigger_deployment(self):
        self.install_hook()
        self.git("checkout", "-b", "preview", cwd=self.production)
        self.push_change()
        result = self.run_in_production("git", "pull", "--ff-only", "origin", "main")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.attempts(), 0)

    def test_force_rebuilds_an_already_deployed_commit(self):
        self.assertEqual(self.poll().returncode, 0)
        self.assertEqual(self.poll("--force").returncode, 0)
        self.assertEqual(self.attempts(), 2)


if __name__ == "__main__":
    unittest.main()
