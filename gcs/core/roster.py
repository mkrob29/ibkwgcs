"""Team players live on this computer. Games carry a snapshot without photos."""
import base64
import io
import re
import uuid

from . import teams


def number(value):
    text = str(value).strip()
    if not re.fullmatch(r"[0-9]{1,3}", text):
        raise ValueError("Enter a jersey number from 0 to 999")
    return str(int(text))


def players(cfg, team):
    if team not in teams.profiles(cfg):
        raise ValueError("Unknown team")
    return cfg.data.get("rosters", {}).get(team, [])


def _photo(cfg, data):
    from PIL import Image, ImageOps
    if not data.startswith("data:image/jpeg;base64,") or len(data) > 2000000:
        raise ValueError("Choose a smaller player photo")
    try:
        with Image.open(io.BytesIO(base64.b64decode(data.split(",")[1], validate=True))) as im:
            if im.width * im.height > 4000000:
                raise ValueError("Photo too large")
            thumb = ImageOps.fit(im.convert("RGB"), (256, 256), method=Image.Resampling.LANCZOS)
            token = uuid.uuid4().hex
            folder = cfg.dir / "player-photos"
            folder.mkdir(parents=True, exist_ok=True)
            thumb.save(folder / (token + ".jpg"), quality=90)
            return token
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Cannot read player photo") from exc


def update(cfg, data):
    team = data["team"]
    rows = list(players(cfg, team))
    key = data.get("id")
    old = next((p for p in rows if p["id"] == key), None)
    if key and not old:
        raise ValueError("Player not found in this team")
    if old:
        rows.remove(old)
    photo = ""
    if not data.get("remove"):
        name = data["name"].strip()
        if not name or len(name) > 100:
            raise ValueError("Enter a player name up to 100 characters")
        num = number(data["num"]) if data.get("num") not in (None, "") else ""
        photo = (old or {}).get("photo", "")
        if "photo" in data:
            photo = _photo(cfg, data["photo"]) if data["photo"] else ""
        rows.append(dict(id=key or uuid.uuid4().hex, name=name, num=num,
                         goalie=bool(data.get("goalie")), photo=photo))
    rows.sort(key=lambda p: (int(p["num"] or 1000), p["name"].casefold()))
    cfg.data.setdefault("rosters", {})[team] = rows
    cfg.save()
    old_photo = (old or {}).get("photo", "")
    if old_photo != photo and re.fullmatch("[a-f0-9]{32}", old_photo):
        (cfg.dir / "player-photos" / (old_photo + ".jpg")).unlink(missing_ok=True)
    return rows


def for_game(game):
    return players(game.config, teams.owner(game.config, game.dir))


def selection(game, selected, numbers):
    available = {p["id"]: p for p in for_game(game)}
    previous = game.read_json("lineup").get("players", []) if game.exists("lineup") else []
    available.update({p["id"]: p for p in previous})
    result, seen, used = [], set(), set()
    for entry in selected:
        key, num = entry["id"], number(entry["num"])
        if key not in available or key in seen:
            raise ValueError("Select each player once from this team")
        if num in used:
            raise ValueError(f"Two players have jersey #{num}")
        if num not in numbers:
            raise ValueError(f"Place #{num} in a line or deselect the player")
        result.append(dict(id=key, num=num, name=available[key]["name"]))
        seen.add(key)
        used.add(num)
    return result
