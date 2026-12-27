"""Our lineup for a game (setup/lineup.json), same format as before:

    {"lines": [
      {"G": "11", "LW": "15", "C": "91", "RW": ["22", "7"], "LD": "55", "RD": "24"},
      {"G": null, "LW": "98", "C": "9",  "RW": "99", "LD": "19", "RD": "94"},
      {"name": "Rotation", "extra": true, "LW": "8", "LD": "44"}
    ]}

One entry per line; slots G LW C RW LD RD hold a number or a list (any slot may stay empty:
4 on 4 uses LW RW LD RD, 3 + goalie G C LD RD by default) (players rotating in that
slot); "extra": true = players who rotate between lines ("Rotation", nobody's line mates).
"""
import json

SLOTS = ["G", "LW", "C", "RW", "LD", "RD"]
MODE_SLOTS = {"5+1": SLOTS, "4v4": ["LW", "RW", "LD", "RD"], "3+1": ["G", "C", "LD", "RD"]}


def mode_slots(mode, lines=None):
    """the slots the lineup editor shows for a mode of play (plus any slot a saved lineup uses)"""
    base = MODE_SLOTS.get(mode, SLOTS)
    used = {s for ln in (lines or []) for s in SLOTS if ln.get(s)}
    return [s for s in SLOTS if s in base or s in used]


class LineupError(ValueError):
    pass


class Line(dict):
    def __init__(self, slots, name, extra):
        super().__init__(slots)
        self.name, self.extra = name, extra

    def rows(self):
        depth = max((len(v) for v in self.values()), default=0)
        return [{s: v[i] for s, v in self.items() if len(v) > i} for i in range(depth)]


def parse(d, where="lineup"):
    lines, k = [], 0
    for ln in d["lines"]:
        extra = bool(ln.get("extra"))
        name = ln.get("name")
        ln = {s: v for s, v in ln.items() if s not in ("name", "extra")}
        bad = set(ln) - set(SLOTS)
        if bad:
            raise LineupError(f"{where}: unknown slot(s) {sorted(bad)}; use {SLOTS}")
        slots = {}
        for s in SLOTS:
            v = ln.get(s)
            v = v if isinstance(v, list) else [v]
            v = [str(x) for x in v if x not in (None, "")]
            if v:
                slots[s] = v
        if not extra:
            k += 1
        lines.append(Line(slots, name or ("Rotation" if extra else f"Line {k}"), extra))
    nums = numbers(lines)
    dup = sorted({n for n in nums if nums.count(n) > 1})
    if dup:
        raise LineupError(f"{where}: number(s) {dup} in more than one slot")
    return lines


def load(path):
    if not path:
        return None
    with open(path, encoding="utf-8") as fh:
        return parse(json.load(fh), str(path))


def numbers(lines):
    return [n for ln in lines for s in SLOTS for n in ln.get(s, [])]


def goalies(lines):
    return [n for ln in lines for n in ln.get("G", [])]


def line_of(lines):
    """{number: line index (0 = first)}; rotation players left out"""
    real = [ln for ln in lines if not ln.extra]
    return {n: k for k, ln in enumerate(real) for v in ln.values() for n in v}


def line_name(lines):
    return {n: ln.name for ln in lines for v in ln.values() for n in v}


def slot_of(lines):
    return {n: s for ln in lines for s, v in ln.items() for n in v}


def num_key(p):
    return (0, int(p)) if str(p).isdigit() else (1, str(p))


def grid(players, lines, cols=6):
    """panel layout [(header, [player or None, ...]), ...]: per line in slot order, further rows
    for rotating players, then players not in the lineup"""
    if not lines:
        ps = sorted(players, key=num_key)
        return [(None, ps[i:i + cols] + [None] * (cols - len(ps[i:i + cols]))) for i in range(0, len(ps), cols)]
    rows = []
    for ln in lines:
        head = ln.name
        for r in ln.rows():
            row = [r.get(s) if r.get(s) in players else None for s in SLOTS]
            if any(row):
                rows.append((head, row))
                head = None
    rest = sorted(set(players) - set(numbers(lines)), key=num_key)
    for i in range(0, len(rest), len(SLOTS)):
        part = rest[i:i + len(SLOTS)]
        rows.append(("not in lineup", part + [None] * (len(SLOTS) - len(part))))
    return rows


def order(players, lines):
    """players in lineup order (lines, slots), the rest by number"""
    return [p for _, row in grid(list(players), lines) for p in row if p]


def player_names(game, record):
    """Match-specific numbers take precedence over the optional match record."""
    names = {str(r["num"]): r.get("name") for r in record.get("roster", []) if r.get("num") is not None}
    if game.exists("lineup"):
        names.update({p["num"]: p["name"] for p in game.read_json("lineup").get("players", [])})
    return names
