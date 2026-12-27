"""The GUI's local web server: the page (web/), its JSON API and the game's media for the check
tools. Listens on 127.0.0.1 only."""
import argparse
import json
import re
import mimetypes
import os
import threading
import traceback
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from ..core import packages, teams, roster
from ..core.catalog import EXPORT_BY_ID, TOOL_BY_ID
from ..core.config import Config
from ..core.layout import FILES, Game, create_game, is_dir
from . import jobs, pick, state, tools

WEB = Path(__file__).resolve().parent / "web"
CFG = None
SERVER = []          # the running server (for /api/quit)


class ApiError(Exception):
    def __init__(self, msg, code=400):
        super().__init__(msg)
        self.code = code


def find(gid):
    for g in CFG.games():
        if g.id == gid or g.uid == gid:
            return g
    raise ApiError(f"no game {gid!r}", 404)


def cli_game(g):
    return str(g.dir)


# ---------------------------------------------------------------- POST handlers
def api_run(b):
    g = find(b["game"])
    t = TOOL_BY_ID[b["tool"]]
    if jobs.running(g.id):
        raise ApiError("something is already running for this game")
    from ..core import runner
    allowed = list(t.after) if b.get("after") else list(t.steps)
    steps = allowed if b.get("rerun") else runner.plan(g, steps=allowed)
    steps = [s for s in steps if s in allowed]
    if not steps:
        raise ApiError("nothing to do: every step is done or waiting for input")
    if not b.get("overwrite") and not b.get("models_ok"):   # a network file is missing: ask first
        need = {"identify": ("ids", "identification network"), "ball_detect": ("ball", "ball detector")}
        miss = [(s, *need[s]) for s in steps if s in need and not g.config.model(need[s][0]).exists()]
        if miss:
            from ..core.steps import BY_ID
            first = BY_ID[miss[0][0]].title
            return {"confirm": "Missing: " + ", ".join(f"the {w}" for _, _, w in miss)
                    + f" (This computer > Networks). The run will stop at '{first}'. Start anyway?",
                    "models": True}
    if not b.get("overwrite"):          # checked work would be replaced: ask first
        from ..core.steps import BY_ID
        prot = [(s, k, e) for s in steps for k, e in runner.protected(g, BY_ID[s])]
        if prot:
            what = "; ".join(f"{BY_ID[s].title} replaces {k} (checked in {BY_ID[e].title})" for s, k, e in prot)
            kept = " The fixes made in Label issues are kept." if any(s == "apply_review" for s, _, _ in prot) else ""
            return {"confirm": f"{what}.{kept} A copy is kept in the game folder's backup folder. Run anyway?"}
    args = ["run", cli_game(g)] + steps + (["--overwrite"] if b.get("overwrite") else []) + ["--chain"] \
        + ([] if b.get("rerun") else ["--replan", ",".join(allowed)])
    j = jobs.start(t.title, g.id, args, steps)
    return {"job": j.id, "steps": steps}


def api_export(b):
    g = find(b["game"])
    x = EXPORT_BY_ID[b["export"]]
    dest = b.get("dest")
    if not dest:
        raise ApiError("choose where to save")
    args = ["export-media", cli_game(g), x.id, dest] + [f"{k}={json.dumps(v)}" for k, v in (b.get("options") or {}).items()]
    j = jobs.start(f"Export: {x.title}", g.id, args)
    return {"job": j.id}


def api_clipfile_save(b):
    """0.4.0 low data mode: one clip / the reel as a data file"""
    from ..core import clipfile
    g = find(b["game"])
    try:
        d = clipfile.make(g, b["kind"], b.get("options") or {}, int(b.get("index") or 0))
    except clipfile.ClipFileError as e:
        raise ApiError(str(e)) from None
    return {"path": str(clipfile.write(d, b["dest"])), "name": d["name"]}


def api_render_check(b):
    """what each data file holds and whether this computer can render it"""
    from ..core import clipfile
    out = []
    for f in b.get("files") or []:
        r = {"file": f, "name": Path(f).name}
        try:
            d = clipfile.read(f)
            g = clipfile.find_game(CFG, d)
            gi = d.get("game") or {}
            r.update(kind=d["kind"], kind_title=clipfile.KINDS[d["kind"]], clip=d.get("name"), summary=clipfile.summary(d),
                     game_title=gi.get("title") or f"{gi.get('date')} {gi.get('opponent')}", game=g.id if g else None,
                     missing=clipfile.missing(g, d) if g else None, out=clipfile.out_name(d), options=d.get("options") or {},
                     made_at=d.get("made_at"), studio=d.get("studio"))
        except clipfile.ClipFileError as e:
            r["error"] = str(e)
        out.append(r)
    return {"files": out}


def api_render_files(b):
    files, folder = b.get("files") or [], b.get("folder")
    if not files:
        raise ApiError("choose the data files first")
    if not folder:
        raise ApiError("choose the folder for the videos")
    if jobs.running(""):
        raise ApiError("a render from files is already running")
    j = jobs.start(f"Render from files ({len(files)})", "", ["render-files", *files, "--out", folder],
                   [f"file{i + 1}" for i in range(len(files))])
    return {"job": j.id}


def api_settings(b):
    g = find(b["game"])
    g.update_settings(b["changes"])
    return {"ok": True}


def api_new(b):
    key = b.get("team", teams.DEFAULT)
    teams.check_folder(CFG, b["folder"], key)
    st = teams.defaults(CFG, key) if "team" in b else {}
    g = create_game(b["folder"], {**st, **(b.get("settings") or {})}, CFG)
    teams.assign(CFG, g.dir, key)
    return {"game": g.id}


def api_add(b):
    folder = Path(b["folder"]).expanduser()
    if not (folder / "game.json").exists():
        raise ApiError("not a game folder (no game.json)")
    key = b.get("team", teams.DEFAULT)
    teams.check_folder(CFG, folder, key)
    CFG.add_game(folder)
    teams.assign(CFG, folder, key)
    return {"game": Game(folder, CFG).id}


def api_remove(b):
    CFG.remove_game(find(b["game"]).dir)
    return {"ok": True}


def api_link(b):
    g = find(b["game"])
    if b["key"] == "alt4k" and b.get("path"):      # a straightened second camera from altview.py: its view too
        from ..render import altview
        try:
            altview.adopt(g, b["path"], log=lambda *_: None)
        except (ValueError, FileNotFoundError, KeyError) as e:
            raise ApiError(f"not usable for this game: {e}") from None
        return {"ok": True}
    g.link(b["key"], b.get("path") or None)
    return {"ok": True}


def api_machine(b):
    for k in ("us", "media_dir", "device"):
        if k in b:
            CFG.data[k] = b[k]
    CFG.save()
    return {"ok": True}


def api_folder_export(b):
    return {"path": str(packages.export(find(b["game"]), b["dest"]))}


def api_folder_import(b):
    g = find(b["game"])
    rep = packages.import_delta(g, b["source"], force=b.get("force") or [], dry_run=bool(b.get("dry_run")))
    return {k: (v if isinstance(v, (list, str, type(None))) else str(v)) for k, v in rep.items()}


def api_folder_open(b):
    key = b.get("team", teams.DEFAULT)
    teams.check_folder(CFG, b["folder"], key)
    g = packages.open_new(b["source"], b["folder"], CFG) if hasattr(packages, "open_new") else None
    if g:
        teams.assign(CFG, g.dir, key)
    return {"game": g.id if g else None}


def api_put_file(b):
    from ..core import altcam
    return {"path": str(altcam.put(find(b["game"]), b["key"], b["path"]))}


POST = {"player": lambda b: roster.update(CFG, b), "team": lambda b: teams.save(CFG, b),
        "clipfile_save": api_clipfile_save, "render_check": api_render_check, "render_files": api_render_files,
        "put_file": api_put_file, "run": api_run, "export": api_export, "settings": api_settings, "new": api_new, "add": api_add,
        "remove": api_remove, "link": api_link, "machine": api_machine, "folder_export": api_folder_export,
        "folder_import": api_folder_import, "folder_open": api_folder_open,
        "job_stop": lambda b: (jobs.JOBS[int(b["id"])].stop(), {"ok": True})[1],
        "pick": lambda b: {"path": pick.pick(b.get("kind", "folder"), b.get("title", "Choose"), b.get("default", ""))},
        "quit": lambda b: (shutdown(SERVER[0]), {"ok": True})[1] if SERVER else {"ok": False},
        "model": lambda b: api_model(b), "train_ids": lambda b: api_train_ids(b),
        "install_compute": lambda b: api_install_compute(b),
        "train_ball": lambda b: api_train_ball(b), "ball_use": lambda b: api_ball_use(b),
        "ball_labels": lambda b: api_ball_labels(b), "ball_segments": lambda b: api_ball_segments(b)}


def api_model(b):
    from ..core.config import MODEL_FILES
    if b.get("name") not in MODEL_FILES:
        raise ApiError("unknown network")
    if b.get("path"):
        if not Path(b["path"]).is_file():
            raise ApiError("no such file")
        CFG.set_model(b["name"], b["path"])
    else:
        CFG.data.setdefault("models", {}).pop(b["name"], None)
        CFG.save()
    return {"ok": True}


def _machine_job(title, args):
    if jobs.running(""):
        raise ApiError("something is already running on this computer's page")
    return {"job": jobs.start(title, "", args).id}


def api_train_ids(b):
    gs = [find(x) for x in b.get("games") or []]
    if not gs:
        raise ApiError("choose the games to learn from")
    return _machine_job("Train the identification network",
                        ["train-ids"] + [cli_game(g) for g in gs] + (["--fresh"] if b.get("fresh") else []))


def api_train_ball(b):
    gs = [find(x) for x in b.get("games") or []]
    if not gs:
        raise ApiError("choose the games with ball labels to learn from")
    args = ["train-ball"] + [cli_game(g) for g in gs]
    if b.get("minutes"):
        args += ["--minutes", str(float(b["minutes"]))]
    return _machine_job("Train the ball detector", args + (["--fresh"] if b.get("fresh") else []))


def api_ball_use(b):
    """use a trained ball detector (or the default one again)"""
    if b.get("path"):
        p = Path(b["path"])
        if not p.is_file() or p.parent != CFG.models_dir:
            raise ApiError("no such network")
        CFG.set_model("ball", str(p))
    else:
        CFG.data.setdefault("models", {}).pop("ball", None)
        CFG.save()
    return {"ok": True}


def api_ball_labels(b):
    from ..ball import train as BT
    return {"counts": BT.save_labels(find(b["game"]), b.get("labels") or {})}


def api_ball_segments(b):
    from ..ball import train as BT
    g = find(b["game"])
    new = BT.add_segments(g, int(b.get("count") or 20), b.get("mode") or "spread")
    return {"added": len(new), **BT.page_data(g)}


def api_install_compute(b):
    return _machine_job("Install the processing module", ["install-compute"])


# ---------------------------------------------------------------- server
class Handler(BaseHTTPRequestHandler):
    server_version = "GCS"

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False, default=str).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _file(self, path, ctype=None):
        path = Path(path)
        if not path.is_file():
            return self._send(404, {"error": "not found"})
        size = path.stat().st_size
        ctype = ctype or mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        rng = self.headers.get("Range")
        a, b = 0, size - 1
        code = 200
        if rng and rng.startswith("bytes="):
            s, _, e = rng[6:].partition("-")
            a = int(s) if s else max(0, size - int(e))
            b = int(e) if s and e else size - 1
            b = min(b, size - 1)
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(b - a + 1))
        if code == 206:
            self.send_header("Content-Range", f"bytes {a}-{b}/{size}")
        self.end_headers()
        if self.command == "HEAD":
            return
        with open(path, "rb") as fh:
            fh.seek(a)
            left = b - a + 1
            try:
                while left > 0:
                    chunk = fh.read(min(1 << 20, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if u.path == "/" or u.path == "/index.html":
                return self._file(WEB / "index.html", "text/html; charset=utf-8")
            if u.path == "/api/still":        # one picture of the viewing copy (color page)
                g = find(q["game"])
                from ..core import ffmpeg as FF
                import cv2
                if (q.get("cam") or "main") != "main":        # an extra camera at that game moment
                    from ..core.layout import CamView
                    from ..render.camera import AltRig
                    cg = CamView(g, q["cam"])
                    rig = AltRig(cg)
                    _, ta = rig.piece(float(q["t"]))
                    if ta is None:
                        raise ApiError("the extra camera did not record this moment", 404)
                    img = FF.frame(cg.path("alt_video"), int(round(ta * rig.fps)))
                else:
                    src = g.path("view") if g.exists("view") else g.path("video")
                    img = FF.frame(src, int(round(float(q["t"]) * FF.fps(src))))
                h, w = img.shape[:2]
                if w > 1920:
                    img = cv2.resize(img, (1920, round(h * 1920 / w)), interpolation=cv2.INTER_AREA)
                ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 92])
                self.send_response(200)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(buf)))
                self.end_headers()
                self.wfile.write(buf.tobytes())
                return None
            if u.path == "/api/ball_data":
                from ..ball import train as BT
                return self._send(200, BT.page_data(find(q["game"])))
            if u.path == "/api/ball_frame":
                from ..ball import train as BT
                g, sid, i = find(q["game"]), int(q["s"]), int(q["i"])
                if i == 0:
                    nxt = [s_["id"] for s_ in BT.load(g)["segments"] if s_["id"] > sid][:1]
                    if nxt:
                        BT.prefetch(g, nxt[0])
                fr = BT.segment_frames(g, sid)
                if not 0 <= i < len(fr):
                    raise ApiError("not found", 404)
                return self._send(200, fr[i], "image/jpeg")
            if u.path in ("/shots.html", "/grade.html", "/clip.html", "/clock.html", "/issues.html", "/help.html", "/ball.html"):     # full-window editors
                return self._file(WEB / u.path.lstrip("/"), "text/html; charset=utf-8")
            if u.path.startswith("/assets/") or u.path.endswith((".js", ".css")):
                p = (WEB / u.path.lstrip("/")).resolve()
                if WEB not in p.parents:
                    raise ApiError("not found", 404)
                return self._file(p)
            if u.path == "/api/roster":
                return self._send(200, roster.players(CFG, q["team"]))
            if u.path == "/api/player-photo" and re.fullmatch("[a-f0-9]{32}", q.get("id", "")):
                return self._file(CFG.dir / "player-photos" / (q["id"] + ".jpg"))
            if u.path == "/api/teams":
                return self._send(200, list(teams.listing(CFG)))
            if u.path == "/api/logo" and re.fullmatch("[a-f0-9]{32}", q.get("id", "")):
                return self._file(CFG.dir / "team-logos" / (q["id"] + ".png"))
            if u.path == "/api/state" and "team" in q:
                return self._send(200, state.build(teams.workspace(CFG, q["team"])))
            if u.path == "/api/state":
                return self._send(200, state.build(CFG, light=q.get("light") == "1"))
            if u.path == "/api/job":
                return self._send(200, jobs.JOBS[int(q["id"])].info(lines=400))
            if u.path == "/api/frame":
                g = find(q["game"])
                return self._send(200, tools.frame_jpeg(g, int(q.get("f", 0)), int(q.get("w", 1280)),
                                                        q.get("src", "auto")), "image/jpeg")
            if u.path == "/api/media":
                g = find(q["game"])
                key = q.get("key", "view")
                if key == "team_sheet":
                    return self._file(g.path("team_groups").with_suffix(".jpg"))
                if key == "color_sheet":
                    return self._file(g.path("color_groups").with_suffix(".jpg"))
                bk = key.split("@", 1)[0]          # #40: alt_video@alt2 = that extra camera's file
                if bk not in FILES or (FILES[bk][0] == "data" and bk != "lowcopy") or ("@" in key and not re.fullmatch(r"alt\d*", key.split("@", 1)[1])):
                    raise ApiError("not a media file")
                p = g.path(key)
                if is_dir(key):
                    name = Path(q["name"]).name           # no paths out of the folder
                    p = p / name
                    if key == "review_clips" and not p.exists():
                        tools.review_clip(g, int(Path(name).stem))
                return self._file(p)
            if u.path.startswith("/api/tool/"):
                g = find(q["game"])
                return self._send(200, tools.get(u.path.split("/")[-1], g, q))
            raise ApiError("not found", 404)
        except (ApiError, tools.ToolError, ValueError, KeyError) as e:
            self._send(getattr(e, "code", 400), {"error": str(e)})
        except Exception as e:      # noqa: BLE001
            traceback.print_exc()
            self._send(500, {"error": f"{type(e).__name__}: {e}"})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        try:
            n = int(self.headers.get("Content-Length") or 0)
            b = json.loads(self.rfile.read(n) or b"{}")
            if u.path.startswith("/api/tool/"):
                g = find(b["game"])
                return self._send(200, tools.post(u.path.split("/")[-1], g, b) or {"ok": True})
            name = u.path.rsplit("/", 1)[-1]
            if name not in POST:
                raise ApiError("not found", 404)
            return self._send(200, POST[name](b))
        except (ApiError, tools.ToolError, ValueError, KeyError) as e:
            self._send(getattr(e, "code", 400), {"error": str(e)})
        except Exception as e:      # noqa: BLE001
            traceback.print_exc()
            self._send(500, {"error": f"{type(e).__name__}: {e}"})


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        import sys
        if isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            return      # the browser stopped a video download (seeking): normal
        super().handle_error(request, client_address)


def create(port=8765):
    """the server on 127.0.0.1 (port taken: any free one) -> (server, url); serve_forever() runs it"""
    global CFG
    CFG = Config()
    try:
        srv = Server(("127.0.0.1", port), Handler)
    except OSError:
        srv = Server(("127.0.0.1", 0), Handler)
    SERVER[:] = [srv]

    def warm():           # imports, hardware and lens list once, so the first page does not wait ~4 s
        try:
            state.build(CFG)
        except Exception:      # noqa: BLE001
            pass
    threading.Thread(target=warm, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}/"


ON_QUIT = []         # called after a quit (the app window closes itself)


def shutdown(srv):
    """stop every running job, then the server"""
    for j in jobs.running():
        j.stop()
    threading.Thread(target=srv.shutdown, daemon=True).start()
    for f in list(ON_QUIT):
        try:
            f()
        except Exception:       # noqa: BLE001
            pass


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m gcs.ui")
    ap.add_argument("--port", type=int, default=int(os.environ.get("GCS_PORT", 8765)))
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args(argv)
    srv, url = create(a.port)
    print(f"IBKW Game Center Studio: {url}  (Ctrl+C to quit)", flush=True)
    if not a.no_browser:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    for j in jobs.running():
        j.stop()


if __name__ == "__main__":
    main()
