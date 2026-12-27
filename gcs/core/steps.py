"""All steps of the pipeline, declared once: what each reads and writes (file keys from
layout.FILES), what kind of step it is, what it needs on the machine. Status, the runner,
packages and the GUI are all derived from this list.

kind:  compute  heavy, GPU, usually overnight          person  a person checks / tags in a tool
       render   writes a video                          quick   seconds to minutes, any machine
needs: "compute" = the compute module (PyTorch, detectors) must be installed
edits: files the step changes in place (read + write). A later step that edits a file another
       step wrote protects it: rerunning the writer first backs the edited file up and asks.
"""
from dataclasses import dataclass, field

STAGES = [
    ("prepare", "Video and setup"),
    ("night", "Overnight"),
    ("check", "Checks"),
    ("data", "Game data"),
    ("alt", "Extra cameras"),
]


@dataclass(frozen=True)
class Step:
    id: str
    title: str
    stage: str
    kind: str
    inputs: tuple = ()
    outputs: tuple = ()
    optional: tuple = ()          # read when present
    edits: tuple = ()
    needs: tuple = ()             # "compute"
    tool: str = None              # person steps: the GUI tool that does it
    func: str = None              # "module:function", called as func(game, **options)
    when: str = None              # setting that must be true, e.g. "ball"
    note: str = ""

    @property
    def reads(self):
        return tuple(dict.fromkeys(self.inputs + self.edits))

    @property
    def writes(self):
        return tuple(dict.fromkeys(self.outputs + self.edits))


S = Step
STEPS = [
    # ---------------------------------------------------------------- prepare
    S("merge", "Merge camera files", "prepare", "quick", (), ("original",),
      func="gcs.video.prepare:merge", note="input: the camera's chapter files, chosen by the person"),
    S("undistort", "Straighten and crop the video", "prepare", "render", ("original", "lens"), ("video",),
      func="gcs.video.prepare:undistort"),
    S("viewcopy", "Viewing copy (1080p)", "prepare", "render", ("video",), ("view",),
      func="gcs.video.prepare:view_copy"),
    S("lowcopy", "Low copy (low data mode)", "prepare", "render", ("video", "rink"), ("lowcopy", "lowcopy_geom"),
      optional=("rink_precise", "tracks"), func="gcs.video.lowcopy:make",
      note="the playing strip at 12.5 fps (AV1) + one still, about 150 MB: travels with the game folder"),
    S("crop", "Black-free frame of the video", "prepare", "quick", ("video",), ("crop",),
      func="gcs.video.framing:content_crop_step"),
    S("sync_check", "Sync check: original vs game video", "prepare", "render", ("original", "video", "lens"), ("sync",),
      func="gcs.video.sync:run", note="the renders from the original correct any offset found"),
    S("flash", "Match record from Floorballflash", "prepare", "quick", (), ("flash",),
      func="gcs.publish.flash:fetch_step", note="needs flash_game_id in the game settings"),
    S("lineup", "Lineup", "prepare", "person", (), ("lineup",), optional=("flash",), tool="lineup"),
    S("rink", "Rink corners", "prepare", "person", ("view",), ("rink",), tool="rink"),
    S("periods", "Play periods", "prepare", "person", ("view",), ("periods",), tool="periods"),
    S("calibrate", "Precise rink", "prepare", "person", ("view", "rink"), ("rink_precise",),
      tool="calibrate"),
    S("color_groups", "Color groups", "prepare", "compute", ("video", "rink", "periods"), ("color_groups",),
      func="gcs.track.team:quick_groups", note="people on ~80 frames in color groups; a person names "
      "them before the overnight run (about 1-2 min)"),
    # ---------------------------------------------------------------- night
    S("detect", "Player detection", "night", "compute", ("video", "rink", "periods"), ("detections",),
      needs=("compute",), func="gcs.track.detect:run"),
    S("colors", "Jersey colors", "night", "compute", ("video", "detections", "periods"), ("colors",),
      func="gcs.track.colors:run"),
    S("track", "Tracking", "night", "quick", ("detections", "colors", "rink", "periods"),
      ("tracks", "tracks_audit"), func="gcs.track.tracker:run"),
    S("board_area", "Scoreboard area", "night", "quick", ("video", "periods"), ("board_area",),
      func="gcs.clock.board:find_area_step", note="found automatically; marked by a person in the "
      "scoreboard tool when not found"),
    S("clock", "Scoreboard: clock, score, period", "night", "compute", ("video", "periods", "board_area"),
      ("clock", "board"), optional=("flash",), func="gcs.clock.gameclock:run"),
    S("team_groups", "Team colors", "night", "quick", ("tracks", "colors"),
      ("team_groups", "team"), optional=("color_groups",), func="gcs.track.team:run",
      note="uses the groups remembered for this opponent; asks a person only when unsure"),
    S("pseudo", "Training labels", "night", "quick", ("tracks", "team"), ("pseudo",),
      func="gcs.ids.pseudo:run"),
    S("crops", "Crops, numbers, thumbnails", "night", "compute", ("video", "tracks", "team"),
      ("crops", "crops_index", "reads", "thumbs"), needs=("compute",), func="gcs.ids.crops:run"),
    S("identify", "Identification network", "night", "compute", ("crops", "crops_index", "pseudo"), ("pred", "pred_probs", "crop_lp"),
      needs=("compute",), func="gcs.ids.identify:predict_step"),
    S("assign", "Proposal per track", "night", "quick", ("pred", "pred_probs", "tracks", "lineup", "team"),
      ("assign",), func="gcs.ids.assign:run"),
    S("review_clips", "Review clips", "night", "render", ("video", "assign", "tracks"),
      ("review_clips",), func="gcs.ids.review_clips:run"),
    S("ball_detect", "Ball detection", "night", "compute", ("video", "periods"), ("ball_det",),
      needs=("compute",), when="ball_main", func="gcs.ball.detect:run"),
    # ---------------------------------------------------------------- check
    S("review_ids", "Check player IDs", "check", "person",
      ("assign", "thumbs", "tracks", "lineup"), ("review",), optional=("review_clips", "view"),
      tool="review_ids"),
    S("apply_review", "Apply the ID check", "check", "quick", ("review", "assign", "tracks"),
      ("labels", "labels_rows", "labels_auto", "labels_review"), func="gcs.ids.review:apply"),
    S("label_check", "Label issues", "check", "person", ("tracks", "view"), (),
      edits=("labels",), tool="label_issues", func="gcs.ids.check:find"),
    S("stops", "Clock stops and goals", "check", "person", ("view",), (), optional=("flash",),
      edits=("clock",), tool="stops"),
    S("shot_tag", "Shot tagging", "check", "person", ("view", "players", "clock", "lineup"), ("shots",),
      optional=("flash",), tool="shots"),
    # ---------------------------------------------------------------- data
    S("players", "Player positions", "data", "quick",
      ("tracks", "labels", "rink_precise", "periods", "clock"), ("players",), func="gcs.data.players:run"),
    S("shifts", "Shifts", "data", "quick", ("players", "clock", "lineup"), ("shifts", "shift_players"),
      func="gcs.data.shifts:run"),
    S("ball_finish", "Ball: path, passes, possession", "data", "quick",
      ("ball_det", "players", "clock", "rink_precise", "lineup", "shifts"),
      ("ball_path", "ball_flight", "ball_flight_events", "ball_events", "ball_players", "ball_lines",
       "ball_teams"), when="ball_main", func="gcs.ball.finish:run", note="about 10 minutes for a one-hour game"),
    S("xg", "Expected goals", "data", "quick", ("shots",), ("xg",), when="goalie", func="gcs.shots.xg:apply_step"),
    S("shot_stats", "Shot numbers per player and per shot", "data", "quick",
      ("shots", "players", "clock"), ("shot_players", "shot_table"), optional=("shifts", "lineup", "flash"),
      func="gcs.shots.run:stats_and_table"),
    S("momentum", "Momentum", "data", "quick", ("xg", "clock"), ("momentum",), optional=("ball_events", "ball_path"),
      when="goalie", func="gcs.shots.momentum:run"),
    # ---------------------------------------------------------------- second camera (optional)
    S("alt_merge", "Merge the extra camera's files", "alt", "quick", (), ("alt_video",), when="alt.sources",
      func="gcs.video.altcam:merge", note="input: the extra camera's clips (Game settings › Extra cameras)"),
    S("alt_sync", "Sync by the sound", "alt", "quick", ("video", "alt_video"), ("alt_sync",), when="alt.sources",
      func="gcs.video.altcam:sync"),
    S("alt_detect", "People on sample frames", "alt", "compute", ("alt_video", "alt_sync", "clock", "players"),
      ("alt_samples",), needs=("compute",), when="alt.sources", func="gcs.video.altcam:detect",
      note="about 10 minutes for 240 frames"),
    S("alt_fit", "Lens, position and timing", "alt", "quick", ("alt_samples", "players", "alt_video"),
      ("alt_pose", "alt_check"), edits=("alt_sync",), when="alt.sources", func="gcs.video.altcam:fit"),
    S("alt_calibrate", "Position from the rink markings", "alt", "person", ("alt_video", "alt_sync"), (),
      edits=("alt_pose",), when="alt", tool="altcam_calibrate"),
    S("altview", "Straightened view for shot tagging", "alt", "render", ("video", "alt_video", "alt_sync", "alt_pose"),
      ("alt4k", "altview"), when="alt", func="gcs.render.altview:run", note="about 1.6 times as long as the game"),
]
BY_ID = {s.id: s for s in STEPS}


def writer_of(key):
    """steps that create the file (not those that only edit it)"""
    return [s for s in STEPS if key in s.outputs]


def editors_of(key):
    return [s for s in STEPS if key in s.edits]


def check_registry():
    """every input is made by some step or is a person's/import file; no step id twice"""
    from .layout import FILES
    errs = []
    if len(BY_ID) != len(STEPS):
        errs.append("duplicate step ids")
    for s in STEPS:
        if s.stage not in dict(STAGES):
            errs.append(f"{s.id}: unknown stage {s.stage}")
        for k in s.inputs + s.outputs + s.optional + s.edits:
            if k not in FILES:
                errs.append(f"{s.id}: unknown file {k}")
        if s.kind == "person" and not s.tool:
            errs.append(f"{s.id}: person step without tool")
        if s.kind != "person" and not s.func:
            errs.append(f"{s.id}: no function")
    return errs
