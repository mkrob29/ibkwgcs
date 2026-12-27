"""Native file / folder dialogs for the page (a browser cannot give full paths)."""
import json
import os
import shutil
import subprocess
import sys

TK = r'''
import sys, tkinter as tk
from tkinter import filedialog as fd
r = tk.Tk(); r.withdraw(); r.attributes("-topmost", True)
kind, title, init = sys.argv[1], sys.argv[2], sys.argv[3]
if kind == "folder": p = fd.askdirectory(title=title, initialdir=init or None)
elif kind == "save": p = fd.asksaveasfilename(title=title, initialfile=init or None)
elif kind == "files": p = "\n".join(fd.askopenfilenames(title=title))
else: p = fd.askopenfilename(title=title)
print(p or "")
'''


# WinForms dialogs need an STA thread. Run separately from the web server and
# any pywebview event loop, including when Studio runs in browser-only mode.
WINDOWS = r'''
import json, os, sys
from webview.platforms.winforms import OpenFolderDialog, WinForms
from System.Threading import ApartmentState, Thread, ThreadStart

kind, title, default = sys.argv[1:]
paths = []
errors = []

def choose():
    try:
        WinForms.Application.EnableVisualStyles()
        if kind == "folder":
            paths.extend(OpenFolderDialog.show(initialDirectory=default, title=title) or [])
            return
        dialog = WinForms.SaveFileDialog() if kind == "save" else WinForms.OpenFileDialog()
        try:
            dialog.Title = title
            dialog.AutoUpgradeEnabled = True
            dialog.RestoreDirectory = True
            if kind == "save":
                dialog.OverwritePrompt = True
                dialog.FileName = os.path.basename(default)
                dialog.InitialDirectory = os.path.dirname(default)
            else:
                dialog.Multiselect = kind == "files"
                dialog.InitialDirectory = default
            if dialog.ShowDialog() == WinForms.DialogResult.OK:
                paths.extend(dialog.FileNames)
        finally:
            dialog.Dispose()
    except Exception as exc:
        errors.append(str(exc))

thread = Thread(ThreadStart(choose))
thread.SetApartmentState(ApartmentState.STA)
thread.Start()
thread.Join()
if errors:
    raise RuntimeError(errors[0])
print(json.dumps(paths, ensure_ascii=True))
'''


def _windows(kind, title, default):
    result = subprocess.run([sys.executable, "-c", WINDOWS, kind, title, default],
                            capture_output=True, text=True, creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:
        return None
    paths = json.loads(result.stdout)
    return paths if kind == "files" else next(iter(paths), "")


def _mac(kind, title, default):
    # Pass user text as arguments, never interpolate it into AppleScript.
    command = {"folder": "choose folder", "save": "choose file name"}.get(kind, "choose file")
    command += " with prompt dialogTitle"
    directory = os.path.dirname(default) if kind == "save" else default
    if directory:
        command += " default location (POSIX file initialFolder as alias)"
    if kind == "save" and default:
        command += " default name initialName"
    if kind == "files":
        command += " with multiple selections allowed"
    else:
        command = "{(" + command + ")}"
    script = f'''on run argv
    set dialogTitle to item 1 of argv
    set initialFolder to item 2 of argv
    set initialName to item 3 of argv
    try
        set choices to {command}
        set outputPaths to ""
        repeat with f in choices
            set outputPaths to outputPaths & POSIX path of f & linefeed
        end repeat
        return outputPaths
    on error number -128
        return ""
    end try
end run'''
    result = subprocess.run(["osascript", "-", title, directory, os.path.basename(default)],
                            input=script, capture_output=True, text=True)
    if result.returncode:
        return None
    paths = result.stdout.rstrip("\n")
    return paths.splitlines() if kind == "files" else paths


def _kdialog(kind, title, default):
    command = {"folder": "--getexistingdirectory", "save": "--getsavefilename"}.get(kind, "--getopenfilename")
    args = ["kdialog", "--title", title]
    if kind == "files":
        args.extend(["--multiple", "--separate-output"])
    args.extend([command, default or os.path.expanduser("~")])
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode == 1:
        return [] if kind == "files" else ""
    if result.returncode:
        return None
    return result.stdout.splitlines() if kind == "files" else result.stdout.removesuffix("\n")


def _zenity(kind, title, default):
    """Use GTK's chooser on Linux. None signals an unavailable dialog, not Cancel."""
    args = ["zenity", "--file-selection", f"--title={title}"]
    if kind == "folder":
        args.append("--directory")
    elif kind == "files":
        args.extend(["--multiple", "--separator=\n"])
    elif kind == "save":
        args.extend(["--save", "--confirm-overwrite"])
    if default:
        path = os.path.expanduser(default)
        if kind == "folder":
            path = os.path.join(path, "")
        elif kind == "save" and not os.path.dirname(path):
            path = os.path.join(os.path.expanduser("~"), path)
        args.append(f"--filename={path}")
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode == 1 and "cannot open display" not in result.stderr:
        return [] if kind == "files" else ""
    if result.returncode:
        return None
    value = result.stdout.removesuffix("\n")
    if kind == "files":
        return value.split("\n") if value else []
    return value


def pick(kind="folder", title="Choose", default=""):
    """kind: folder | file | files | save -> path(s) ('' / [] when canceled)"""
    default = os.path.expanduser(default or "")
    if sys.platform == "win32":
        dialogs = [_windows]
    elif sys.platform == "darwin":
        dialogs = [_mac]
    elif sys.platform.startswith("linux"):
        options = [("zenity", _zenity), ("kdialog", _kdialog)]
        if "KDE" in os.environ.get("XDG_CURRENT_DESKTOP", "").upper():
            options.reverse()
        dialogs = [fn for name, fn in options if shutil.which(name)]
    else:
        dialogs = []
    for dialog in dialogs:
        try:
            result = dialog(kind, title, default)
        except (OSError, json.JSONDecodeError):
            continue
        if result is not None:
            return result
    r = subprocess.run([sys.executable, "-c", TK, kind, title, default], capture_output=True, text=True)
    if r.returncode:
        raise ValueError("Could not open a file dialog. Check that Studio has desktop access.")
    out = r.stdout.removesuffix("\n")
    return [x for x in out.splitlines() if x] if kind == "files" else out
