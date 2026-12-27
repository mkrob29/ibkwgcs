"""What the scoreboard shows at a frame of the game video (rules of the old overlay.py, unchanged):

  clock     the running clock; while stopped the time it stopped at (GameClock.display)
  score     a goal counts goal_delay s after its clock stop (or its "scored" frame): 0.5.6:
            FULL_GOAL_DELAY (1 s) in the full game video, CLIP_GOAL_DELAY (at the stop) in reels
            and clips, which are cut tightly around the stop
  powerplay shown PP_DELAY s after the penalty's clock stop, until PP_ZERO s after it ran out or
            until a goal of the powerplay team counts; penalties from setup/flash.json
  scorers   our goals' scorers (number, name) from flash.json, matched to the clock's goals in order
"""
import json

import numpy as np

from ..clock.model import GameClock

FULL_GOAL_DELAY = 1.0
CLIP_GOAL_DELAY = 0.0
GOAL_DELAY = FULL_GOAL_DELAY
PP_DELAY = 5.0
PP_ZERO = 2.0


class GameState:
    def __init__(self, game, goal_delay=GOAL_DELAY):
        self.game = game
        self.goal_delay = goal_delay
        self.clock = GameClock.of(game)
        self.fps = self.clock.fps
        self.goals = sorted(self.clock.goals, key=lambda g: self.clock.goal_frame(g))
        fl = json.loads(game.path("flash").read_text(encoding="utf-8")) if game.exists("flash") else {}
        self.flash = fl
        self.shown = [(g["team"], self.clock.goal_frame(g) + goal_delay * self.fps) for g in self.goals]
        self.pps = self._powerplays(fl.get("penalties") or [])
        from ..data.lineup import player_names
        roster = player_names(game, fl)
        self.roster = {k: v or "" for k, v in roster.items()}      # number -> name (lower thirds)
        fg = [g for g in fl.get("goals", [])]
        self.scorer = {}
        if len(fg) == len(self.goals):
            for i, (g, f_) in enumerate(zip(self.goals, fg)):
                n = f_.get("scorer")
                if g["team"] == "own" and n:
                    self.scorer[i] = (str(n), roster.get(str(n)) or "")
        st = game.settings()
        self.periods = [(q["running"][0][0], q["running"][-1][1]) for q in self.clock.periods if q["running"]]
        self.n_periods = len(self.clock.periods)
        self.them = (st["opponent"].get("short") or "OPP", st["opponent"].get("color") or "#8a8a8a")

    def score(self, f):
        us = sum(1 for t, s in self.shown if t == "own" and s <= f)
        them = sum(1 for t, s in self.shown if t == "opp" and s <= f)
        return us, them

    def clock_text(self, f):
        t, k = self.clock.display([f])
        s = int(t[0])
        return f"{s // 60:02d}:{s % 60:02d}", f"{int(k[0])}/{self.n_periods}"

    def goal_frames(self):
        return [self.clock.goal_frame(g) for g in self.goals]

    def shot_frames(self):
        """the moment each goal was shot: the tagged shot moment (shots.json, the goal's shot_frame),
        else the clock's frame. Replays and the start of goal clips use it: the clock stops a few
        seconds after the ball went in."""
        out = self.goal_frames()
        if not self.game.exists("shots"):
            return out
        try:
            sh = json.loads(self.game.path("shots").read_text(encoding="utf-8")).get("shots", [])
        except (OSError, ValueError):
            return out
        lim = 15 * self.fps
        for i, g in enumerate(self.goals):
            m = [s for s in sh if s.get("outcome") == "goal" and s.get("team") == g["team"]
                 and s.get("shot_frame") is not None and 0 <= g["frame"] - s["shot_frame"] <= lim
                 and abs(s.get("frame", g["frame"]) - g["frame"]) <= self.fps]
            if not m:     # a tagged goal (source tag) just before the stop
                m = [dict(s, shot_frame=s["frame"]) for s in sh if s.get("outcome") == "goal" and s.get("team") == g["team"]
                     and s.get("source") == "tag" and 0 <= g["frame"] - s["frame"] <= lim]
            if m:
                out[i] = min(out[i], int(max(m, key=lambda s: s["shot_frame"])["shot_frame"]))
        return out

    # ---------------------------------------------------------------- powerplay
    def _powerplays(self, penalties):
        """[(team with the powerplay, first frame, last frame, cumulative game second at the
        penalty, length s)] (old overlay.powerplays)"""
        fps = self.fps
        ps = self.clock.periods
        plen = [q["game_seconds"] for q in ps]
        out = []
        for pen in penalties:
            k = pen["period"]
            q = ps[k - 1]
            t_pen = pen["game_s"]
            start = None
            for f0, f1, t0 in q["running"]:
                t1 = t0 + (f1 - f0) / fps
                if abs(t1 - t_pen) <= 3 and any(st[0] == f1 for st in q["stops"]):
                    start = f1
                    # 0.3.2: count from the board's time at that stop (Floorballflash has whole
                    # seconds, up to a few off), so the countdown starts at 2:00 when play resumes
                    t_pen = round(t1, 2)
                    break
                if t0 <= t_pen < t1:
                    start = int(f0 + (t_pen - t0) * fps)
                    break
            if start is None:
                continue
            cum0 = sum(plen[:k - 1]) + t_pen
            length = 60.0 * pen["minutes"]
            end = None
            rest = cum0 + length
            for kk, qq in enumerate(ps, 1):
                base = sum(plen[:kk - 1])
                for f0, f1, t0 in qq["running"]:
                    t1 = t0 + (f1 - f0) / fps
                    if base + t0 <= rest <= base + t1:
                        end = int(f0 + (rest - base - t0) * fps)
                        break
                if end is not None:
                    break
            if end is None:
                end = ps[-1]["end_frame"]
            team = "opp" if pen["team"] == "own" else "own"
            last = end + PP_ZERO * fps
            for (gt, gs), g in zip(self.shown, self.goals):
                if gt == team and start <= self.clock.goal_frame(g) <= end:
                    last = min(last, gs)
            out.append((team, start + PP_DELAY * fps, last, cum0, length))
        return out

    def powerplay(self, f):
        """(team, remaining text) or None"""
        act = [(team, a, c0, ln) for team, a, b, c0, ln in self.pps if a <= f <= b]
        if not act:
            return None
        t, k = self.clock.display([f])
        cum = sum(q["game_seconds"] for q in self.clock.periods[:int(k[0]) - 1]) + float(t[0])
        team, _, c0, ln = min(act, key=lambda x: x[2] + x[3] - cum)
        rem = max(0.0, c0 + ln - cum)
        s = int(np.ceil(rem - 1e-6))
        return team, f"{s // 60}:{s % 60:02d}"
