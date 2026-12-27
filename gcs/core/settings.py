"""The team look (built in: IBK Währing) and the settings of one game (game.json in its folder).

game.json
  uid            stable id of the game (made when the game is created)
  date, title    "2026-11-15", "IBK Währing – FBC Dragons Hobby"
  us             {name, short, color}: our team in this game (color: exports use it instead of the
                 built-in team color); empty = this machine's default
                 (config "us", else IBK Währing / IBK). Used in every output; the Studio's own
                 look (purple, logo, name) does not change.
  opponent       {name, short, color}
  score          "4:1" (ours:theirs; from Floorballflash)
  periods        {count: 1-3, minutes: 1-30, we_defend: ["right", "left", ...] one per period}
                 right = we defend the goal at x = 40 m and attack x = 3.5 m
  camera         lens profile id (gcs.video.lens); the profile itself is copied to setup/lens.json
  fps            frames per second of the game video
  flash_game_id, competition, youtube
  ball           true: ball steps run for this game
  ball_camera    "main" (default) | "alt": the ball data was made on the second camera (old pipeline,
                 October 2026 games). The Studio's ball steps work on the main camera only and
                 would replace it, so they are off; the data itself stays in use
  undistort      how the video was straightened (prepare_video): balance, zoom, vpos,
                 rotate_deg, source_size [w, h] of the camera video (null = the profile's size)
  bench_edge     m from the front boards below which a position counts as the bench (shifts);
                 null = off. Depends on the rink calibration (0.75 for the Nov 2026 games)
  output         {"logo": true | false, "palette": "team" | "neutral"}: look of media exports
  rink           {preset: "large" | "small" | "custom", length, width, goal_line, area_depth,
                 area_width} (m; empty values = the preset's). Large field 40 x 20, goal line 3.5
  mode           "5+1" (five field players + goalie, default), "4v4" (four field players, no
                 goalies, small goals), "3+1" (three field players + goalie, small rink, large goals)
  main_camera    {"place": "side" | "behind", "bench": "right" | "left"}: where the main camera
                 stands. side = beside the rink at the front boards (benches below it); behind = behind
                 a goal, bench = the long side with the benches as the camera sees it
  flash_us       "home" | "away" | null: our side in the Floorballflash game (null = by name)

Old files with a single "we_defend": "right" load as that side in every period.
"""
import copy
import datetime as dt
import json
import re
from pathlib import Path

from .layout import write_json

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
SHORT = re.compile(r"^[A-Z0-9ÄÖÜ]{2,5}$")

TEAM_DEFAULTS = {
    "name": "IBK Währing", "short": "IBKW", "color": "#4a1d71", "text_color": "#eeebde",
    "light": "#eeebde", "logo": "logo.png", "flash_team": "IBK Währing", "languages": ["en", "de"],
}
TEAM = TEAM_DEFAULTS

# media-export palettes: primary (our boxes, bars, markers), text on it, light background
PALETTES = {
    "team": None,      # from the team
    "neutral": {"color": "#3c3c3c", "text_color": "#f2f2f2", "light": "#e6e6e6"},
}

GAME_DEFAULTS = {
    "date": None, "title": None,
    "us": {"name": None, "short": None, "color": None},
    "opponent": {"name": "", "short": "OPP", "color": "#8a8a8a"},
    "score": None,
    "periods": {"count": 2, "minutes": 20, "we_defend": None},
    "camera": "ibkw-dji-osmo-action-6-wide-3840x2160", "fps": None,
    "flash_game_id": None, "competition": None, "youtube": None, "ball": True, "gamecenter_id": None,
    "bench_edge": None, "board_us": None,
    "undistort": {"balance": 1.0, "zoom": 1.0, "vpos": 0.5, "rotate_deg": 0.0, "source_size": None},
    "output": {"logo": True, "palette": "team"},
    "rink": {"preset": "large", "length": None, "width": None, "goal_line": None, "area_depth": None, "area_width": None},
    "mode": "5+1",
    "main_camera": {"place": "side", "bench": "right"},
    "flash_us": None,
    "ball_camera": "main",
}

# modes of play: field players per team, goalie, small goals
MODES = {
    "5+1": {"field": 5, "goalie": True, "small_goals": False, "label": "5 field players + goalie"},
    "4v4": {"field": 4, "goalie": False, "small_goals": True, "label": "4 on 4, no goalies, small goals"},
    "3+1": {"field": 3, "goalie": True, "small_goals": False, "label": "3 field players + goalie"},
}


class SettingsError(ValueError):
    pass


def _merge(defaults, data):
    out = copy.deepcopy(defaults)
    for k, v in (data or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = {**out[k], **v}
        else:
            out[k] = v
    return out


def _normalise(data):
    """defaults filled in; the old single we_defend becomes one side per period; the list is as
    long as the number of periods (missing periods repeat the last side)"""
    data = copy.deepcopy(data or {})
    old = data.pop("we_defend", None)
    g = _merge(GAME_DEFAULTS, data)
    p = g["periods"]
    wd = p.get("we_defend") or [old if old in ("left", "right") else "right"]
    n = p.get("count") if p.get("count") in (1, 2, 3) else 2
    p["we_defend"] = (list(wd) + [wd[-1]] * n)[:n]
    r = g.get("rink") or {}
    r.setdefault("preset", "large")
    g["rink"] = r
    return g


def check_game(g):
    errs = []
    if g["date"]:
        try:
            dt.date.fromisoformat(g["date"])
        except ValueError:
            errs.append("game: date must be YYYY-MM-DD")
    if not HEX.match(str(g["opponent"].get("color", ""))):
        errs.append("game: opponent color must look like #1f2a5a")
    if not SHORT.match(str(g["opponent"].get("short", ""))):
        errs.append("game: opponent short name: 2-5 capitals, e.g. DRH")
    if g["us"].get("color") and not HEX.match(str(g["us"]["color"])):
        errs.append("game: our color must look like #4a1d71")
    if g["us"].get("short") and not SHORT.match(str(g["us"]["short"])):
        errs.append("game: our short name: 2-5 capitals, e.g. IBK")
    p = g["periods"]
    if p.get("count") not in (1, 2, 3):
        errs.append("game: 1, 2 or 3 periods")
    if not (isinstance(p.get("minutes"), (int, float)) and 1 <= p["minutes"] <= 30):
        errs.append("game: period length 1-30 minutes")
    if any(s not in ("left", "right") for s in p.get("we_defend", [])):
        errs.append("game: we_defend per period: left or right")
    if g["score"] is not None and not re.match(r"^\d+:\d+$", str(g["score"])):
        errs.append("game: score must look like 4:1")
    if g["output"].get("palette") not in PALETTES:
        errs.append("game: output palette must be team or neutral")
    if g.get("mode") not in MODES:
        errs.append("game: mode must be 5+1, 4v4 or 3+1")
    r = g.get("rink") or {}
    if r.get("preset") not in ("large", "small", "custom"):
        errs.append("game: rink preset must be large, small or custom")
    for k, lo, hi in (("length", 10, 50), ("width", 6, 30), ("goal_line", 0.5, 6), ("area_depth", 1, 8), ("area_width", 1, 10)):
        v = r.get(k)
        if v is not None and not (isinstance(v, (int, float)) and lo <= v <= hi):
            errs.append(f"game: rink {k.replace('_', ' ')} {lo}-{hi} m")
    mc = g.get("main_camera") or {}
    if mc.get("place") not in ("side", "behind") or mc.get("bench") not in ("left", "right"):
        errs.append("game: main camera place side / behind, bench left / right")
    if g.get("flash_us") not in (None, "home", "away"):
        errs.append("game: flash_us must be home or away")
    if g.get("ball_camera", "main") not in ("main", "alt"):
        errs.append("game: ball_camera must be main or alt")
    if g["fps"] is not None and not (isinstance(g["fps"], (int, float)) and 1 <= g["fps"] <= 240):
        errs.append("game: fps out of range")
    return errs


def load_game(path):
    data = json.loads(Path(path).read_text(encoding="utf-8")) if Path(path).exists() else {}
    return _normalise(data)


def save_game(path, g):
    g = _normalise(g)
    errs = check_game(g)
    if errs:
        raise SettingsError("; ".join(errs))
    write_json(path, g)
    return g


# ---------------------------------------------------------------- derived values
def period_seconds(g):
    return float(g["periods"]["minutes"]) * 60.0


def defends(g, period):
    """'right' | 'left': the goal we defend in this period (1-based; out of range: nearest)"""
    wd = g["periods"]["we_defend"]
    return wd[min(max(int(period), 1), len(wd)) - 1]


def attack_x(g, period=1):
    """x (m) of the goal we attack in this period: defending right (x = L) -> attack x = goal_line"""
    from .geometry import dims
    d = dims(g)
    return d.GX[0] if defends(g, period) == "right" else d.GX[1]


def toward_sign(g, periods):
    """per period number (array): +1 where our attack runs towards larger x (we defend left),
    -1 where it runs towards smaller x (we defend right, the usual case)"""
    import numpy as np
    per = np.asarray(periods, int)
    table = np.array([0] + [1 if defends(g, k) == "left" else -1 for k in range(1, 4)])
    return table[np.clip(per, 1, 3)]


def mirror_x(g, x, periods):
    """x as if we always defended the right goal (the old convention every stat was built on):
    in periods where we defend the left goal, x -> L - x"""
    import numpy as np
    from .geometry import dims
    x = np.asarray(x, float)
    return np.where(toward_sign(g, periods) > 0, dims(g).L - x, x)


def normalise_xy(g, x, y, periods):
    """(x, y) as if we always defended the right goal, by turning the rink 180 degrees in
    periods where we defend the left one (keeps left / right as the players see it; mirror_x
    is enough where only distances and the attacking direction matter)"""
    import numpy as np
    from .geometry import dims
    d = dims(g)
    x, y = np.asarray(x, float), np.asarray(y, float)
    flip = toward_sign(g, periods) > 0
    return np.where(flip, d.L - x, x), np.where(flip, d.W - y, y)


def play(g):
    """the mode of play of a game (dict or Game): {mode, field, goalie, small_goals, on_floor, label}"""
    if hasattr(g, "settings") and callable(g.settings):
        g = g.settings()
    m = (g or {}).get("mode") or "5+1"
    info = MODES.get(m, MODES["5+1"])
    return {"mode": m if m in MODES else "5+1", **info, "on_floor": info["field"] + (1 if info["goalie"] else 0)}


def main_camera(g):
    """{"place": "side" | "behind", "bench": "right" | "left"}"""
    if hasattr(g, "settings") and callable(g.settings):
        g = g.settings()
    mc = (g or {}).get("main_camera") or {}
    return {"place": mc.get("place") or "side", "bench": mc.get("bench") or "right"}


def near_goal(g):
    """behind-goal camera: 'left' (x = 0) or 'right' (x = L) is the goal in front of the camera;
    None for a side camera. The benches are always at y = 0: with the benches on the camera's
    right it stands behind the x = 0 goal, with them on its left behind the x = L goal."""
    mc = main_camera(g)
    if mc["place"] != "behind":
        return None
    return "left" if mc["bench"] == "right" else "right"


def us(g, config=None):
    """(name, short) of our team in this game"""
    d = (config.data.get("us") or {}) if config is not None else {}
    name = g["us"].get("name") or d.get("name") or TEAM["name"]
    short = g["us"].get("short") or d.get("short") or TEAM["short"]
    return name, short


def output_style(g, team=TEAM, config=None):
    """colors, logo and our names for media exports of this game: {color, text_color, light,
    logo (path or None), name, short}"""
    pal = PALETTES[g["output"].get("palette", "team")] or {k: team[k] for k in ("color", "text_color", "light")}
    own = (g.get("us") or {}).get("color")
    if own and g["output"].get("palette", "team") == "team":     # another team's own color
        r, gg, b = (int(own[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lum = 0.2126 * r + 0.7152 * gg + 0.0722 * b
        pal = {**pal, "color": own, "text_color": "#1a1a1a" if lum > 0.55 else "#f2f2f2"}
    logo = None
    name, short = us(g, config)
    ours = short == TEAM_DEFAULTS["short"] and name == TEAM_DEFAULTS["name"]     # 0.7.0: the IBKW logo only for IBKW
    if g["output"].get("logo", True) and team.get("logo") and ours:
        logo = Path(__file__).resolve().parents[1] / "assets" / team["logo"]
    brand = g.get("branding")
    if brand:
        if g["output"].get("palette") == "team":
            for k in ("text_color", "light"):
                if HEX.fullmatch(str(brand.get(k))):
                    pal = {**pal, k: brand[k]}
        token = brand.get("logo")
        if token != "builtin":
            logo = None
            if config and g["output"].get("logo") and re.fullmatch("[a-f0-9]{32}", str(token)):
                path = config.dir / "team-logos" / (token + ".png")
                if path.is_file():
                    logo = path
    return {**pal, "logo": logo, "name": name, "short": short}


def game_fps(game):
    """frame rate of the game video: the setting, else read from the video"""
    f = game.settings().get("fps")
    if not f:
        try:
            f = game.probe("video")["fps"]
        except FileNotFoundError:          # no video here (low data mode): the clock knows it
            f = game.read_json("clock").get("fps") if game.exists("clock") else None
            if not f:
                raise
    f = float(f)
    return int(round(f)) if abs(f - round(f)) < 1e-6 else f
