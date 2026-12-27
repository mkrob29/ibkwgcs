"""Local team profiles. Unassigned games stay in the original workspace."""
import base64
import copy
import io
import uuid
from pathlib import Path

from . import settings

DEFAULT = "ibkw"


def profiles(cfg):
    us = cfg.data.get("us") or {}
    team = {k: us.get(k) or settings.TEAM[k] for k in ("name", "short", "color", "text_color", "light")}
    logo = "builtin" if team["short"] == "IBKW" and team["name"] == "IBK Währing" else ""
    first = dict(team, id=DEFAULT, sport="floorball", mode="5+1", rink={"preset": "large"},
                 logo=logo, font="League Spartan")
    teams = {DEFAULT: first, **cfg.data.get("teams", {})}
    # The original six-a-side preset counted the goalkeeper.
    for key, profile in teams.items():
        if profile["sport"] == "soccer" and profile["mode"] == "6v6":
            teams[key] = dict(profile, mode="5+1")
    return teams


def owner(cfg, folder):
    return cfg.data.get("game_teams", {}).get(str(Path(folder).expanduser().resolve()), DEFAULT)


def workspace(cfg, key):
    profile = profiles(cfg)[key]
    if profile["sport"] != "floorball":
        raise ValueError("Soccer is currently available for team setup only")
    view = copy.copy(cfg)
    view.data = dict(cfg.data, games=[f for f in cfg.data["games"] if owner(cfg, f) == key])
    return view


def listing(cfg):
    teams = profiles(cfg)
    games = cfg.games()
    for t in teams.values():
        t = t.copy()
        t["count"] = sum(owner(cfg, g.dir) == t["id"] for g in games)
        yield t


def save(cfg, data):
    key = data.get("id")
    old = profiles(cfg)[key] if key else {}
    key = key or uuid.uuid4().hex
    name, short = data["name"].strip(), data["short"].strip().upper()
    if not name or not settings.SHORT.fullmatch(short):
        raise ValueError("Enter a name and a 2–5 character abbreviation using letters or digits")
    sport = data["sport"]
    if sport not in ("floorball", "soccer"):
        raise ValueError("Unknown sport")
    if sport == "soccer" and (key == DEFAULT or any(owner(cfg, f) == key for f in cfg.data["games"])):
        raise ValueError("Keep the original workspace and teams with floorball games in floorball")
    mode, rink = data["mode"], data["rink"]
    if sport == "floorball":
        if mode not in settings.MODES or rink["preset"] not in ("large", "small", "custom"):
            raise ValueError("Invalid floorball format")
        limits = (50, 30)
    else:
        if mode not in ("5+1", "6+1") or rink["preset"] != "custom":
            raise ValueError("Choose 5+1 or 6+1 soccer on a custom half field")
        limits = (120, 90)
    field = {"preset": rink["preset"]}
    if field["preset"] == "custom":
        for k, low, high in zip(("length", "width"), (10, 6), limits):
            value = rink.get(k)
            if not isinstance(value, (float, int)) or not low <= value <= high:
                raise ValueError(f"Field {k} must be {low}–{high} m")
            field[k] = value
    p = dict(id=key, name=name, short=short, sport=sport, mode=mode, rink=field)
    for k in ("color", "text_color", "light"):
        if not settings.HEX.fullmatch(data[k]):
            raise ValueError("Invalid color")
        p[k] = data[k]
    if data["font"] not in ("League Spartan", "sans-serif", "serif", "monospace"):
        raise ValueError("Unknown font")
    p["font"] = data["font"]
    logo = data.get("logo", "")
    if logo and logo != old.get("logo"):
        from PIL import Image
        if not logo.startswith("data:image/png;base64,") or len(logo) > 4000000:
            raise ValueError("Choose a smaller PNG logo")
        try:
            with Image.open(io.BytesIO(base64.b64decode(logo.split(",")[1], validate=True))) as im:
                if im.width * im.height > 4000000:
                    raise ValueError("Logo too large")
                im.thumbnail((512, 512))
                logo = uuid.uuid4().hex
                folder = cfg.dir / "team-logos"
                folder.mkdir(parents=True, exist_ok=True)
                im.convert("RGBA").save(folder / (logo + ".png"))
        except (OSError, Image.DecompressionBombError) as exc:
            raise ValueError("Cannot read logo") from exc
    if logo == "builtin" and (name, short) != ("IBK Währing", "IBKW"):
        logo = ""
    p["logo"] = logo
    cfg.data.setdefault("teams", {})[key] = p
    cfg.save()
    return p


def check_folder(cfg, folder, key):
    workspace(cfg, key)
    path = Path(folder).expanduser().resolve()
    for f in cfg.data["games"]:
        if Path(f) == path and owner(cfg, f) != key:
            raise ValueError("This game is already open for another team")
        if Path(f).name == path.name and Path(f) != path:
            raise ValueError("Choose a unique game folder name so Studio can distinguish the games")


def assign(cfg, folder, key):
    cfg.data.setdefault("game_teams", {})[str(Path(folder).expanduser().resolve())] = key
    cfg.save()


def defaults(cfg, key):
    p = profiles(cfg)[key]
    return dict(mode=p["mode"], rink=p["rink"], us={k: p[k] for k in ("name", "short", "color")},
                branding={k: p[k] for k in ("text_color", "light", "logo", "font")})
