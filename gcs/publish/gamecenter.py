"""The Game Center upload file (format ibkw-gamecenter-game/1; port of web_export.py): game
data for the page (tactics board positions, events, shifts, per-player tables, optional ball /
momentum / xG blocks) plus the season summary. One file, uploaded by an editor in the Game
Center's edit mode. Settings give title, date, opponent, color, YouTube id; the video time map
comes from edit/fullgame.json (what the full-game export rendered), else the default cut.

Positions are as filmed; "attack" tells the page which goal we attack: "left" when we defend
the right goal in every period (the page's only mode so far).
"""
import json
import re

import numpy as np
import pandas as pd

from ..clock.model import GameClock
from ..core.settings import defends, us as us_names
from ..data import lineup as LU

FORMAT = "ibkw-gamecenter-game/1"
T = {"own": 0, "opp": 1}


def goal_frame(g):
    """the moment of a goal: its clock stop, or "scored" when the goal fell later"""
    return g.get("scored", g["frame"])


def default_segments(clock, fps, sb_before=20.0, sb_after=10.0, extra=10.0):
    """the full-game video = the periods back to back with padding: [[video s, game-video s, s]]"""
    pspan = [(q["running"][0][0], q["running"][-1][1]) for q in clock.periods if q["running"]]
    segs = [(a / fps - sb_before - extra, (b - a) / fps + sb_before + sb_after + 2 * extra) for a, b in pspan]
    res, v = [], 0.0
    for a, d in segs:
        a, d = round(a * fps) / fps, round(d * fps) / fps
        res.append([round(v, 4), round(a, 4), round(d, 4)])
        v += d
    return res


def clock_frame(clock, period, game_s, fps):
    """game-video frame where the period's clock shows game_s"""
    if period is None or game_s is None or period > len(clock.periods):
        return None
    for f0, f1, t0 in clock.periods[period - 1]["running"]:
        if t0 <= game_s <= t0 + (f1 - f0) / fps + 0.5:
            return int(round(f0 + (game_s - t0) * fps))
    return None

def us_color(st, config):
    """our color for the page (0.7.0): set in the game settings, or the team default for the team
    the app was made for; None = the page's neutral color"""
    from ..core.settings import TEAM
    c = (st.get("us") or {}).get("color")
    if c:
        return c
    return TEAM["color"] if us_names(st, config)[1] == TEAM["short"] else None


def summary(data, goalies):
    """small per-game totals for the season page (team, players, goalies)"""
    ev, shifts = data["events"], data["shifts"]
    on_goal = lambda e: e["goal"] or e["outcome"] == "saved"
    team = {}
    for t in ("own", "opp"):
        S = [e for e in ev if e["type"] == "shot" and e["team"] == t]
        d = [e["dist"] for e in S if e.get("dist") is not None]
        team[t] = {"attempts": len(S), "on_goal": sum(map(on_goal, S)),
                   "goals": sum(e["type"] == "goal" and e["team"] == t for e in ev),
                   "shot_goals": sum(e["goal"] for e in S),
                   "wide": sum(e["outcome"] == "wide" for e in S),
                   "blocked": sum(e["outcome"] == "blocked" for e in S),
                   "slot": sum(bool(e.get("slot")) for e in S),
                   "rebounds": sum(bool(e.get("rebound")) for e in S),
                   "dist_sum": round(sum(d), 1), "dist_n": len(d),
                   "pim": sum(e.get("minutes") or 0 for e in ev if e["type"] == "penalty" and e["team"] == t)}
    run = {r["player"]: r for r in data["stats"].get("running", [])}
    sho = {r["player"]: r for r in data["stats"].get("shooting", [])}
    names = {p["id"]: p.get("name") for p in data["players"] if p["team"] == "own"}
    goals = [e for e in ev if e["type"] == "goal" and e["team"] == "own"]
    players = {}
    for n in sorted(set(run) | set(sho)):
        a, b = run.get(n, {}), sho.get(n, {})
        q = {"name": names.get(n), "goalie": n in goalies, "position": a.get("position"),
             "g": sum(e.get("scorer") == n for e in goals), "a": sum(e.get("assist") == n for e in goals)}
        for k in ("toi_game_min", "toi_min", "shifts", "distance_km", "max_speed_kmh", "hi_dist_m",
                  "sprints", "goals_for", "goals_against", "plus_minus"):
            q[k] = a.get(k)
        for k in ("shots", "on_goal", "attempts_for", "attempts_against", "on_goal_for", "on_goal_against"):
            q[k] = b.get(k)
        sh = [s for s in shifts if s[0] == n]
        q["shift_game_s"] = round(sum(s[5] for s in sh), 1)
        q["shift_lens"] = [round(s[5], 1) for s in sh]   # each shift's playing time (season shift stats)
        q["rest_s"] = [round((b[1] - a[2]) / data["fps"], 1) for a, b in zip(sh, sh[1:])]   # breaks between them (video s)
        if q["goalie"]:   # opponent shots on goal while this goalie was on the rink
            S = [e for e in ev if e["type"] == "shot" and e["team"] == "opp" and on_goal(e)
                 and any(s[1] <= e["frame"] < s[2] for s in sh)]
            q.update(faced=len(S), saves=sum(not e["goal"] for e in S),
                     slot_faced=sum(bool(e.get("slot")) for e in S),
                     slot_saves=sum(bool(e.get("slot")) and not e["goal"] for e in S))
        players[n] = q
    xg_on = any(e.get("xg") is not None for e in ev if e["type"] == "shot")
    if xg_on:
        for t in ("own", "opp"):
            team[t]["xg"] = round(sum(e.get("xg") or 0 for e in ev if e["type"] == "shot" and e["team"] == t), 2)
        for n, q in players.items():
            q["xg"] = round(sum(e.get("xg") or 0 for e in ev if e["type"] == "shot" and e["team"] == "own"
                                and e.get("shooter") == n), 2)
    bt, bp = ball_summary(data.get("ball"), list(players), data["fps"])
    if bt:
        for t in ("own", "opp"):
            team[t].update(bt[t])
        team["ball"] = True
        for n, q in players.items():
            q.update(bp.get(n, {}))
    us, them = (int(x) for x in data["score"].split(":"))
    return {"game": data["game"], "date": data["date"], "us": data.get("us"), "us_color": data.get("us_color"),
            "them": data["them"], "title": data["title"],
            "them_color": data["them_color"], "comp": data.get("comp"), "score": data["score"],
            "result": "W" if us > them else "L" if us < them else "D", "team": team, "players": players}


def num(x):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else x



def pass_lines(passes, players, flight, team):
    """completed launched passes of a team: passer position at the release -> receiver position
    at the reception (players, nearest frame within 10 frames; else the ball); with keys
    (passer, release frame). Port of ball_cards.pass_lines."""
    comp = passes[(passes.from_team == team) & passes.launched & passes.kind.isin(["pass", "one_touch_pass"])]
    pl = players[players.player.isin(set(comp["from"]) | set(comp.to)) & players.x_m.notna()]
    by = {p: d.sort_values("frame") for p, d in pl.groupby("player")}
    b = flight.set_index("frame")

    def at(p, f):
        d = by.get(p)
        if d is not None:
            F = d.frame.to_numpy()
            i = int(np.clip(np.searchsorted(F, f), 1, len(F) - 1)) if len(F) > 1 else 0
            j = i if len(F) == 1 or abs(F[i] - f) < abs(F[i - 1] - f) else i - 1
            if abs(F[j] - f) <= 10:
                return d.x_m.iat[j], d.y_m.iat[j]
        return b.x_m.get(f, np.nan), b.y_m.get(f, np.nan)
    out, ks = [], []
    for fp, ff, tp, ft in zip(comp["from"], comp.f_from, comp.to, comp.f_to):
        (x0, y0), (x1, y1) = at(fp, ff), at(tp, ft)
        if np.isfinite([x0, y0, x1, y1]).all() and np.hypot(x1 - x0, y1 - y0) >= 1.0:
            out.append((x0, y0, x1, y1))
            ks.append((fp, int(ff)))
    return np.array(out).reshape(-1, 4), ks


def ball_block(game, players, fps, heat_step_s=0.4):
    """raw ball lists the page derives every number from: ctl, pas, blk, heat (see the old
    web_export.ball_block); None without the files"""
    ev = game.path("ball_events")
    names = ("controls", "passes", "touches", "possession")
    if not (all((ev / f"{n}.csv").exists() for n in names) and game.exists("ball_path") and game.exists("ball_flight")):
        return None
    rd = lambda n: pd.read_csv(ev / f"{n}.csv", dtype={"player": str, "from": str, "to": str})  # noqa: E731
    ctl, pas, tch, pos = rd("controls"), rd("passes"), rd("touches"), rd("possession")
    out = {"ctl": [[int(r.f0), int(r.f1), T[r.team], r.player] for r in ctl.itertuples() if r.team in T]}
    flight = pd.read_csv(game.path("ball_flight"))
    xy = {}
    for team in ("own", "opp"):
        L, keys = pass_lines(pas, players, flight, team)
        for (fp, ff), row in zip(keys, L):
            xy[(fp, ff)] = [round(float(v), 2) for v in row]
    K = {"pass": "p", "one_touch_pass": "t", "lost": "l", "out": "o"}
    rows = []
    for kind, fp, ft_, ff, to, fto, la in zip(pas.kind, pas["from"], pas.from_team, pas.f_from,
                                              pas.to, pas.f_to, pas.launched):
        if kind not in K or ft_ not in T:
            continue
        rows.append([K[kind], fp, T[ft_], int(ff), to if isinstance(to, str) else None,
                     None if pd.isna(fto) else int(fto), int(bool(la))] + xy.get((fp, int(ff)), [None] * 4))
    out["pas"] = rows
    out["blk"] = [[int(r.f0), r.player, T[r.team]] for r in tch.itertuples() if r.cls == "block" and r.team in T]
    path = pd.read_csv(game.path("ball_path"), usecols=["frame", "x_m", "y_m"])
    pos = pos[pos.team.isin(["own", "opp"]) & ~pos.dead.astype(bool)]
    step = max(1, int(round(heat_step_s * fps)))
    h = pos[pos.frame % step == 0].merge(path, on="frame").dropna(subset=["x_m", "y_m"])
    out["heat"] = [[int(f), int(round(x * 10)), int(round(y * 10)), T[t]]
                   for f, x, y, t in zip(h.frame, h.x_m, h.y_m, h.team)]
    out["heat_step"] = step
    return out


def momentum_block(game):
    if not game.exists("momentum"):
        return None
    m = pd.read_csv(game.path("momentum"))
    has_ball = bool((m.get("own_poss", pd.Series([0])).fillna(0) > 0).any()
                    or (m.get("opp_poss", pd.Series([0])).fillna(0) > 0).any())
    return {"dt": float(m.t.iloc[1] - m.t.iloc[0]) if len(m) > 1 else 10.0, "ball": has_ball,
            "p": [[round(float(v), 3) for v in m[m.period == k]["diff"]] for k in sorted(m.period.unique())]}


def xg_map(game):
    if not game.exists("xg"):
        return {}
    x = pd.read_csv(game.path("xg"))
    pro = "xg_pro" in x.columns
    return {(r.team, int(r.frame)): (round(float(r.xg), 3), round(float(r.xg_pro), 3) if pro else None)
            for r in x.itertuples() if not pd.isna(r.frame)}


def build(game, step_s=0.1, names=True, ball=True, youtube=None):
    st = game.settings()
    clock = GameClock.of(game)
    fps = float(clock.fps)
    flash = json.loads(game.path("flash").read_text(encoding="utf-8")) if game.exists("flash") else {}
    pl_all = pd.read_csv(game.path("players"), usecols=["frame", "team", "player", "x_m", "y_m"], dtype={"player": str})
    from ..data.players import off_bench
    pl = off_bench(pl_all[pl_all.team.isin(["own", "opp"])].dropna(subset=["x_m", "y_m"]))
    step = max(1, int(round(step_s * fps)))
    pl = pl[pl.frame % step == 0]
    lines = LU.load(game.path("lineup")) if game.exists("lineup") else None
    goalies = set(LU.goalies(lines)) if lines else set()
    line_of = LU.line_of(lines) if lines else {}
    roster = LU.player_names(game, flash) if names else {}
    players = []
    for (team, who), d in pl.groupby(["team", "player"]):
        d = d.sort_values("frame")
        f = (d.frame.to_numpy() // step).astype(int)
        players.append({"id": who, "team": team, "goalie": who in goalies, "line": line_of.get(who),
                        "name": roster.get(who) if team == "own" else None,
                        "f": np.diff(f, prepend=0).tolist(),
                        "x": (d.x_m.to_numpy() * 100).round().astype(int).tolist(),
                        "y": (d.y_m.to_numpy() * 100).round().astype(int).tolist()})
    own_n = sorted({q["id"] for q in players if q["team"] == "own"}, key=lambda s: int(s) if s.isdigit() else 999)
    ev = []
    goals = sorted(clock.goals, key=goal_frame)
    scs = flash.get("goals", [])
    n_us = n_them = 0
    for i, gg in enumerate(goals):
        n_us += gg["team"] == "own"
        n_them += gg["team"] == "opp"
        s = scs[i] if len(scs) == len(goals) else {}
        ev.append({"type": "goal", "frame": int(goal_frame(gg)), "team": gg["team"], "period": gg.get("period"),
                   "score": f"{n_us}:{n_them}", "scorer": s.get("scorer"), "assist": s.get("assist")})
    XG = xg_map(game)
    if game.exists("shot_table"):
        tb = pd.read_csv(game.path("shot_table"), dtype={"shooter": str})
        for r in tb.itertuples(index=False):
            ev.append({"type": "shot", "frame": int(r.shot_frame), "team": r.team, "period": int(r.period),
                       "clock": r.clock, "shooter": num(r.shooter), "outcome": r.outcome, "goal": bool(r.goal),
                       "x": num(r.x_m), "y": num(r.y_m), "dist": num(r.dist_m), "angle": num(r.angle_deg),
                       "strength": r.strength, "on_rink": num(r.own_on_rink), "line_on": num(r.own_line_on_rink),
                       "slot": bool(r.in_slot), "band": num(r.dist_band), "rebound": bool(r.rebound),
                       "xg": XG.get((r.team, int(r.frame)), (None, None))[0],
                       "xg_pro": XG.get((r.team, int(r.frame)), (None, None))[1]})
    for q in flash.get("penalties") or []:
        fr = clock_frame(clock, q.get("period"), q.get("game_s"), fps)
        if fr is not None:
            ev.append({"type": "penalty", "frame": fr, "period": q.get("period"), "team": q.get("team"),
                       "minutes": q.get("minutes"), "player": q.get("player"), "code": q.get("code")})
    shifts = []
    if game.exists("shifts"):
        sh = pd.read_csv(game.path("shifts"), dtype={"player": str})
        for r in sh.itertuples(index=False):
            shifts.append([r.player, int(r.start_frame), int(r.end_frame), round(float(r.length_s), 1),
                           round(float(r.distance_m)), round(float(r.game_length_s), 1)])
    ev.sort(key=lambda e: e["frame"])
    stats = {}
    for key, fk, col in (("running", "shift_players", "player"), ("shooting", "shot_players", "shooter")):
        if game.exists(fk):
            t = pd.read_csv(game.path(fk), dtype={col: str}).rename(columns={col: "player"})
            t = t.astype(object).where(t.notna(), None)
            stats[key] = t.to_dict("records")
    periods = [{"start": q["start_frame"], "end": q["end_frame"],
                "running": [[int(a), int(b), round(float(t), 2)] for a, b, t in q["running"]]}
               for q in clock.periods]
    segs = None
    if game.exists("fullgame"):
        segs = json.loads(game.path("fullgame").read_text(encoding="utf-8")).get("segments")
    sides = [defends(st, k) for k in range(1, len(clock.periods) + 1)]
    data = {
        "game": gc_id(game), "title": st.get("title") or f"{flash.get('home')} – {flash.get('away')}",
        "date": st.get("date") or flash.get("date"),
        "flash": {k: flash.get(k) for k in ("game_id", "competition", "venue", "time", "home", "away") if flash.get(k)},
        "us": us_names(st, game.config)[1], "us_color": us_color(st, game.config),
        "them": st["opponent"]["short"], "them_color": st["opponent"]["color"],
        "youtube": youtube_id(youtube or st.get("youtube")), "fps": fps, "step": step,
        "segments": segs or default_segments(clock, fps), "periods": periods,
        "score": f"{n_us}:{n_them}", "players": players, "own": own_n, "stats": stats,
        "lines": [{"name": ln.name, "extra": ln.extra, "slots": dict(ln)} for ln in lines or []],
        "events": ev, "shifts": shifts,
        "attack": "left" if all(s == "right" for s in sides) else ["left" if s == "right" else "right" for s in sides],
    }
    from ..core.geometry import dims
    from ..core.settings import play
    D, PL = dims(st), play(st)
    if not D.large:                 # optional blocks: only for other rinks / modes (the page draws 40 x 20, 5 + goalie without them)
        data["rink"] = D.as_dict()
    if PL["mode"] != "5+1":
        data["mode"] = {"mode": PL["mode"], "field": PL["field"], "goalie": PL["goalie"], "label": PL["label"]}
    b = ball_block(game, pl_all, fps) if ball and st.get("ball", True) else None
    if b:
        data["ball"] = b
    mom = momentum_block(game)
    if mom:
        data["momentum"] = mom
    return {"format": FORMAT, "data": data, "summary": summary(data, goalies)}


ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")     # the Game Center server's game id rule


def gc_id(game):
    """#36: the game's Game Center id: setting gamecenter_id, else <our short>_<their short>_<date>
    from the game settings (e.g. ibkw_drl_20261219; the date keeps a second game against the same
    team apart). Games uploaded before 0.7.0 used ibk_<their short>: their folders keep it in
    gamecenter_id so a new upload replaces the old one. Never the folder name."""
    st = game.settings()
    gid = st.get("gamecenter_id")
    if not gid:
        def slug(v):
            return re.sub(r"[^a-z0-9]", "", str(v or "").lower().replace("ä", "ae").replace("ö", "oe")
                          .replace("ü", "ue"))
        ours = slug(us_names(st, game.config)[1]) or "us"
        theirs = slug((st.get("opponent") or {}).get("short"))
        date = (st.get("date") or "").replace("-", "")
        parts = [ours] + ([theirs] if theirs and theirs != "opp" else []) + ([date] if date else [])
        gid = "_".join(parts) if len(parts) > 1 else game.uid
    gid = str(gid).lower()
    if not ID_RE.match(gid):
        raise ValueError(f"Game Center id {gid!r} is not valid (a-z, 0-9, _ and -; set it in Game settings)")
    return gid


def youtube_id(v):
    """#37: a full YouTube URL or the bare id -> the id"""
    if not v:
        return None
    v = str(v).strip()
    m = re.search(r"(?:v=|youtu\.be/|/shorts/|/live/|/embed/)([A-Za-z0-9_-]{11})", v)
    return m.group(1) if m else (v if re.fullmatch(r"[A-Za-z0-9_-]{11}", v) else None)


def export(game, dest, log=print, **opts):
    """write the upload file: dest ending in .json = exactly that file (#35), else <dest>/<id>.json"""
    from pathlib import Path
    yt = youtube_id(opts.get("youtube"))
    if opts.get("youtube") and not yt:
        raise ValueError(f"not a YouTube link or id: {opts['youtube']}")
    if yt and yt != game.settings().get("youtube"):
        game.update_settings({"youtube": yt})      # remembered for the next export
    up = build(game, **{k: v for k, v in opts.items() if k in ("step_s", "names", "ball", "youtube")})
    p = Path(dest)
    if p.suffix.lower() != ".json":
        p = p / f"{gc_id(game)}.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(up, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    log(f"{p} ({p.stat().st_size / 1e6:.1f} MB): upload it in the Game Center's edit mode")
    return p


def ball_summary(b, players_own, fps):
    """season-page totals from the raw ball lists (as the page counts them)"""
    if not b:
        return None, {}
    team = {}
    for t, k in (("own", 0), ("opp", 1)):
        att = [r for r in b["pas"] if r[2] == k and r[6] and r[0] in "ptlo"]
        comp = [r for r in att if r[0] in "pt"]
        fw = [r for r in comp if r[7] is not None]
        gain = lambda r: (r[7] - r[9]) if k == 0 else (r[9] - r[7])   # noqa: E731  towards the attacked goal
        team[t] = {"poss_s": round(sum(r[1] - r[0] for r in b["ctl"] if r[2] == k) / fps, 1),
                   "pass_att": len(att), "pass_comp": len(comp),
                   "pass_fwd": sum(gain(r) >= 3 for r in fw), "pass_xy": len(fw)}
    pl = {}
    for n in players_own:
        att = [r for r in b["pas"] if r[1] == n and r[2] == 0 and r[6]]
        pl[n] = {"poss_s": round(sum(r[1] - r[0] for r in b["ctl"] if r[3] == n and r[2] == 0) / fps, 1),
                 "pass_att": len(att), "pass_comp": sum(r[0] in "pt" for r in att),
                 "pass_rec": sum(r[4] == n and r[2] == 0 and r[6] and r[0] in "pt" for r in b["pas"]),
                 "won": sum(r[4] == n and r[0] == "l" for r in b["pas"]),
                 "lost": sum(r[1] == n and r[0] == "l" and not r[6] for r in b["pas"])}
    return team, pl
