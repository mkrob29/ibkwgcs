# This computer

**GUI:** **Tools → This computer** (also reachable from the start page before there is any game).
**CLI:** `gcs doctor`, `gcs install-compute`, `gcs model`, `gcs train-ids`, `gcs train-ball`.

All network training happens here, not on a game's pages.

Settings here belong to the computer, not to a game.

## System

What the Studio found: operating system, Python, whether the processing module is installed,
the ffmpeg it uses, the hardware video encoders (`hevc_videotoolbox` on a Mac, `hevc_nvenc` with
an NVIDIA card, …; without one, videos are encoded on the processor, slower), and with the
processing module the compute device (`mps` = Apple GPU, `cuda` = NVIDIA, `cpu`) and an estimate
of the detection time for a one-hour 4K game.

```bash
gcs doctor
```

## Team settings

Select **Teams** in the top bar and **Settings** on a team card. Name, abbreviation,
colors, logo and playing format apply to new games. Edit individual matches in
[Game settings](settings.md). Processing networks are still shared on this computer.

## Processing module

PyTorch, Ultralytics (player detector) and EasyOCR (number reading), 1–3 GB. Needed for the
steps marked *compute*: detection, jersey colors, scoreboard reading, crops and numbers,
identification, ball detection, second-camera detection, and training. Not needed for the
editors, game data and exports.

**GUI:** **Install** (later **Update**). The log shows in the job pane below.
**CLI:** `gcs install-compute`

On Windows and Linux the right PyTorch build for the graphics card is chosen automatically
(CUDA for NVIDIA, else CPU).

## Networks

| Network | Default file | Where it comes from |
|---|---|---|
| Player detector (YOLO) | `yolo11l.pt` | Downloaded automatically the first time detection runs |
| Identification network (our team) | `ids.pt` | Trained on our own games (below); a teammate can also send you the file |
| Ball detector | `ball.pt` | The default one is downloaded automatically the first time ball detection runs; [improve it for your hall](#improve-the-ball-detector-for-your-hall) |

The default files live in the `models` folder next to the app settings (see
[Installation](install.md#the-first-start)). **Choose…** uses a file elsewhere instead;
**Default** goes back to the file in the models folder.

```bash
gcs model                                   # what is used, and whether it is there
gcs model ids ~/Downloads/net_F.pt          # use this file
gcs model ball ~/Downloads/ball_net.pt
gcs model ids --default                     # back to models/ids.pt
```

Without the identification network the overnight run continues with proposals from the
jersey-number readings only (see below). If the ball detector can't be downloaded (no internet),
choose a file or switch **Ball data** off in the game settings.

## Train the identification network

The identification network recognizes our players by their look and number. It has to learn
new players, and it gets better with every checked game.

**GUI:** tick the games to learn from (games whose overnight run made the crops; those whose
IDs were checked are ticked). In games not checked yet it learns from the clear jersey-number
readings. Optionally **Start from scratch (OSNet)** (automatic when there is no network yet),
**Train**. About 35
minutes on an Apple Silicon Mac, much longer without a GPU. When done, the new network is saved
as `ids_<date>.pt` in the models folder and used from then on.

**CLI:**

```bash
gcs train-ids game_a game_b 2026-12-19_wien           # from the current network
gcs train-ids game_a game_b --fresh --iters 3000       # from OSNet (downloads it once)
gcs train-ids game_a --dest ~/Desktop/ids_test.pt      # save elsewhere, keep using the old one
```

It learns every number in the lineups of the chosen games, so a new player needs to be in the
lineup of one of them. The game pages (Tools › Player identification) say when the network does
not know a lineup number, or when there is no network yet, and link here. After training, run *Identification network* and *Proposal
per track* again for games that are not checked yet (`gcs run <game> identify assign
review_clips`).

## Improve the ball detector for your hall

The default ball detector was trained in one hall. In another hall (floor color, light, ball
color, camera height) it may find the ball less often: Tools › Ball detection shows the share of
frames with a ball and points here when it is low.

1. **Label.** Next to each game (with video, rink corners and play periods) **Label** opens the
   labeling window. **Add 20 segments** picks 2-second pieces spread over the game (a quarter
   around tagged shots); **Add 20 where the detector struggles** picks pieces where the current
   detector found no ball or only a weak one (needs *Ball detection* run on that game). In each
   frame click the ball in the big zoom (it goes on to the next frame); ⌥-click = hidden but
   there, **N** = not visible, **U** = unsure (left out). Frames without a visible ball count too:
   they teach the detector what is not a ball. Labels are saved as you go, in the game folder
   (`ball/labels.json`), and travel with an exported game.
2. **Train.** Tick the games with labels and **Train**: 20 minutes from the current detector, or
   **Start from scratch** (40 minutes; recommended only with about 2,000 labeled frames from two
   or more games). Every 10th labeled piece is held out.
3. **Compare and choose.** After training, the new and the current detector are compared on the
   held-out frames (balls found, false alarms). The new one is saved as `ball_<date>.pt` and is
   only used when you press **Use this network** (highlighted when it was better). **Back to the
   default ball detector** undoes that. Then run *Ball detection* again for the games.

```bash
gcs train-ball game_a game_b                   # 20 min from the current detector
gcs train-ball game_a game_b --fresh --minutes 60
gcs model ball ~/…/models/ball_20270110_2130.pt   # use it
```

Main camera only: the second camera's ball pictures are not used for training.

## Videos and caches on this computer

The media folder: merged camera files, the straightened game video, viewing copies, crops,
thumbnails, review clips. Big (a 4K game: 30–60 GB). Point it at an external disk with
**Choose…**; games already processed keep their files where they are.

## Version and quit

The Studio's version. **Quit the Studio** is shown when the Studio runs in a browser (Linux, or
`--browser`); in the app window, close the window.
