# Lineup (you)

Which numbers play in which line, and the goalies. Shifts, line statistics, share cards per
line and the identification (who can be on the rink at all) use it.

## GUI

### Team roster

On **My teams**, choose **Roster** on the team card. Add a name and optionally a usual
jersey number, goalkeeper designation and photo. Each team has its own roster.
When choosing a photo, drag or use the arrow keys to position it, adjust Zoom and select **Use photo**. Only the cropped portrait is saved on this computer. Saved game folders include selected player names,
IDs and game numbers, even after a player leaves the team.

### Match selection

Open the game and choose **Tools → Lineup → Open**. No Floorballflash ID or match record
is required. Select the players who took part, check the suggested positions and lines,
and enter any jersey changes. Each jersey number must be unique within the game.
Use **Manage roster** and then **Refresh roster** to add players while editing.

**Save** stores the game numbers without changing the team defaults. Set them before
identification and tagging. Changing the lineup does not renumber previously tagged events.

- One row per line; columns **G** (goalie), **LW**, **C**, **RW**, **LD**, **RD**.
- Type guest numbers in the fields below the selected players. Several numbers in one slot, separated by spaces (e.g. a forward who
  switches with another).
- **Rotation** (tick box): a row for players who change between lines; it is not counted as a
  line of its own.
- **+ Line** adds a row, the bin removes one.
- An optional [match record](match-record.md) provides a reference list. Selected players take precedence for matching numbers in video overlays and Game Center exports.
- **Save**.

The roster’s **Goalkeeper by default** checkbox only suggests a position. In formats with
goalkeepers, choose **G** for any player in one game and a field position such as **LW** in
another. The saved position determines the role for that game. The player ID stays the same.

Goalies go into the **G** column (one per row is enough); they are counted as goalies in the
shifts and shot statistics.

The columns follow the mode of play (**Game settings → [Rink and play](../settings.md#rink-and-play)**):
5 + goalie: G, LW, C, RW, LD, RD; 4 on 4 without goalies: LW, RW, LD, RD; 3 + goalie: G, C, LD,
RD. Slots a saved lineup already uses stay visible.

## CLI

No command: the lineup is edited in the app window. The file can be copied from a similar game
(`setup/lineup.json` in the game folder) and changed in a text editor:

```json
{"lines": [{"G": "1", "LW": "17", "C": "9", "RW": "23", "LD": "4", "RD": "61"},
           {"G": "30", "LW": "11", "C": ["7", "8"], "RW": "19", "LD": "2", "RD": "44"},
           {"name": "Rotation", "extra": true, "C": "14"}]}
```

## Files

`setup/lineup.json`
