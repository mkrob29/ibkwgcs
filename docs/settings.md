# Game settings

**GUI:** **Game settings** in the top bar; sections on the left. Changes are saved at once.
**CLI:** `gcs set <game>` shows all settings, `gcs set <game> key=value` changes one (dotted keys
for nested settings, JSON values). The keys are given below.

A change that affects results makes the steps that use it *out of date* (e.g. a new opponent
color → the graphics; other minutes per period → the shifts).

## Game

| Field | Key | |
|---|---|---|
| Title | `title` | Shown on graphics and in the Game Center; empty = "<home team> – <away team>" from Floorballflash |
| Date | `date` | `2026-12-19` |
| Floorballflash id | `flash_game_id` | The number in the game's floorballflash address |
| Our side on Floorballflash | `flash_us` | `home` / `away`; asked by the [match record](tools/match-record.md) fetch when neither team has your team's name, then saved here |
| Score (ours:theirs) | `score` | `5:3`; filled from Floorballflash or the match record entered by hand |
| YouTube link | `youtube` | The full-game video on YouTube; goes into the Game Center file |
| Game Center id | `gamecenter_id` | The game's id in the Game Center (a-z, 0-9, `_`, `-`); empty = `<our short>_<their short>_<date>`, e.g. `ibkw_drl_20261219`. Uploading a file with an id that is already there replaces that game |
| Ball data (switch) | `ball` | Off: the ball steps are skipped (no ball detector, or a game where it does not work) |
| Ball camera | `ball_camera` | `main` (default) or `alt`: the ball data was made on the second camera with the old pipeline (October 2026 games; set by the legacy import). The ball steps are then off, because they work on the main camera and would replace it; the data itself is used as it is |

## Teams

| Field | Key | |
|---|---|---|
| Us: name, abbreviation | `us.name`, `us.short` | Only for this game; empty = the team set in [This computer](this-computer.md) |
| Us: color | `us.color` | Your team color, `#4a1d71`; empty = the built-in IBKW purple. Used by the *team colors* export look; on light colors the text turns dark by itself |
| Opponent: name | `opponent.name` | |
| Opponent: abbreviation | `opponent.short` | 2–4 letters, on the scoreboard |
| Opponent: color | `opponent.color` | Their jersey color, `#c8102e`. Used on the scoreboard, graphics, tactics board. On light colors the text turns dark by itself |

## Rink and play

Set these before marking the [rink corners](tools/rink-corners.md): the corners, the precise rink
and everything after them use them.

| Field | Key | |
|---|---|---|
| Rink | `rink.preset` | `large` (40 × 20 m), `small` (24 × 14 m) or `custom` |
| Own size | `rink.length`, `rink.width`, `rink.goal_line`, `rink.area_depth`, `rink.area_width` | Meters; empty = the preset's value. Goal line = its distance from the end boards; goal area depth (along the rink) and width |
| Mode of play | `mode` | `5+1` (5 field players + goalie), `4v4` (4 on 4 without goalies, small goals), `3+1` (3 field players + goalie, large goals) |
| Main camera | `main_camera.place` | `side` (beside the rink, at the boards with the benches) or `behind` (behind a goal) |
| Benches on the camera's | `main_camera.bench` | `left` / `right`; only for a camera behind a goal |

The mode of play sets how many players each team has on the floor: the rink count, the limits
of the identification, the lineup slots, shifts and the power play strengths (`4v3`, `3v2` …)
follow it. Without goalies there are no saves, no save % and no expected goals or momentum (those
steps show as *off*).

Positions, distances and speeds are in true meters on any rink. Graphics (cards, heatmaps, shot
and pass maps) draw every rink size into the same rink layout, scaled.

## Periods

| Field | Key | |
|---|---|---|
| Periods | `periods.count` | 1, 2 or 3 |
| Minutes per period | `periods.minutes` | Playing time on the clock |
| We defend | `periods.we_defend` | Per period, `left` or `right` goal as seen from the camera, e.g. `periods.we_defend='["right","left","right"]'`. Used for attack direction, shots, heatmaps. With the camera behind a goal the page shows *near goal* / *far goal*; the near goal is `left` when the benches are on the camera's right, `right` when they are on its left |

## Camera

The lens profile of the main camera. Search by brand, model, resolution, frame rate; *verified*
profiles were checked on our own recordings. Profiles come from the Gyroflow lens database;
a profile of your own: `gcs lens-import <file>`.

| Key | |
|---|---|
| `camera` | Profile id (`gcs lenses <text>` shows ids) |

Changing the camera makes *Straighten and crop* out of date (and everything after it).

Also on the [Prepare video](tools/prepare-video.md) page: `fps` (frame rate of the game video:
empty = as the camera, or 25 / 30 / 50), `undistort.zoom` (1 = the whole straightened view,
more = cut the black corners away), `undistort.rotate_deg` (straighten a tilted camera).

## Videos on this computer

Where this computer keeps the big files of the game: **Camera original** (merged camera files),
**Game video** (straightened), **Viewing copy** (1080p for the editors). **Change…** points the
Studio at a file elsewhere (external disk, an older copy) without copying it.
**CLI:** `gcs link <game> original|video|view <path>`.

These links are per computer and are not part of the game folder.

## Second camera

See [Second camera](tools/second-camera.md). Keys: `alt.sources` (its clips), `alt.grade`
(color grade `[0.10, 1.15, 1.2]`: black point, gamma, saturation), `alt.use` (full-game video
from it by default), `alt.use_for_shots` (tag shots on its straightened view).

## Export look

| | Key | |
|---|---|---|
| Team colors / Neutral gray | `output.palette` (`team` / `neutral`) | Color scheme of the graphics |
| Logo | `output.logo` | Show the team logo on graphics and videos. Upload your logo in Team settings before creating the game. Publishing videos or images with the IBKW logo needs the club's permission (see [NOTICE](../NOTICE.md)) |

## Game folder

Where the game folder is, its size and its id. **Remove from list** takes the game out of this
computer's list; the folder and its videos stay (add it again with **Open game folder…** or
`gcs add <folder>`).
