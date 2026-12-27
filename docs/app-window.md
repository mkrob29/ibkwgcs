# The app window

The Studio opens in its own window. It is a local web page served by the Studio itself
(`http://127.0.0.1:8765/`); nothing leaves your computer except the Floorballflash requests
and the network downloads you start.

- **View → Open this page in the browser** opens the same page in your browser (useful for a
  second screen or a bigger shot-tagging window). Both stay in step.
- Starting the Studio a second time just opens another window on the running one.
- Closing the window quits the Studio. If a job is running, it asks first: the job stops when
  the Studio quits.

## First game

Open a team and choose **New game**, **Open game folder…** or **Open exported game (.zip)…**.
The game menu and workspace tabs appear once a game is available. Removing the last
game from the list brings back these three choices.

## Top bar

| | |
|---|---|
| **Game menu** (left) | Switch between games; **New game**; **Open game folder…** (a game folder that is not in this computer's list yet, e.g. on an external disk) |
| **Game settings** | [Settings of the open game](settings.md) |
| **Tools** | All tools, grouped Video / Setup / Processing / Checks / Data. The symbol next to each shows its state |
| **Media export** | [Videos, graphics, tables, the Game Center file](README.md#media-exports) |
| Right | A running job with its progress; click it for the log |

## States

| Symbol | Meaning |
|---|---|
| green tick | done |
| orange circle | out of date: something it uses changed since; run it again |
| play symbol | ready to run |
| gray dot | waiting: needs something else first (the line says what) |
| pencil | to do by you (an editor) |
| dash | off for this game (e.g. ball steps when *Ball data* is off) |

**Run** on a tool runs the steps that are ready or out of date, in order. **Rerun done steps**
(switch) also runs the ones that are done. A step that would overwrite work you checked asks
first and keeps a copy in the game folder's `backup/`.

## Jobs

One job runs per game at a time; different games can run at the same time (they share the
GPU, so it is slower). The job pane shows the live log. **Stop** ends it at once; the step it was
in is not marked done. Long steps (detection, number reading, ball) continue where they stopped
when run again.

## Editors

The tools marked *(you)* open an editor in the same window. Common keys in the video editors:
**Space** play / pause, **← →** one second, **, .** one frame. **Save** writes your work. Save
often: what is not saved is lost when the page reloads or another game is opened (going back to
the tool page and in again keeps it). **Back** returns to the tool page.

## Without the app window (Linux, or `--browser`)

Where no window toolkit is available the Studio opens in Chrome / Chromium / Edge as an app
window, else in your default browser. Closing that browser window does not quit the Studio: use
**Tools → This computer → Quit the Studio**.
