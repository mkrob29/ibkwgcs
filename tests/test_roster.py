import base64
import io
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from gcs.core import roster, runner, teams
from gcs.core.config import Config
from gcs.core.layout import create_game
from gcs.core.steps import BY_ID
from gcs.data import lineup
from gcs.ui import tools


class RosterTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cfg = Config(self.root)
        self.cfg.data["media_dir"] = str(self.root / "media")
        self.game = create_game(self.root / "match", {}, self.cfg)
        self.player = roster.update(self.cfg, dict(team="ibkw", name="Alex", num="12"))[0]

    def test_without_record_and_game_numbers(self):
        self.assertEqual(runner.state(self.game, BY_ID["lineup"], self.game.settings()).status, "manual")
        self.assertEqual(tools.lineup_get(self.game, {})["players"], [self.player])
        for game, num in [(self.game, "77"), (create_game(self.root / "second", {}, self.cfg), "12")]:
            tools.lineup_post(game, dict(lines=[{"LW":num, "G":"1"}],
                                         players=[dict(id=self.player["id"], num=num)]))
            self.assertFalse(game.exists("flash"))
            self.assertEqual(lineup.player_names(game, {}), {num:"Alex"})
            self.assertEqual(lineup.numbers(lineup.load(game.path("lineup"))), ["1", num])
        self.assertEqual(roster.players(Config(self.root), "ibkw")[0]["num"], "12")
        self.assertEqual(lineup.player_names(self.game, {}), {"77":"Alex"})

    def test_role_changes_between_games(self):
        player = roster.update(self.cfg, dict(self.player, team="ibkw", goalie=True))[0]
        other = create_game(self.root / "other", {}, self.cfg)
        for game, slot, num in [(self.game, "G", "1"), (other, "LW", "12")]:
            tools.lineup_post(game, dict(lines=[{slot: num}],
                                         players=[dict(id=player["id"], num=num)]))
        for game, keepers, positions in [(self.game, ["1"], {"1": "G"}), (other, [], {"12": "LW"})]:
            saved = tools.lineup_get(game, {})["lineup"]
            self.assertEqual(saved["players"][0]["id"], player["id"])
            lines = lineup.parse(saved)
            self.assertEqual(lineup.goalies(lines), keepers)
            self.assertEqual(lineup.slot_of(lines), positions)
        self.assertTrue(roster.for_game(other)[0]["goalie"])

    def test_preserve_history(self):
        data = dict(lines=[{"G":"8"}], players=[dict(id=self.player["id"], num="8")])
        tools.lineup_post(self.game, data)
        roster.update(self.cfg, dict(team="ibkw", id=self.player["id"], remove=True))
        tools.lineup_post(self.game, data)
        record = {"roster":[{"num":"8", "name":"Other"}, {"num":9, "name":"Guest"}]}
        self.assertEqual(lineup.player_names(self.game, record), {"8":"Alex", "9":"Guest"})
        self.assertEqual(roster.for_game(self.game), [])

    def test_photo_stays_local(self):
        photo = io.BytesIO()
        Image.new("RGB", (300, 400)).save(photo, "JPEG")
        data = "data:image/jpeg;base64," + base64.b64encode(photo.getvalue()).decode()
        p = roster.update(self.cfg, dict(team="ibkw", id=self.player["id"], name="Alex",
                                         num="12", photo=data))[0]
        self.assertTrue((self.root / "player-photos" / (p["photo"] + ".jpg")).exists())
        tools.lineup_post(self.game, dict(lines=[{"C":"12"}], players=[p]))
        self.assertNotIn("photo", self.game.read_json("lineup")["players"][0])

        roster.update(self.cfg, dict(p, team="ibkw", photo=""))
        self.assertFalse((self.root / "player-photos" / (p["photo"] + ".jpg")).exists())

    def test_team_isolation_and_validation(self):
        profile = dict(teams.profiles(self.cfg)["ibkw"], id=None, name="Another", short="AT", logo="")
        other = teams.save(self.cfg, profile)
        self.assertEqual(roster.players(self.cfg, other["id"]), [])
        foreign = roster.update(self.cfg, dict(team=other["id"], name="Sam", num="12"))[0]
        for selected in ([foreign], [self.player, self.player], [dict(self.player, num="7")]):
            with self.assertRaises(ValueError):
                tools.lineup_post(self.game, dict(lines=[{"C":"12"}], players=selected))
        self.assertFalse(self.game.exists("lineup"))

    def test_manual_lineup_still_works(self):
        data = {"lines":[{"LW":["12", "17"]}]}
        tools.lineup_post(self.game, data)
        self.assertEqual(self.game.read_json("lineup"), data)
