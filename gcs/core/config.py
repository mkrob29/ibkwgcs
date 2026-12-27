"""Settings of this machine (never shared, never inside a game folder):

  games       game folders opened on this machine (the game menu)
  media_dir   where big machine-only files go by default (game video, viewing copy, caches)
  links       {game uid: {file key: path}}: a video or cache of a game somewhere else
              (a downloaded video on an external drive)
  export_dir  last folder chosen for a media export
  device      "auto" | "cuda" | "mps" | "cpu"
  us          {name, short}: our team's default for games on this machine
  models      {name: path}: network weights somewhere else than <config>/models/<file>
              (detector = the person detector, ids = the identification network, ball = the
              ball detector)

Stored in the usual place per system:
  macOS    ~/Library/Application Support/IBKW Game Center Studio/config.json
  Windows  %APPDATA%/IBKW Game Center Studio/config.json
  Linux    $XDG_CONFIG_HOME (~/.config)/ibkw-game-center-studio/config.json
GCS_CONFIG_DIR overrides it (tests, portable installs).
"""
import copy
import json
import os
import sys
from pathlib import Path

from .. import APP_NAME

DEFAULTS = {"games": [], "media_dir": None, "links": {}, "export_dir": None, "device": "auto",
            "us": {}, "models": {}}
MODEL_FILES = {"detector": "yolo11l.pt", "ids": "ids.pt", "ball": "ball.pt"}       # our team's default {name, short} for new games on this machine


def config_dir():
    if os.environ.get("GCS_CONFIG_DIR"):
        return Path(os.environ["GCS_CONFIG_DIR"]).expanduser()
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / APP_NAME
    if sys.platform.startswith("win"):
        return Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming")) / APP_NAME
    return Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "ibkw-game-center-studio"


def default_media_dir():
    if sys.platform == "darwin":
        return Path.home() / "Movies" / APP_NAME
    return Path.home() / "Videos" / APP_NAME


class Config:
    def __init__(self, folder=None):
        self.dir = Path(folder).expanduser() if folder else config_dir()
        self.file = self.dir / "config.json"
        self.data = copy.deepcopy(DEFAULTS)
        if self.file.exists():
            try:
                self.data.update(json.loads(self.file.read_text(encoding="utf-8")))
            except ValueError:
                pass

    def save(self):
        from .layout import write_json
        write_json(self.file, self.data)

    @property
    def media_dir(self):
        return Path(self.data["media_dir"]).expanduser() if self.data.get("media_dir") else default_media_dir()

    @property
    def lens_dir(self):
        """camera profiles imported on this machine"""
        return self.dir / "lenses"

    @property
    def models_dir(self):
        return self.dir / "models"

    def model(self, name):
        """path of a network's weights on this machine (may not exist yet)"""
        p = self.data.get("models", {}).get(name)
        return Path(p).expanduser() if p else self.models_dir / MODEL_FILES[name]

    def set_model(self, name, path):
        self.data.setdefault("models", {})[name] = str(Path(path).expanduser().resolve())
        self.save()

    # -- games
    def add_game(self, folder):
        f = str(Path(folder).expanduser().resolve())
        if f not in self.data["games"]:
            self.data["games"].append(f)
            self.save()

    def remove_game(self, folder):
        """forget the game on this machine (the folder itself stays)"""
        f = str(Path(folder).expanduser().resolve())
        self.data["games"] = [g for g in self.data["games"] if g != f]
        self.save()

    def games(self):
        from .layout import Game
        return [Game(f, self) for f in self.data["games"] if (Path(f) / "game.json").exists()]

    # -- links (machine-only files of a game)
    def link(self, uid, key):
        return self.data["links"].get(uid, {}).get(key)

    def set_link(self, uid, key, path):
        d = self.data["links"].setdefault(uid, {})
        if path is None:
            d.pop(key, None)
        else:
            d[key] = str(Path(path).expanduser().resolve())
        self.save()
