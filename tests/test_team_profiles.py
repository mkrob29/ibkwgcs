import base64
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from gcs.core import teams, settings
from gcs.core.config import Config
from gcs.core.layout import create_game, Game
from gcs.ui import server


class TeamProfiles(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cfg = Config(self.root)
        cfg = patch.object(server, "CFG", self.cfg)
        cfg.start()
        self.addCleanup(cfg.stop)
        self.profile = dict(name="Test", short="TT", sport="floorball", mode="4v4",
                            rink={"preset": "small"}, font="serif", color="#136652",
                            text_color="#ffffff", light="#ddffee")

    def test_isolation_and_defaults(self):
        old = create_game(self.root / "old", {}, self.cfg)
        before = old.settings_file.read_bytes()
        p = teams.save(self.cfg, self.profile)
        for folder, mode in (("one", "4v4"), ("two", "5+1")):
            server.api_new(dict(team=p["id"], folder=str(self.root / folder)))
            self.assertEqual(Game(self.root / folder).settings()["mode"], mode)
            teams.save(self.cfg, dict(p, mode="5+1", rink={"preset": "large"}))
        cfg = Config(self.root)
        self.assertEqual([g.id for g in teams.workspace(cfg, "ibkw").games()], ["old"])
        games = teams.workspace(cfg, p["id"]).games()
        self.assertEqual([g.settings()["rink"]["preset"] for g in games], ["small", "large"])
        self.assertEqual(old.settings_file.read_bytes(), before)
        with self.assertRaises(ValueError):
            server.api_add(dict(team=p["id"], folder=str(old.dir)))

    def test_logo_and_palette(self):
        image = io.BytesIO()
        Image.new("RGBA", (16, 16)).save(image, "PNG")
        logo = "data:image/png;base64," + base64.b64encode(image.getvalue()).decode()
        p = teams.save(self.cfg, dict(self.profile, logo=logo))
        g = create_game(self.root / "match", teams.defaults(self.cfg, p["id"]), self.cfg)
        teams.save(self.cfg, dict(p, logo="", color="#222222"))
        style = settings.output_style(g.settings(), config=self.cfg)
        self.assertTrue(style["logo"].is_file())
        for k in ("color", "text_color", "light"):
            self.assertEqual(style[k], p[k])

    def test_soccer_setup_only(self):
        soccer = dict(self.profile, sport="soccer", rink=dict(preset="custom", length=54, width=36))
        for mode in ("5+1", "6+1"):
            p = teams.save(self.cfg, dict(soccer, mode=mode))
            self.assertEqual(teams.profiles(Config(self.root))[p["id"]], p)
        for mode in ("6v6", "4v4", "3+1", "7+1"):
            with self.assertRaises(ValueError):
                teams.save(self.cfg, dict(soccer, mode=mode))
        with self.assertRaises(ValueError):
            server.api_new(dict(team=p["id"], folder=str(self.root / "invalid")))
        self.assertFalse((self.root / "invalid").exists())

    def test_legacy_soccer_profile(self):
        old = dict(self.profile, id="legacy", sport="soccer", mode="6v6",
                   rink=dict(preset="custom", length=54, width=36))
        self.cfg.data["teams"] = {"legacy": old}
        self.cfg.save()
        profile = teams.profiles(Config(self.root))["legacy"]
        self.assertEqual(profile, dict(old, mode="5+1"))
        teams.save(self.cfg, dict(profile, mode="6+1"))
        self.assertEqual(teams.profiles(Config(self.root))["legacy"]["mode"], "6+1")
