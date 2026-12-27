// Help tab: step by step instructions for everything the Studio does (app.js calls helpPage()).
// Each section: [id, icon, title, html]. Keep it in sync when a tool changes.
const HELP = [
["start", "rocket-takeoff", "Getting started", `
<p>The Studio turns one camera recording of a game into shifts, distances, shots, passes, videos and the Game Center file. A game lives in a <b>game folder</b> (small data files, shareable). The videos and big caches stay on this computer, in the media folder.</p>
<ol>
<li><b>This computer</b> (Tools › Data › This computer): install the <b>processing module</b>. It is needed for detection, identification and the ball (the overnight steps).</li>
<li>Same page, <b>Networks</b>: the player detector downloads itself on first use. Choose the identification network file for our team (or train one, see <a href="#help/ids">Player IDs</a>) and the ball detector file.</li>
<li>Open <b>Teams</b> and choose <b>Settings</b> to edit team defaults for new games.</li>
<li>This computer, <b>Videos and caches</b>: where the merged videos and caches go (an external drive is fine).</li>
</ol>`],
["requirements", "pc-display", "System requirements", `
<p><b>No Python or other installs needed.</b> The Studio brings its own Python, ffmpeg and everything else it uses.</p>
<ul>
<li><b>Computer</b>: a Mac with Apple Silicon (M1 or newer) and macOS 12 or newer. The Studio was developed and tested on an M1 Pro with 16 GB of memory.</li>
<li><b>Internet</b>: on the first start (the Studio installs its parts into its own data folder, about 2 minutes), for the Floorballflash data, and once for the processing module (1–3 GB download).</li>
<li><b>Disk space per game</b>, if you process the game yourself: the camera files (about 35–40 GB for a 4K game), the game video (about 15 GB), the viewing copy (about 2 GB) and caches. An external SSD works well; it must be plugged in while you work on the game. The game folder itself (data, no videos) is a few hundred MB.</li>
<li><b>Only making videos and graphics</b> from a shared game: the game video (about 15 GB) and the shared zip. No processing module. See <a href="#help/receive">Getting a shared game ready</a>.</li>
<li><b>Only setting up clips</b> (no videos at all): the shared zip and an internet connection. See <a href="#help/low">Low data mode</a>.</li>
<li><b>The overnight run</b> (detection, identification, ball) needs the processing module (Tools › Data › This computer). On an M1 Pro, detection takes about 2.5 hours for a 4K game. Keep the Mac plugged in and the lid open.</li>
<li><b>First start</b>: macOS may say the app is from an unidentified developer. Right-click the app › <b>Open</b> once; after that it opens normally.</li>
</ul>`],
["newgame", "plus-lg", "A new game", `
<ol>
<li>Click the game menu (top left) › <b>New game</b>, choose an empty folder, enter date, opponent and score.</li>
<li><b>Game settings › Game</b>: title, date, competition, Floorballflash game id (the number in the game's Floorballflash link), YouTube link of the full-game video (when there is one).</li>
<li><b>Game settings › Rink and play</b>: rink size (large field 40 × 20 m, small field 24 × 14 m or your own numbers), mode of play (5 field players + goalie, 4 on 4 without goalies on small goals, 3 + goalie) and where the main camera stands (beside the rink, or behind a goal with the benches on its left or right). Set these before marking the rink corners.</li>
<li><b>Game settings › Teams</b>: the opponent's name, abbreviation and color (scoreboard and graphics).</li>
<li><b>Game settings › Periods</b>: number of periods, minutes, and which goal we defend in each period.</li>
<li><b>Game settings › Camera</b>: the camera model and lens mode (straightening and the virtual camera depend on it).</li>
<li><b>Game settings › Videos on this computer</b>: choose the camera files (in recording order).</li>
</ol>
<p>Each tool in <b>Tools</b> shows what it needs. A gray circle means waiting for an earlier step, a colored one means ready to run, a tick means done, and orange means out of date (an input changed since).</p>`],
["video", "film", "Prepare the video", `
<ol>
<li>Tools › Video › <b>Prepare video</b> › Run. This merges the camera files, straightens and crops the picture (game video), makes a 1080p viewing copy for the checking tools and checks the sync between the original and the game video.</li>
<li>Takes about as long as the game. Keep the Mac awake (the Studio does this while a job runs). The lid must stay open.</li>
<li>Jobs run in the background: the bar at the top right shows progress; click it for the log.</li>
</ol>`],
["setup", "gear", "Setup before the overnight run", `
<ol>
<li><b>Match record</b> › Fetch: fetches roster, goals with scorers and assists, and penalties from Floorballflash. If neither team has your team's name, the Studio asks which side is yours (saved for the game and as your team name). Wrong or missing entries: <b>Edit goals and penalties</b>; your corrections are kept when the data is fetched again. A game that is not on Floorballflash: <b>Enter the match record by hand</b> (teams, date, venue, periods, final score, goals, penalties, both rosters); everything works the same with it.</li>
<li><b>Lineup</b> works without a match record. Add players with photos under <b>Teams → Roster</b>. Select who played, check their lines and positions and change jersey numbers for this game only. Enter guests by number in the line grid.</li>
<li><b>Rink corners</b>: click the four rink corners in the order shown (camera beside the rink: back-left, front-left, front-right, back-right; camera behind a goal: near-left, far-left, far-right, near-right). Drag a corner to correct it. Set the rink size, the mode of play and where the camera stands first (Game settings › Rink and play).</li>
<li><b>Play periods</b>: mark the start and end of each period in the video (the faceoff and the final whistle).</li>
<li><b>Precise rink</b> (better distances and positions): click the floor markings listed on the right. Each point has a red ring where the fit expects it; click the real spot (use the magnifier), or Skip it if it isn't visible. About 8 well-spread points are enough. Big errors are usually a misclick: click that point again.</li>
<li><b>Color groups</b> › Run (about a minute), then <b>Name the groups</b>: which jersey color is us, them, referees. The overnight run then uses your names instead of guessing.</li>
</ol>`],
["night", "moon-stars", "The overnight run", `
<ol>
<li>Tools › Processing › <b>Overnight run</b> › Run: detection (the long part: about 2.5 hours for a 4K game), jersey colors, tracking, team per track, number reading, crops, identification, the scoreboard and the ball.</li>
<li>It can be stopped and started again: finished steps are kept.</li>
<li>The next morning, start with the checks below. The person-made files (labels, clock checks, shots) are never overwritten without asking.</li>
</ol>
<p><b>Scoreboard reading</b>: the Studio finds the hall's scoreboard by itself (yellow-green or red LED digits, or a screen). If the periods don't come out near their length, a warning appears. Then mark the board yourself: Tools › Scoreboard reading › <b>Mark</b>, and run it again.</p>`],
["ids", "person-badge", "Player IDs", `
<p>Every track (one player seen without a break) needs a number, <code>00</code> (opponent) or <code>rr</code> (referee, spectator, nobody).</p>
<ol>
<li>If the lineup has numbers the identification network doesn't know (new players, new numbers), Tools › Player identification says so. Click <b>Train from number readings</b>: the network learns them from this game's clear jersey-number readings (about 35 minutes). Then run the identification again.</li>
<li>Tools › Checks › <b>Check player IDs</b>: galleries of the proposals. The "Unsure" filter shows everything that would stay without a number, longest on-rink tracks first. Space plays the track's video with its split points. Confirm, correct (type the number) or split, then <b>Apply</b>.</li>
<li>After Apply, the <b>rink count</b> compares how many of our players carry a number on the rink with how many should be there (6, or 5 / 4 during our penalties). The stretches with too few or too many appear in Label issues.</li>
</ol>`],
["issues", "list-check", "Label issues", `
<p>Tools › Checks › <b>Label issues</b> opens a full window: the video on the left, the issue list on the right. It lists the inconsistencies, biggest first: a number on two players at once, impossible speed, the network seeing someone else, a box in the other team's color, a track passing the bench, and the rink-count gaps.</p>
<ol>
<li>The players involved are orange, the selected one yellow. <kbd>Tab</kbd> selects the next track of the issue, or click a player.</li>
<li>Type the number (<kbd>0</kbd> = opponent, <kbd>R</kbd> = referee / not a player), then <kbd>Enter</kbd>. If that number is already on another player at the same time, it is marked in magenta: fix the other one too.</li>
<li><kbd>S</kbd> splits the selected track at the current frame (a track that switches from one player to another). <kbd>D</kbd> removes its label.</li>
<li>A track is often longer than the issue. If you change its number but it was someone else before the issue, the window asks: go to where the other player takes over and press <kbd>F</kbd> (or "split at the issue start"). The old number stays before that moment, the new one applies from there. "Show where the track starts" jumps to its beginning to check.</li>
<li><kbd>Enter</kbd> with nothing typed marks the issue done and goes to the next. <kbd>N</kbd> / <kbd>P</kbd> next / previous issue.</li>
<li>Video: <kbd>Space</kbd> play, <kbd>+</kbd> <kbd>-</kbd> speed, <kbd>,</kbd> <kbd>.</kbd> one frame, <kbd>J</kbd> <kbd>L</kbd> 1 s (<kbd>⇧</kbd> 10 s), <kbd>I</kbd> back to the issue.</li>
<li><b>Finish and mark done</b>: checks once more for numbers that are now on two players at once and lists them first if there are any.</li>
</ol>
<p>Close the window (red circle), press <kbd>Esc</kbd> or use <b>Back to the Studio</b>. Everything is saved as you go.</p>`],
["clock", "stopwatch", "Clock stops and goals", `
<p>Tools › Checks › <b>Clock stops and goals</b>: the game clock as read from the scoreboard. Each period is a list of moments where the clock stops (■) and runs again (▶).</p>
<ol>
<li>Play through the stops (<kbd>N</kbd> / <kbd>P</kbd> next / previous mark). <kbd>S</kbd> adds a stop at the current frame, <kbd>R</kbd> a restart, <kbd>Del</kbd> removes the selected mark, <kbd>[</kbd> <kbd>]</kbd> nudge it by a frame.</li>
<li>Give each stop its reason: <kbd>1</kbd> our goal, <kbd>2</kbd> their goal, <kbd>3</kbd> timeout, <kbd>4</kbd> penalty, <kbd>5</kbd> period end, <kbd>6</kbd> other, <kbd>0</kbd> none.</li>
<li>A period never runs longer than its length: the last stretch is cut there.</li>
<li>Save. Goals typed here drive the scoreboard in videos and the goal list of the shot tagging.</li>
</ol>`],
["shots", "bullseye", "Shot tagging", `
<p>Tools › Checks › <b>Shot tagging</b> (full window; the goals from the clock and the scorers from Floorballflash are already in the list).</p>
<ol>
<li>Play the game (<kbd>Space</kbd>, <kbd>↑</kbd> <kbd>↓</kbd> speed; stoppages are skipped, <kbd>A</kbd> toggles that). At each shot press <kbd>F</kbd>: the moment stays on the right with the likely shooters numbered.</li>
<li>Shooter: <kbd>1</kbd>–<kbd>4</kbd>, a click on the player, or <kbd>Tab</kbd> + number + <kbd>Enter</kbd>.</li>
<li>Outcome: <kbd>S</kbd> saved, <kbd>W</kbd> wide, <kbd>B</kbd> blocked, <kbd>X</kbd> post, <kbd>G</kbd> goal. <kbd>T</kbd> switches the team.</li>
<li><b>Position by hand</b>: in the shot card, click the small rink where the shot was taken when the tracked position is wrong or missing (yellow dot). "use the tracked one" undoes it.</li>
<li><kbd>J</kbd> / <kbd>K</kbd> previous / next shot, <kbd>⌫</kbd> delete, <kbd>Z</kbd> undo, <kbd>H</kbd> all keys.</li>
</ol>`],
["data", "bar-chart", "Game data and the Game Center", `
<ol>
<li>Tools › Data › <b>Game data</b> › Run: players' positions, shifts, distances, speeds, shot table, expected goals, momentum and ball statistics. Rerun it after any check.</li>
<li><b>Where to look first</b> (Tools › Overnight run): a quality report of missing labels, clock, shots without position, ...</li>
<li>Media export › <b>Game Center file</b>: one file for the IBKW Game Center. Upload it in the Game Center's edit mode.</li>
<li>Media export › <b>Tables</b>, <b>Share graphics</b>, <b>Shifts timeline</b>: for the team chat and social media.</li>
</ol>`],
["color", "palette", "Color and white balance", `
<ol>
<li>Open it from any of three places: <b>Media export</b> › any video export › "Color and white balance of the picture" › <b>Adjust…</b>; Game settings › <b>Camera</b> › Color and white balance › <b>Adjust…</b>; or Game settings › <b>Export look and color</b> › <b>Adjust…</b>.</li>
<li>One tab per camera (main camera and every extra camera). Each has its own white balance, exposure, contrast and saturation, applied in every video export.</li>
<li><b>Compare with the main camera</b> shows both side by side, so the cameras can be matched (behind-goal cameras are often much warmer or colder).</li>
<li>Click a still below to check other moments. Save keeps all changed cameras.</li>
</ol>`],
["cameras", "camera2", "Extra cameras", `
<p>Extra cameras (behind a goal, at the far side) give replays and highlight clips from other angles.</p>
<ol>
<li>Game settings › <b>Extra cameras</b> › <b>Add a camera</b>, give it a name (e.g. "Behind the goal"). Add as many as you have. The buttons at the top switch between the cameras: everything on that page, Tools › Extra cameras and the rink markings tool work on the camera chosen there.</li>
<li><b>Choose this camera's files…</b>: its clips in recording order. Choose where it stands (behind the right goal, far side, ...): the position fit starts there and the rink markings tool asks for the points that camera can see.</li>
<li>Tools › Video › <b>Extra cameras</b> › Run: merge the clips, sync them to the main camera by the sound, detect people on sample frames, fit lens, position and timing.</li>
<li><b>Rink markings</b> (Open): click the markings in the order shown. Entries named "any point" are lines (boards, center line, crease lines): click anywhere along them. "Refine the lens too" fits the lens from your clicks (6 or more well-spread points).</li>
<li>Color: give the camera its own white balance (see <a href="#help/color">Color</a>).</li>
<li>Where they are used: in the clip editor each clip's framing (per format) can be set on any camera, and its replay can come from another one (only cameras that recorded that moment are offered). The full-game video uses one camera for the whole game (option <b>Camera</b>; the default is the main camera unless an extra camera has "Use it in the full-game video" switched on).</li>
<li>Detection, tracking, positions and all the stats come from the main camera only.</li>
</ol>`],
["exports", "box-arrow-up-right", "Videos", `
<p>Media export: choose the export, set its options, choose where to save it, <b>Export</b>. Videos keep the game sound and show the scoreboard. The list has two groups: <b>Videos</b> and <b>Data and graphics</b>. The save field suggests a file name in the folder you exported to last.</p>
<ul>
<li><b>Full game video</b>: the virtual camera follows the players (or players and ball), resting view between plays. For YouTube.</li>
<li><b>Full game with replays</b>: the same, with the slow-motion replays of the highlight clips shown in front of the live game.</li>
<li><b>Highlight reel</b>: the clips switched on in the clip list joined into one video, each in real time and then its replay, a white flash between clips. Format: 16:9, 9:16, 1:1 or 4:5. Scoreboard, name / text, labels and sound are set per clip in the editor.</li>
<li><b>Single clip</b>: any clip of the list as its own video (choose it in the options), in any of the four formats. A clip with tactics overlays is exported with them.</li>
<li>Both have <b>Edit</b>: the clip editor (see <a href="#help/clips">Clips</a>).</li>
<li><b>Tracking preview</b>: the game video with every tracked player's number, for checking.</li>
</ul>`],
["clips", "scissors", "Clips", `
<p>One clip list for every clip video: the highlight reel (16:9 or vertical), single clips in any format, clips with tactics overlays and the replays of the full game. Media export › Highlight reel or Single clip › <b>Edit</b>. The first time the list is built from the earlier editors (highlight clips, vertical framing, tactics clips); nothing is written until you save.</p>
<ol>
<li><b>The clip</b>: click it in the list or its bar on the timeline. Drag its ends, or <kbd>I</kbd> / <kbd>O</kbd> at the playhead. Dragging the whole bar moves everything that belongs to it (replay, slow motion, freeze frames, overlays, keyframes). Drag over an empty part of the Clips row for a new clip; <b>+ Missing goals</b> adds a clip for every goal without one; <b>Duplicate</b> makes a copy (e.g. goal 1 again, with tactics overlays).</li>
<li><b>Two kinds of slow motion</b>:
  <ul><li><b>Replay</b> (row "Replay", <kbd>1</kbd> / <kbd>2</kbd>, <kbd>0</kbd> none): shown after the clip at the speed you set, with its own <b>sound</b>: the game sound continues, slowed sound, or no sound (click the replay bar, or This clip).</li>
  <li><b>Slow motion in the clip</b> (row "Slow motion": drag, or <kbd>S</kbd> at its start and end): that stretch of the running footage plays slower (50 %, 25 % or any), with slowed sound or no sound (click the stretch). <b>Freeze frames</b> (<kbd>F</kbd> or click in their row) hold the picture for a few seconds, silent.</li>
  <li><b>Labels</b> per clip: <b>None</b> (the default), German (REPLAY, ZEITLUPE, STANDBILD) or English (REPLAY, SLOW MOTION, FREEZE). In 16:9 they are top right; in the other formats centered below the scoreboard.</li></ul></li>
<li><b>Framing, per format</b> (tabs 16:9, 9:16, 1:1, 4:5; a dot marks the formats set for this clip): the extent, slow motion and overlays are the same in every format, only the framing differs. Per format:
  <ul><li><b>Automatic camera</b>: follows the play (the dashed frame shows what it will do).</li>
  <li><b>Whole rink</b> (16:9 only): the whole rink in one picture.</li>
  <li><b>Keyframes</b>: drag the frame, its corners or scroll on it; each change sets a keyframe at the playhead (<kbd>K</kbd> add, <kbd>X</kbd> delete, <kbd>P</kbd> size of the previous, <kbd>R</kbd> suggest, <kbd>[</kbd> <kbd>]</kbd> jump). One keyframe = a fixed camera. Between keyframes the camera moves smoothly. <b>Start from …</b> copies the keyframes of another format (same moments and centers) to adjust.</li></ul>
  The small picture shows the format live; <b>Check a frame</b> renders the frame at the playhead exactly as the export draws it. <b>Camera</b> chooses the camera the format is framed on (extra cameras).</li>
<li><b>Tactics overlays</b>: <b>+ Players</b>, <b>+ Lines</b>, <b>+ Area</b>, <b>+ Ball tail</b> under the timeline add one at the playhead with its own row; drag its bar or ends; click it to set what it shows (players with circles and the triangle with number, marker size Regular or Large, lines like <code>15-91, 98-94</code> with distances, an area of 3–5 players, the ball's tail). <b>Tactics board</b>: none, an inset in the video (choose where) or the board only. Overlays are drawn in every format.</li>
<li><b>Name / text</b> (<b>+ Name / text</b> under the timeline): a lower third with its own row and time, like the tactics overlays. Choose a player (number box + name from the match record's roster) or <b>Other text…</b> (one wider box without a number; long texts get smaller, then are cut with "…"). <b>Also during the replay</b> keeps it on through the replay. Clips of goals start with the scorer, from 1 s after the goal.</li>
<li>Per clip: name, in the highlight reel or not, <b>scoreboard</b> on or off (whether it stays during the replay, and whether it slides in at the start and out at the end: off looks as if the clip was cut from the full game video; the score changes at the goal's clock stop; during the replay the scoreboard runs on as in the full game video, so a clock stop that falls into the replay stops the clock and changes the score there), labels, the camera of the replay. The list's order is the reel's order (↑ / ↓).</li>
<li><b>Save</b>. Back in the Studio choose the format and export.</li>
</ol>
<p class="muted small">Formats: 16:9 = 1920×1080, 9:16 = 1080×1920 (stories, reels), 1:1 = 1080×1080, 4:5 = 1080×1350 (Instagram feed).</p>`],
["low", "reception-2", "Low data mode", `
<p>For setting up clips on a computer <b>without the game's videos</b> (they are about 50 GB): the game folder is enough. It holds the game's <b>low copy</b> (about 150 MB): the rink strip at 12.5 frames per second (everything up to 3 m above the boards; outside the rink one still of the whole picture). It is made with the viewing copy (Tools › Video › Prepare video › <b>Low copy</b>) on the computer with the videos.</p>
<ol>
<li>Open the game (game menu › <b>Open exported game…</b>).</li>
<li>Low data mode › <b>Highlight reel</b> or <b>Single clip</b> › <b>Edit</b>: the same clip editor as in Media export (see <a href="#help/clips">Clips</a>), on the low copy: extent, replays, slow motion, freeze frames, tactics overlays and the framing of every format. The first time, the Studio may prepare the low copy for playing on this computer (a few minutes, once; browsers that play AV1 video use it directly).</li>
<li>Back in the Studio: choose the format and the options, <b>Save the data file</b>. One file per clip; the highlight reel is one file for the whole reel. A data file is a few kB.</li>
<li>Send the file to someone with the game's videos (mail, chat, a shared folder).</li>
</ol>
<p><b>Render from files</b> (the person with the videos): Low data mode › Render from files › <b>Choose data files…</b> (several at once, any kind, any game) › choose the folder for the videos › <b>Render</b>. Each file shows whether this computer has its game and videos. The game is found by its id, else by its Floorballflash id or date and opponent. Data files of Studio 0.4.0 still render.</p>
<p class="muted small">Game folders without a low copy fall back to the full-game video on YouTube (Game settings › Game › YouTube link): extent, slow motion and overlays can be set on it, the framing cannot. In the low data mode the framing uses the main camera.</p>`],
["folder", "folder2", "Sharing a game", `
<ul>
<li><b>Export game folder</b>: a copy of the game's data (no videos) for another computer or a teammate.</li>
<li><b>Import new data</b>: bring in what someone else checked (labels, clock, shots); only newer files are taken.</li>
<li>The game folder can be a git repository: every change by the Studio is a file, so the history shows who changed what.</li>
<li>Backups: before the Studio replaces a person-made file it copies the old one to the game folder's <code>backup/</code>.</li>
</ul>`],
["share", "send", "Sharing videos and data with others", `
<p>For people who only make videos and graphics (a coach, a teammate doing social media): they get the data and the videos, and need nothing else. No processing module, no checking.</p>
<ol>
<li><b>The data</b>: Tools › <b>Export game folder</b> › choose a folder. You get one <code>.zip</code> (a few hundred MB at most). It holds everything checked and computed: labels, positions, clock, shots, lineup, Floorballflash data, ball path, and the edits (highlight clips, vertical framing, tactics clips, color). No videos.</li>
<li><b>The videos</b>: copy the files from Settings › <b>Videos on this computer</b> (the paths are shown there):
  <ul>
  <li><b>Game video</b>: needed for every video export (full game, highlights, single clips in every format, clips with tactics overlays).</li>
  <li><b>Viewing copy</b>: optional, smaller; the editors show it while you work. Without it they use the game video.</li>
  <li><b>Camera original</b>: optional; only for the sharpest slow motion in highlight clips. Large (about 40 GB per game): leave it out unless they want slow motion in full quality.</li>
  <li>Extra cameras: their video files, if clips should use them.</li>
  </ul></li>
<li>Put the zip and the videos on a drive or a shared folder (a game video is 5–15 GB; a USB disk is often faster than uploading).</li>
<li>Send them this help page (<a href="#help/receive">Getting a shared game ready</a>) for the other end.</li>
</ol>
<p><b>Graphics, tables, the shifts timeline and the Game Center file need no video at all</b>: the zip is enough. Single clips with "Board only" too.</p>
<p>Later changes: export the game folder again. They use Tools › <b>Import new data</b> with the new zip; only newer files are taken. A file both sides changed is listed as a conflict, and the receiver keeps their own copy unless they choose to take the new one.</p>`],
["receive", "box-arrow-in-down", "Getting a shared game ready", `
<p>You got a game as a <code>.zip</code> plus video files and want to make videos or graphics.</p>
<ol>
<li>Install the Studio (open the <code>.dmg</code>, drag the app to Applications, first start: right-click › Open). The processing module is <b>not</b> needed for exports: skip it when asked.</li>
<li>Copy the video files to your computer or keep them on the drive (an external SSD is fine; it must be plugged in while you export).</li>
<li>In the menu on the left: <b>Open exported game…</b>, choose the zip, then where the game folder should go (e.g. Documents › Floorball). The game appears in the menu.</li>
<li>Settings › <b>Videos on this computer</b>: <b>Change…</b> next to <b>Game video</b>, choose the game video. Do the same for the viewing copy and the camera original if you got them. The tactics editor's full-game preview is linked in the editor itself ("Choose the full-game video file…").</li>
<li>Extra cameras: Game settings › Extra cameras, choose the camera's tab, link its video.</li>
<li>Media export: an export marked ready has everything it needs; otherwise it says "Needs …" with the missing file. Set the options, choose where to save, <b>Export</b>.</li>
</ol>
<p>What each export needs:</p>
<ul>
<li>Full game video, highlight reel, single clips: game video + the zip.</li>
<li>Share graphics, tables, shifts timeline, Game Center file: only the zip.</li>
</ul>
<p>Updates from the person who shared it: Tools › <b>Import new data</b> › choose the new zip. Files you changed yourself (clips) are not overwritten unless you choose to.</p>
<p>Exports are saved where you choose; the Studio also keeps caches (still pictures, slow-motion snippets) in the folder from Settings › This computer › "Videos and caches". These can be deleted any time.</p>`],
["trouble", "life-preserver", "When something looks wrong", `
<ul>
<li>A tool says "out of date": an input changed after it ran. Switch on <b>Rerun done steps</b> and run it again.</li>
<li>A job failed: click the job bar (top right) for the log. The last lines say what was missing.</li>
<li>Numbers missing on the rink in the videos: Label issues › the "too few on rink" stretches, or Check player IDs › Unsure.</li>
<li>Scoreboard period lengths far off: mark the board by hand (Tools › Scoreboard reading › Mark), then check the stops.</li>
<li>Extra camera lines off in the markings tool: add points on the side boards ("any point" entries) and switch on "Refine the lens too".</li>
</ul>`],
];

function helpPage(sec) {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cur = HELP.find(h => h[0] === sec) || HELP[0];
  return `<div class="split"><div class="list">${HELP.map(([id, ic, t]) => `<a class="${id === cur[0] ? "on" : ""}" href="#help/${id}"><i class="bi bi-${ic}"></i>${esc(t)}</a>`).join("")}</div>
    <div class="pane help"><div class="row" style="margin-bottom:10px"><i class="bi bi-${cur[1]}" style="font-size:24px;color:var(--accent,#b48be0)"></i><h1 style="margin:0">${esc(cur[2])}</h1></div>${cur[3]}
    <div class="row" style="margin-top:18px">${(() => { const i = HELP.indexOf(cur); return (i > 0 ? `<a class="btn sm ghost" href="#help/${HELP[i - 1][0]}"><i class="bi bi-chevron-left"></i>${esc(HELP[i - 1][2])}</a>` : "") + `<span class="spacer"></span>` + (i < HELP.length - 1 ? `<a class="btn sm" href="#help/${HELP[i + 1][0]}">${esc(HELP[i + 1][2])}<i class="bi bi-chevron-right"></i></a>` : ""); })()}</div></div></div>`;
}
