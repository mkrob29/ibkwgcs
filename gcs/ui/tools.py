"""Back ends of the check tools: what each tool shows (get) and what a person's work saves (post).
Every file is written in the format the old tools wrote, so all steps read it unchanged."""
import csv
import datetime as dt
import functools
import json
import threading
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

from ..core import ffmpeg, runner, roster
from ..core.settings import game_fps


class ToolError(ValueError):
    pass


# ---------------------------------------------------------------- frames and clips
@functools.lru_cache(maxsize=48)
def _frame(path, mtime, f, w):
    img = ffmpeg.frame(path, f)
    if img.shape[1] > w:
        img = cv2.resize(img, (w, int(round(img.shape[0] * w / img.shape[1]))), interpolation=cv2.INTER_AREA)
    return cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])[1].tobytes()


def frame_jpeg(game, f, w=1280, src="auto"):
    key = "view" if src == "auto" and game.exists("view") else ("video" if src in ("auto", "video") else src)
    p = game.path(key)
    return _frame(str(p), p.stat().st_mtime, int(f), int(w))


_clips = {}
_clips_lock = threading.Lock()


def review_clip(game, track):
    return clips_of(game).clip(track)


def video_info(game):
    """size, frames and the media key of the video the tools play; without the videos on this
    computer (low data mode) from setup/media_info.json ("media": None)"""
    key = "view" if game.exists("view") else "video" if game.exists("video") else None
    try:
        info = game.probe(key or "video")   # without the video: remembered size and length
    except FileNotFoundError:               # a game folder from before 0.4.0: length from the full-game cut
        segs = game.read_json("fullgame").get("segments") if game.exists("fullgame") else []
        dur = max((a + d for _, a, d in segs), default=3600.0) + 60
        info = {"frames": int(dur * game_fps(game)), "width": 3840, "height": 2160}
    try:
        vid = game.probe("video") if key != "video" else info
    except FileNotFoundError:
        vid = info
    return {"fps": game_fps(game), "frames": info["frames"], "width": info["width"], "height": info["height"],
            "media": key, "duration": info["frames"] / max(1e-6, game_fps(game)), "src_width": vid["width"]}


def save(game, key, data):
    """write a person's work only when it changed: an unchanged save must not make every later
    step out of date"""
    if game.exists(key):
        try:
            if game.read_json(key) == json.loads(json.dumps(data)):
                return False
        except ValueError:
            pass
    game.write_json(key, data)
    return True


def hms(f, fps):
    s = f / fps
    return f"{int(s // 3600)}:{int(s % 3600 // 60):02d}:{s % 60:05.2f}"


# ---------------------------------------------------------------- per tool
def periods_get(game, q):
    return {"video": video_info(game), "periods": game.read_json("periods")["periods"] if game.exists("periods") else []}


def periods_post(game, b):
    fps = game_fps(game)
    ps = sorted([int(a), int(e)] for a, e in b["periods"])
    if not ps or any(e <= a for a, e in ps) or any(ps[i][1] > ps[i + 1][0] for i in range(len(ps) - 1)):
        raise ToolError("periods must have a start before the end and must not overlap")
    info = ffmpeg.probe(game.path("video"))
    save(game, "periods", {
        "video": game.path("video").name, "fps": fps, "n_frames": info["frames"],
        "marks": [m for a, e in ps for m in ([a, "b"], [e, "e"])],
        "periods": [{"start_frame": a, "end_frame": e, "start": hms(a, fps), "end": hms(e, fps)} for a, e in ps]})


def rink_get(game, q):
    r = game.read_json("rink") if game.exists("rink") else None
    v = video_info(game)
    f = int((r or {}).get("time_s", 900) * v["fps"]) if r else int(min(900 * v["fps"], v["frames"] // 3))
    from ..core.geometry import corner_targets, dims
    from ..core.settings import main_camera
    D, mc = dims(game), main_camera(game)
    names, _ = corner_targets(D, mc["place"], mc["bench"])
    if r and r.get("corner_order") and r["corner_order"] != names:
        r = None            # the camera place changed: corners must be clicked again in the new order
    return {"video": v, "rink": r, "frame": f, "corners": names, "camera": mc["place"], "size": [D.L, D.W]}


def rink_post(game, b):
    pts = [[round(float(x), 1), round(float(y), 1)] for x, y in b["corners_px"]]   # BL, FL, FR, BR
    if len(pts) != 4:
        raise ToolError("four corners needed")
    from ..core.geometry import corner_targets, dims
    from ..core.settings import main_camera
    D, mc = dims(game), main_camera(game)
    L, W = D.L, D.W
    order, dst = corner_targets(D, mc["place"], mc["bench"])
    dst = np.array(dst, np.float32)
    old = game.read_json("rink") if game.exists("rink") else {}
    if old.get("corners_px") == pts and old.get("rink_size_m") == [L, W] and old.get("corner_order") == order:
        return
    H_m2p = cv2.getPerspectiveTransform(dst, np.array(pts, np.float32))       # as the old rink_mask.py
    H_p2m = np.linalg.inv(H_m2p)
    info = ffmpeg.probe(game.path("video"))
    save(game, "rink", {
        "video": game.path("video").name, "frame_size": [info["width"], info["height"]],
        "time_s": round(int(b.get("frame", 0)) / game_fps(game), 2), "rink_size_m": [L, W],
        "corner_order": order, "camera": mc["place"],
        "corners_px": pts, "corners_m": dst.tolist(),
        "H_m_to_px": H_m2p.tolist(), "H_px_to_m": H_p2m.tolist(), "rink_polygon": pts})


def lineup_get(game, q):
    from ..core.settings import play
    from ..data.lineup import mode_slots
    fl = game.read_json("flash") if game.exists("flash") else {}
    lu = game.read_json("lineup") if game.exists("lineup") else None
    pl = play(game)
    return {"lineup": lu, "players": roster.for_game(game), "slots": mode_slots(pl["mode"], (lu or {}).get("lines")), "mode": pl["label"],
            "roster": [r for r in fl.get("roster", []) if r.get("num") not in (None, "")]}


def lineup_post(game, b):
    from ..data import lineup as LU
    d = {"lines": b["lines"]}
    lines = LU.parse(d)
    if "players" in b:
        nums = LU.numbers(lines)
        if not nums:
            raise ToolError("Select a player or enter a jersey number in a line")
        if b["players"]:
            d["players"] = roster.selection(game, b["players"], nums)
    save(game, "lineup", d)


def board_get(game, q):
    v = video_info(game)
    per = game.read_json("periods")["periods"] if game.exists("periods") else []
    f = (per[0]["start_frame"] + per[0]["end_frame"]) // 2 if per else v["frames"] // 3
    return {"video": v, "area": game.read_json("board_area") if game.exists("board_area") else None, "frame": f}


def board_post(game, b):
    from ..clock import board as B
    if b.get("kind") == "none":        # 0.7.0: no scoreboard in the picture: the person marks the stops
        old = game.read_json("board_area") if game.exists("board_area") else {}
        if old.get("kind") != "none":
            game.write_json("board_area", {"kind": "none", "found": "person"})
        return
    box = [int(x) for x in b["box"]]
    if b.get("test"):
        per = game.read_json("periods")["periods"]
        probe = [int(q["start_frame"] + (q["end_frame"] - q["start_frame"]) * u) for q in per for u in (.2, .5, .8)]
        kind = B.test_read(str(game.path("video")), box, probe, game_fps(game))
        return {"kind": kind}
    old = game.read_json("board_area") if game.exists("board_area") else {}
    if old.get("box") != box or old.get("kind") != (b.get("kind") or "digits"):
        game.write_json("board_area", {"kind": b.get("kind") or "digits", "box": box, "found": "person"})


TYPES = ["our goal", "their goal", "timeout", "penalty", "other", "not a stop"]


def stops_get(game, q):
    c = game.read_json("clock")
    fps = float(c.get("fps") or game_fps(game))
    items = []
    for k, p in enumerate(c["periods"]):
        types = p.get("types") or [None] * len(p["stops"])
        for j, (a, e) in enumerate(p["stops"]):
            items.append({"period": k + 1, "k": k, "j": j, "start": a, "end": e, "type": types[j],
                          "seconds": round((e - a) / fps, 1)})
    fl = game.read_json("flash") if game.exists("flash") else {}
    return {"video": video_info(game), "fps": fps, "stops": items, "types": TYPES, "reviewed": c.get("reviewed", False),
            "goals": c.get("goals", []), "flash_goals": fl.get("goals", []), "board": c.get("board")}


def stops_post(game, b):
    """b: {"types": {"k,j": type}, "moves": {"k,j": [start, end]}, "done": bool}"""
    from ..clock.board import rebuild
    c = game.read_json("clock")
    fps = float(c.get("fps") or game_fps(game))
    old_goals = c.get("goals", [])
    for k, p in enumerate(c["periods"]):
        p.setdefault("types", [None] * len(p["stops"]))
        for j in range(len(p["stops"])):
            key = f"{k},{j}"
            if key in (b.get("moves") or {}):
                p["stops"][j] = [int(x) for x in b["moves"][key]]
            if key in (b.get("types") or {}):
                p["types"][j] = b["types"][key]
        keep = [j for j in range(len(p["stops"])) if p["types"][j] != "not a stop"]
        p["stops"] = [p["stops"][j] for j in keep]
        p["types"] = [p["types"][j] for j in keep]
        order = np.argsort([s[0] for s in p["stops"]], kind="stable")
        p["stops"] = [p["stops"][i] for i in order]
        p["types"] = [p["types"][i] for i in order]
        rebuild(p, fps)
    goals = [{"frame": int(s[0]), "team": "own" if t == "our goal" else "opp", "period": k + 1}
             for k, p in enumerate(c["periods"]) for s, t in zip(p["stops"], p["types"]) if t in ("our goal", "their goal")]
    goals = sorted(goals + [g for g in old_goals if g.get("no_stop")], key=lambda g: g["frame"])
    scored = {g["frame"]: g["scored"] for g in old_goals if "scored" in g}
    for g in goals:
        if g["frame"] in scored:
            g["scored"] = scored[g["frame"]]
    c["goals"] = goals
    if b.get("done"):
        c["reviewed"] = True
    save(game, "clock", c)
    if b.get("done"):
        runner.mark_done(game, "stops")


def _hex(lab_w):
    lab = np.clip(np.array(lab_w) / [0.5, 1, 1], 0, 255).astype(np.uint8).reshape(1, 1, 3)
    b, g, r = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)[0, 0]
    return f"#{r:02x}{g:02x}{b:02x}"


def team_groups_get(game, q):
    from ..track import team as T
    d = T.load_groups(game)
    return {"groups": [{"color": _hex(c), "name": n, "share": (d.get("share") or [None] * len(d["names"]))[i],
                        "how": (d.get("how") or [""] * len(d["names"]))[i]} for i, (c, n) in enumerate(zip(d["centers"], d["names"]))],
            "needs_check": d.get("needs_check", False), "names": list(T.NAMES),
            "sheet": game.path("team_groups").with_suffix(".jpg").exists()}


def color_groups_get(game, q):
    d = game.read_json("color_groups")
    from ..track import team as T
    return {"groups": [{"color": _hex(c), "name": n, "share": d["share"][i], "how": d["how"][i]}
                       for i, (c, n) in enumerate(zip(d["centers"], d["names"]))],
            "names": list(T.NAMES), "named": d.get("named", False), "people": d.get("people"), "frames": d.get("frames")}


def color_groups_post(game, b):
    from ..track import team as T
    T.name_quick_groups(game, list(b["names"]))
    return {"ok": True}


def team_groups_post(game, b):
    from ..track import team as T
    if list(b["names"]) == T.load_groups(game)["names"] and game.exists("team"):
        return
    T.apply_names(game, list(b["names"]), log=lambda *a: None)
    d = game.read_json("team_groups")
    d["needs_check"] = False
    d["how"] = ["set by a person"] * len(d["names"])
    game.write_json("team_groups", d)


def review_ids_get(game, q):
    a = pd.read_csv(game.path("assign"), dtype={"label": str, "second": str}).fillna("")
    dec = game.read_json("review").get("decisions", {}) if game.exists("review") else {}
    lu = lineup_get(game, q)
    fps = game_fps(game)
    rows = a[[c for c in ("track_id", "start", "end", "seconds", "label", "p", "second", "p2", "how", "switch",
                          "team", "bench", "blocked") if c in a]]
    return {"fps": fps, "tracks": rows.to_dict("records"), "decisions": dec,
            "numbers": sorted({n for ln in (lu["lineup"] or {"lines": []})["lines"] for s, v in ln.items()
                               if s not in ("name", "extra") for n in (v if isinstance(v, list) else [v]) if n},
                              key=lambda x: int(x) if x.isdigit() else 999),
            "thumbs": game.exists("thumbs"), "video": video_info(game)}


def clips_of(game):
    from ..ids.review_clips import Clips
    with _clips_lock:
        c = _clips.get(game.uid)
        if c is None:
            c = _clips[game.uid] = Clips(game)
    return c


def _scores(gs):
    out, us, them = [], 0, 0
    for g in gs.goals:
        us += g["team"] == "own"
        them += g["team"] != "own"
        out.append(f"{us}:{them}")
    return out


def low_source(game):
    """0.4.0, low data mode: the full-game video on YouTube and its cut (YouTube second -> game-video
    second), or why it can't be used"""
    import re
    st = game.settings()
    yt = (st.get("youtube") or "").strip()
    m = re.search(r"(?:v=|youtu\.be/|embed/|shorts/|live/)([A-Za-z0-9_-]{11})", yt) or re.fullmatch(r"([A-Za-z0-9_-]{11})", yt)
    segs = game.read_json("fullgame").get("segments") if game.exists("fullgame") else None
    why = None if m and segs else ("the YouTube link of the full-game video is missing (Game settings › Game)" if not m
                                  else "the full-game cut is missing (edit/fullgame.json: written when the full-game video is exported)")
    return {"youtube": m.group(1) if m else None, "segments": segs or [], "why": why}


def review_track_get(game, q):
    """one track for the ID check: clip timing (game frame = f0 + clip second * fps) and the
    network's proposed segments (where the predicted player changes)"""
    c = clips_of(game)
    t = int(q["track"])
    info = c.clip_info(t)
    try:
        _, segs = c.timeline(t)
    except (FileNotFoundError, KeyError, ValueError):
        segs = []
    return {**info, "proposed": [[int(f), str(lab)] for f, lab in segs]}


def review_ids_post(game, b):
    """b: {"decisions": {track: {"label": ..., "segs": [[frame, label], ...]?}}} merged into review.json"""
    d = game.read_json("review") if game.exists("review") else {"decisions": {}}
    for t, v in (b.get("decisions") or {}).items():
        if v is None:
            d["decisions"].pop(str(t), None)
        else:
            d["decisions"][str(t)] = {**v, "by": "user"}
    d["checked"] = d.get("checked") or []
    save(game, "review", d)


def label_issues_get(game, q):
    from ..ids import issues_tool as IT
    op = q.get("op")
    if op == "boxes":
        return IT.boxes(game, int(q["lo"]), int(q["hi"]))
    if op == "track":
        return IT.track(game, int(q["t"]))
    # the list is (re)made when there is none yet, or when the ID check was applied since (fixes
    # made here don't remake it: the list stays while you work through it)
    if game.exists("labels") and (not game.exists("issues") or (
            game.exists("labels_auto") and game.path("labels_auto").stat().st_mtime > game.path("issues").stat().st_mtime)):
        from ..ids import check
        check.find(game, log=lambda *a: None)
    rows = pd.read_csv(game.path("issues"), dtype={"label": str}).fillna("").to_dict("records") if game.exists("issues") else []
    from ..ids import labels as LB
    labels, _ = LB.load(game.path("labels"))
    out = {"issues": rows, "video": video_info(game), "fps": game_fps(game),
           "labels": {str(k): v for k, v in labels.items()}}
    if q.get("op") == "page":
        st = game.settings()
        out.update(IT.overview(game), video=video_info(game),
                   title=f"{st.get('date') or ''} vs {(st.get('opponent') or {}).get('name') or ''}")
    return out


def label_issues_post(game, b):
    """page ops (assign / unlabel / split / decide / finish), else the old form:
    b: {"issue": row, "decision": "ok" | "fixed", "relabel": {track: label}?, "done": bool}"""
    from ..ids import issues_tool as IT
    op = b.get("op")
    if op == "assign":
        return IT.assign(game, b["t"], b["label"], b.get("issue"))
    if op == "unlabel":
        return IT.unlabel(game, b["t"])
    if op == "split":
        return IT.split(game, b["t"], b["f"])
    if op == "assign_from":
        return IT.assign_from(game, b["t"], b["label"], b["f"], b.get("old"))
    if op == "decide":
        return IT.decide(game, b["issue"], b.get("decision", "ok"), b.get("actions"))
    if op == "finish":
        n = IT.dup_recheck(game)
        if n:
            return {"ok": False, "new": n}
        runner.mark_done(game, "label_check")
        return {"ok": True, "new": 0}
    from ..ids import labels as LB
    if b.get("relabel"):
        labels, splits = LB.load(game.path("labels"))
        for t, lab in b["relabel"].items():
            if lab in ("", None):
                labels.pop(int(t), None)
            else:
                labels[int(t)] = LB.norm(lab)
        LB.save(game.path("labels"), labels, splits)
        tr = pd.read_csv(game.path("tracks"), usecols=["frame", "track_id", "row"])
        LB.save_rows(game.path("labels_rows"), LB.apply_splits(tr, splits), labels)
        from ..ids import review
        review.record_fixes(game, b["relabel"])      # applying the ID check again keeps them
    if b.get("issue"):
        r = b["issue"]
        p = game.path("issues_reviewed")
        new = not p.exists()
        with open(p, "a", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            if new:
                w.writerow(["time", "issue", "kind", "label", "f0", "f1", "decision", "actions"])
            w.writerow([dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), r["issue"], r["kind"], r["label"], r["f0"],
                        r["f1"], b.get("decision", "ok"),
                        " ".join(f"{t}={v}" for t, v in (b.get("relabel") or {}).items())])
    if b.get("done"):
        runner.mark_done(game, "label_check")


def report_get(game, q):
    from ..core import report
    return report.quality(game, save=False)


def clock_edit_get(game, q):
    from ..clock.edit import data
    return data(game)


def clock_edit_post(game, b):
    from ..clock.edit import save as save_clock
    return save_clock(game, b)


def flash_get(game, q):
    d = game.read_json("flash")
    return {"goals": d.get("goals", []), "penalties": d.get("penalties", []), "us": d.get("us")}


def manual_get(game, q):
    from ..publish import manual
    return manual.load(game)


def manual_post(game, b):
    from ..publish import manual
    try:
        out = manual.save(game, b.get("data") or {})
    except manual.ManualError as e:
        raise ToolError(str(e)) from e
    return {"ok": True, "score": out["score"], "goals": len(out["goals"]), "penalties": len(out["penalties"])}


def flash_side_post(game, b):
    """b: {"side": "home" | "away", "remember": bool} -> saved; the page then fetches again"""
    from ..publish import flash
    try:
        team = flash.choose_side(game, b.get("side"), bool(b.get("remember", True)))
    except flash.FlashError as e:
        raise ToolError(str(e)) from e
    return {"ok": True, "team": team}


def flash_side_get(game, q):
    st = game.settings()
    return {"sides": game.read_json("flash_sides") if game.exists("flash_sides") else None,
            "chosen": st.get("flash_us")}


def flash_post(game, b):
    from ..publish.flash import edit
    d = edit(game, b.get("goals"), b.get("penalties"))
    return {"ok": True, "goals": d["goals"], "penalties": d["penalties"]}


def grade_get(game, q):
    from ..render import grade
    from ..core.layout import extra_cameras
    cams = grade.cameras(game)
    names = {"main": "Main camera", **{c["id"]: c["name"] for c in extra_cameras(game)}}
    return {"cameras": [{"id": c, "name": names.get(c, c), "grade": grade.load(game, c),
                         "stills": grade.still_times(game, int(q.get("n", 8)), c)} for c in cams],
            "grade": grade.load(game), "default": grade.DEFAULT, "stills": grade.still_times(game, int(q.get("n", 8))),
            "title": f"{game.settings().get('date') or ''} vs {(game.settings().get('opponent') or {}).get('name') or ''}"}


def grade_post(game, b):
    from ..render import grade
    grade.save(game, b["grade"], b.get("camera", "main"))
    return {"ok": True}


GET = {"color_groups": color_groups_get, "clock_edit": clock_edit_get, "flash": flash_get, "manual": manual_get, "flash_side": flash_side_get, "grade": grade_get, "review_track": review_track_get, "report": report_get, "periods": periods_get, "rink": rink_get, "lineup": lineup_get, "board": board_get, "stops": stops_get,
       "team_groups": team_groups_get, "review_ids": review_ids_get, "label_issues": label_issues_get}
POST = {"color_groups": color_groups_post, "clock_edit": clock_edit_post, "flash": flash_post, "manual": manual_post, "flash_side": flash_side_post, "grade": grade_post, "periods": periods_post, "rink": rink_post, "lineup": lineup_post, "board": board_post, "stops": stops_post,
        "team_groups": team_groups_post, "review_ids": review_ids_post, "label_issues": label_issues_post}


def get(tool, game, q):
    if tool not in GET:
        raise ToolError(f"the '{tool}' tool is not in this version yet")
    try:
        return GET[tool](game, q)
    except FileNotFoundError as e:
        from pathlib import Path
        raise ToolError(f"this needs {Path(e.filename or '?').name}, which this game doesn't have yet "
                        f"(run the steps before it)") from None


def post(tool, game, b):
    if tool not in POST:
        raise ToolError(f"the '{tool}' tool is not in this version yet")
    return POST[tool](game, b)


from . import tools_more as _more   # noqa: E402  (the later editors register here)
GET.update(_more.GET)
POST.update(_more.POST)
