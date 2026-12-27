import json
import subprocess
import unittest
from unittest.mock import patch

from gcs.ui import pick


@patch.dict(pick.os.environ, XDG_CURRENT_DESKTOP="GNOME")
@patch.object(pick.sys, "platform", "linux")
@patch.object(pick.shutil, "which", return_value="/usr/bin/zenity")
@patch.object(pick.subprocess, "run")
class PickerTests(unittest.TestCase):
    def test_folder(self, run, which):
        run.return_value = subprocess.CompletedProcess([], 0, "/tmp/My games\n", "")
        self.assertEqual(pick.pick("folder", "Choose", "/tmp"), "/tmp/My games")
        args = run.call_args.args[0]
        self.assertEqual(args[0], "zenity")
        self.assertIn("--directory", args)
        self.assertIn("--filename=/tmp/", args)

    def test_multiple(self, run, which):
        run.return_value = subprocess.CompletedProcess([], 0, "/a b.mp4\n/c.mp4\n", "")
        self.assertEqual(pick.pick("files"), ["/a b.mp4", "/c.mp4"])
        self.assertIn("--multiple", run.call_args.args[0])

    def test_cancel_does_not_open_another_dialog(self, run, which):
        run.return_value = subprocess.CompletedProcess([], 1, "", "GTK warning")
        self.assertEqual(pick.pick("save", default="game.zip"), "")
        run.assert_called_once()
        self.assertIn("--confirm-overwrite", run.call_args.args[0])
        self.assertIn("--save", run.call_args.args[0])

    def test_missing_zenity(self, run, which):
        which.return_value = None
        run.return_value = subprocess.CompletedProcess([], 0, "/game.zip\n", "")
        self.assertEqual(pick.pick("file"), "/game.zip")
        self.assertIn(pick.TK, run.call_args.args[0])


@patch.object(pick.subprocess, "run")
class NativePickerTests(unittest.TestCase):
    @patch.object(pick.sys, "platform", "win32")
    @patch.object(pick.subprocess, "CREATE_NO_WINDOW", 0x08000000, create=True)
    def test_windows_paths(self, run):
        compile(pick.WINDOWS, "<windows picker>", "exec")
        paths = [r"C:\My Games\Währing.mp4", r"D:\第二.mp4"]
        for kind in ("folder", "file", "save", "files"):
            with self.subTest(kind=kind):
                run.return_value = subprocess.CompletedProcess([], 0, json.dumps(paths), "")
                self.assertEqual(pick.pick(kind, "Match"), paths if kind == "files" else paths[0])
                self.assertEqual(run.call_args.args[0][2:], [pick.WINDOWS, kind, "Match", ""])

    @patch.object(pick.sys, "platform", "win32")
    @patch.object(pick.subprocess, "CREATE_NO_WINDOW", 0x08000000, create=True)
    def test_windows_cancel_and_fallback(self, run):
        run.return_value = subprocess.CompletedProcess([], 0, "[]", "")
        self.assertEqual(pick.pick("files"), [])
        run.assert_called_once()
        run.side_effect = [subprocess.CompletedProcess([], 1, "", "unavailable"),
                           subprocess.CompletedProcess([], 0, "match.zip", "")]
        self.assertEqual(pick.pick("file"), "match.zip")
        self.assertIn(pick.TK, run.call_args.args[0])

    @patch.object(pick.sys, "platform", "darwin")
    def test_mac_save(self, run):
        title = 'Choose "team" folder'
        run.return_value = subprocess.CompletedProcess([], 0, "/tmp/game.zip\n", "")
        self.assertEqual(pick.pick("save", title, "/tmp/game.zip"), "/tmp/game.zip")
        self.assertEqual(run.call_args.args[0], ["osascript", "-", title, "/tmp", "game.zip"])
        self.assertNotIn(title, run.call_args.kwargs["input"])
        self.assertIn("choose file name", run.call_args.kwargs["input"])

    @patch.object(pick.sys, "platform", "darwin")
    def test_mac_cancel(self, run):
        run.return_value = subprocess.CompletedProcess([], 0, "\n", "")
        self.assertEqual(pick.pick("files"), [])
        run.assert_called_once()

    @patch.object(pick.sys, "platform", "linux")
    @patch.dict(pick.os.environ, XDG_CURRENT_DESKTOP="KDE")
    @patch.object(pick.shutil, "which", return_value="/usr/bin/kdialog")
    def test_kde(self, which, run):
        run.return_value = subprocess.CompletedProcess([], 0, "/a b.mp4\n/c.mp4\n", "")
        self.assertEqual(pick.pick("files"), ["/a b.mp4", "/c.mp4"])
        self.assertEqual(run.call_args.args[0][0], "kdialog")
        self.assertIn("--separate-output", run.call_args.args[0])

    @patch.object(pick.sys, "platform", "linux")
    @patch.object(pick.shutil, "which", return_value=None)
    def test_no_dialog_available(self, which, run):
        run.return_value = subprocess.CompletedProcess([], 1, "", "no display")
        with self.assertRaisesRegex(ValueError, "desktop access"):
            pick.pick("folder")
