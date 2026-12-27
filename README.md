# IBKW Game Center Studio

Player tracking and game statistics for floorball from one fixed action camera: time played,
shifts, distance and speed per player, shots with expected goals, ball possession and passes,
a full-game video with a virtual camera, highlight reels, share graphics, and the upload file
for the IBKW Game Center.

Mac, Windows and Linux. Its own app window; everything also works from the command line.

## For other clubs

The Studio is built by and for IBK Währing (Vienna), and every club may use it as it is:

- Open **My teams → Create team** to choose a sport, name, abbreviation, playing format,
  field dimensions, logo and colors. Use **Settings** on a team card to edit its defaults.
  **Open team** takes you to its games. Select **Teams** to switch.
- large field (40 × 20 m), small field (24 × 14 m) or your own rink size;
- 5 field players + goalie, 4 on 4 without goalies, 3 + goalie;
- the main camera beside the rink or behind a goal;
- the match record from [Floorballflash](https://floorballflash.at) or entered by hand.

Existing games stay in the original workspace. New floorball games copy the team defaults.
You can override the format in Game settings. Soccer profiles support 5+1 or 6+1 on a half field, each with one goalkeeper. Soccer processing is not yet available.
Uploaded logos are stored locally on this computer. The font selector changes the team card.

## Install

Download the installer for your system from the
[releases page](https://github.com/maxmheinze/ibkwgcs/releases) (newest version at the top,
the files under *Assets*) and follow [docs/install.md](docs/install.md). Short version:

- **Mac**: open the `.dmg`, drag the app to Applications. First start: *System Settings →
  Privacy & Security → Open Anyway* (the app is not notarized; only for a downloaded `.dmg`).
- **Windows**: run the `.exe` (no administrator rights needed).
- **Linux**: `chmod +x` the `.AppImage` and run it.

The first start sets up the Python packages (about 400 MB, a few minutes, internet needed).
Detection and identification need the processing module: *Tools → This computer → Install*.
What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Documentation

[docs/](docs/README.md): installation, a new game step by step, every tool and every export, each
for the app window and the command line.

## Development

On Linux or macOS, run `./launch.sh` from your checkout to open Studio. The first run
creates `.venv` if needed and installs core dependencies. Use Python 3.11 or 3.12.

- `./launch.sh browser` opens the web UI. Add `--no-browser` for server only.
- `./launch.sh compute` installs the optional processing packages including EasyOCR.
- `./launch.sh test` runs the unit tests.
- `./launch.sh cli games` lists games. Use `./launch.sh help` for all modes.

Manual setup from scratch follows.

```bash
git clone https://github.com/maxmheinze/ibkwgcs.git && cd ibkwgcs
python3.11 -m venv .venv && .venv/bin/pip install -r requirements-core.txt -r requirements-compute.txt
.venv/bin/python -m gcs.app                      # the app window
.venv/bin/python -m gcs.ui                       # only the server, opens http://127.0.0.1:8765/ in the browser
```

`GCS_CONFIG_DIR=<folder>` uses another settings folder (game list, networks), e.g. a test
workspace: `export GCS_CONFIG_DIR=$PWD/workspace/config`. `gcs.ui` takes `--port N` and
`--no-browser`; Ctrl+C stops the server (and any running job).

The command line from the source code:

```bash
.venv/bin/python -m gcs.cli games                          # games and their folders
.venv/bin/python -m gcs.cli status mygame                  # every step: done / out of date / ready / waiting
.venv/bin/python -m gcs.cli run mygame players shifts      # run steps
.venv/bin/python -m gcs.cli export-media --list            # exports
.venv/bin/python -m gcs.cli export-media mygame tables ~/Desktop/mygame_tables
.venv/bin/python -m gcs.cli report mygame                  # where to look first
.venv/bin/python -m gcs.cli second-camera mygame --use yes    # full-game video from the second camera
.venv/bin/python -m gcs.cli second-camera mygame --files a.MP4 b.MP4   # its clips; then:
.venv/bin/python -m gcs.cli run mygame alt_merge alt_sync alt_detect alt_fit altview
```

All commands: [docs/command-line.md](docs/command-line.md).

Tests:

```bash
.venv/bin/python -m unittest discover -s tests
```

## Building the installers

```bash
.venv/bin/python packaging/build.py mac              # dist/IBKW-Game-Center-Studio-<v>-mac-arm64.dmg
.venv/bin/python packaging/build.py mac --arch x86_64
.venv/bin/python packaging/build.py windows          # on Windows, needs Inno Setup 6 (iscc)
.venv/bin/python packaging/build.py linux            # on Linux
```

The build downloads a standalone Python (python-build-standalone), `uv` and a static ffmpeg into
`packaging/build/cache/` and puts the app next to them. On a Mac whose repo sits on a drive that
can't hold an app bundle (exFAT) it builds in `~/Library/Caches/IBKW-Game-Center-Studio/build/`
instead (or wherever `GCS_BUILD_DIR` points); the installers always land in `dist/`. The GitHub workflow
`.github/workflows/build.yml` builds all of them on GitHub's machines.

The installers are too large for the repository itself (GitHub allows 100 MB per file); they go
to the [releases](https://github.com/maxmheinze/ibkwgcs/releases), one release per version:

- **Automatically (all systems):** set `__version__` in `gcs/__init__.py`, add the version to
  `CHANGELOG.md`, commit, then `git tag v0.6.1 && git push origin v0.6.1`. The workflow builds
  Mac (arm64 and Intel), Windows and Linux (x86_64 and arm64), starts each once as a test, and
  attaches them to a **draft** release. Paste the CHANGELOG section into it and *Publish*. It can
  also be started by hand (*Actions → build → Run workflow*); the files are then under the run's
  artifacts.
- **By hand:** *Releases → Draft a new release*, tag `v<version>`, the CHANGELOG section as the
  text, drag in the installer from `dist/`, *Publish*.

## License

GNU Affero General Public License, version 3: [LICENSE](LICENSE). Third-party parts and their
licenses: [NOTICE.md](NOTICE.md). The IBKW name and logo are not covered by the AGPL: they may
stay in the app, but publishing videos or images that show the IBKW logo needs the club's
permission.
