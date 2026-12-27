# A new game, step by step

The order below is the one that waits least. Steps you do by hand are marked **(you)**; the
times are for a one-hour game in 4K on an Apple Silicon Mac.

## Before the game

- Camera: fixed, high on the side of the hall (or high behind a goal, e.g. on a small rink), the
  whole rink in the picture. Wide lens,
  stabilization **off**, 4K at 25/50/100 fps. A camera with a verified profile (DJI Osmo Action 6
  wide 3840×2160, GoPro HERO7 wide 1920×1440) needs no further calibration.
- Start recording before the warm-up ends and stop after the final whistle. The camera may split
  the recording into several files: that's fine, keep them all.
- Optional: a second camera elsewhere in the hall ([Second camera](tools/second-camera.md)).

## 1. Create the game (2 minutes)

**GUI:** game menu (top left) → **New game**. Date, Floorballflash id (the number at the end of
the game's address on floorballflash), opponent name, abbreviation (3 letters, shown on the
scoreboard), opponent color (their jersey; the scoreboard and graphics use it), camera, and
where the game folder goes. **Create**. Not a large field with 5 field players + goalie, or the
camera behind a goal: set that in **Game settings → [Rink and play](settings.md#rink-and-play)**
before step 3.

**CLI:**

```bash
gcs new ~/Floorball/2026-12-19_wien --date 2026-12-19 --opponent "Example FC" --short EFC \
    --color "#c8102e" --flash-id 17001 --camera ibkw-dji-osmo-action-6-wide-3840x2160
gcs set ~/Floorball/2026-12-19_wien rink.preset=small mode=3+1    # only if it differs
```

## 2. Prepare the video (about as long as the game)

[Prepare video](tools/prepare-video.md): choose the camera files, **Run**. Merges them,
straightens the fisheye picture, makes a 1080p viewing copy for the editors.

**CLI:** `gcs files <game> /Volumes/SD/DCIM/*.MP4` then `gcs tool <game> prepare_video`.

While video processing runs, select the players in [Lineup](tools/lineup.md).
You can also fetch a [Match record](tools/match-record.md) for goals and penalties
or enter it by hand. The lineup works without a match record.

## 3. Setup by hand (10–20 minutes, needs the straightened video)

1. [Rink corners](tools/rink-corners.md) **(you)**: four clicks.
2. [Play periods](tools/play-periods.md) **(you)**: start and end of each period in the video.
3. [Precise rink](tools/precise-rink.md) **(you)**: click 8–15 floor markings. Can also be done
   later, but positions, distances and the virtual camera are only accurate after it.

## 4. Overnight run (4–6 hours, unattended)

[Overnight run](tools/overnight.md) → **Start**. Detection, tracking, scoreboard reading, team
colors, number reading, identification, review clips and the ball, in one go. The computer is
kept awake; leave a laptop plugged in with the lid open. If it stops (power cut, restart), start
it again: it continues where it stopped.

**CLI:** `gcs tool <game> overnight`

Needs the [processing module](this-computer.md#processing-module) and the networks.

**Your club's first game.** The run stops at a few points that later games pass by themselves:

- **Color groups**: with no earlier game to compare to, the Studio can't tell which jersey color
  group is your team, the opponent and the referees. Name the groups once in
  [Color groups](tools/identification.md); from the next game on it recognizes them.
- **Identification network**: there is none yet on a new computer. The run continues anyway:
  the proposals then come only from the jersey-number readings, so [Check player IDs](tools/check-player-ids.md)
  works more like labeling by hand. After checking this game, train a first network in
  [This computer → Networks](this-computer.md#train-the-identification-network); the next games
  get proposals for every player.
- **Ball detector**: the default one was trained in one hall. If *Ball detection* finds the ball in
  less than half of the frames, [improve it for your hall](this-computer.md#improve-the-ball-detector-for-your-hall).
- **No scoreboard in the picture**: choose *No scoreboard in the picture* in
  [Scoreboard](tools/scoreboard.md) and mark the clock stops by hand ([Clock stops](tools/clock-stops.md)).

## 5. Checks (1–2 hours, by you)

In this order:

1. [Check player IDs](tools/check-player-ids.md) **(you)**, then **Apply**. The biggest part:
   confirms who is who on the tracks the computer was unsure about.
2. [Clock stops and goals](tools/clock-stops.md) **(you)**: what each stop was (goal, timeout,
   penalty, …).
3. [Label issues](tools/label-issues.md) **(you)**: impossible situations (one number in two
   places, too fast, …). Usually a few minutes.
4. [Shot tagging](tools/shot-tagging.md) **(you)**: every shot of both teams (30–60 minutes).
   Optional, but the shot numbers, expected goals and momentum need it.

## 6. Game data (10–15 minutes)

[Game data](tools/game-data.md) → **Run**: positions, shifts, ball events, shot numbers,
expected goals, momentum. **CLI:** `gcs tool <game> stats`

After any later correction (more IDs fixed, a shot added) run it again; only what changed is
redone.

## 7. Exports

[Media export](README.md#media-exports): the Game Center file first (the page shows everything
else from it), then the full-game video for YouTube (renders about as long as the game),
highlights, the vertical video and the share graphics.

Put the YouTube link of the full-game video into **Game settings → Game → YouTube link** before
exporting the Game Center file, or give it as an option of that export.

## Moving between computers

The game folder is small (no videos) and can be exported as a zip and imported on another
computer, e.g. to let a teammate tag shots ([Import and export](tools/import-export.md)). Each
computer keeps its own copy of the videos.
