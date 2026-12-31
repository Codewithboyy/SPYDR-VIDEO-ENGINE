import json, re, shutil, time
from pathlib import Path

root = Path(".")
engine = root / "story-engine.js"
html = root / "index.html"
story_file = root / "story.json"

for f in (engine, html, story_file):
    if not f.is_file():
        raise SystemExit(f"Missing file: {f}")

e = engine.read_text()
h = html.read_text()
d = json.loads(story_file.read_text())

old_phase = """phase = movement.distance * progress * (running ? 7.5 : 5.5);

      // Ease into and out of the movement.
      strength =
        THREE.MathUtils.smoothstep(progress, 0, 0.12) *
        (1 - THREE.MathUtils.smoothstep(progress, 0.88, 1));"""

new_phase = """phase = time * speed;

      // Smoothly start and stop the walking cycle.
      strength =
        THREE.MathUtils.smoothstep(progress, 0, 0.08) *
        (1 - THREE.MathUtils.smoothstep(progress, 0.92, 1));"""

if old_phase not in e:
    raise SystemExit("Could not locate walking animation code; no files changed.")

old_voice = """const spokenText = typeof shot.narration === 'string'
        ? shot.narration : (config.text || shot.caption || '');"""

new_voice = """const narrationText = typeof shot.narration === 'string'
    ? shot.narration : (config.text || '');
  const dialogueText = Array.isArray(shot.dialogue)
    ? shot.dialogue
        .map(line => {
          if (typeof line === 'string') return line;
          const speaker = String(line.speaker || '').trim();
          const words = String(line.text || '').trim();
          return [speaker, words].filter(Boolean).join(': ');
        })
        .filter(Boolean)
        .join(' ')
    : '';
  const spokenText = [narrationText, dialogueText]
    .filter(Boolean)
    .join(' ');"""

if old_voice not in h:
    raise SystemExit("Could not locate narration code; no files changed.")

if "Number(config.pitch ?? 1.35)" not in h:
    raise SystemExit("Could not locate narration pitch setting; no files changed.")

if "Number(config.rate ?? 1.05)" not in h:
    raise SystemExit("Could not locate narration rate setting; no files changed.")

# All checks passed. Back up the original files.
stamp = time.strftime("%Y%m%d-%H%M%S")
for f in (engine, html, story_file):
    shutil.copy2(f, f.with_name(f.name + "." + stamp + ".bak"))

# Animation: use time-based gait and smooth interpolation.
e = e.replace(old_phase, new_phase, 1)

old_t = """const t = THREE.MathUtils.clamp((elapsed - Number(shot.start ?? 0)) / dur, 0, 1);"""
new_t = old_t + """
  const smoothT = t * t * (3 - 2 * t);"""

if old_t not in e:
    raise SystemExit("Could not locate shot interpolation code.")

e = e.replace(old_t, new_t, 1)

# Camera movement.
e = e.replace(
    "THREE.MathUtils.lerp(from[0], to[0], t)",
    "THREE.MathUtils.lerp(from[0], to[0], smoothT)", 1)
e = e.replace(
    "THREE.MathUtils.lerp(from[1], to[1], t)",
    "THREE.MathUtils.lerp(from[1], to[1], smoothT)", 1)
e = e.replace(
    "THREE.MathUtils.lerp(from[2], to[2], t)",
    "THREE.MathUtils.lerp(from[2], to[2], smoothT)", 1)

# Actor movement and turning.
e = e.replace("progress: t", "progress: smoothT", 1)
e = e.replace(
    "THREE.MathUtils.lerp(startPose.x, act.moveTo[0], t)",
    "THREE.MathUtils.lerp(startPose.x, act.moveTo[0], smoothT)", 1)
e = e.replace(
    "THREE.MathUtils.lerp(startPose.y, act.moveTo[1], t)",
    "THREE.MathUtils.lerp(startPose.y, act.moveTo[1], smoothT)", 1)
e = e.replace(
    "THREE.MathUtils.lerp(startPose.z, act.moveTo[2], t)",
    "THREE.MathUtils.lerp(startPose.z, act.moveTo[2], smoothT)", 1)
e = e.replace(
    "startPose.rotY + angleDelta * t",
    "startPose.rotY + angleDelta * smoothT", 1)
e = e.replace(
    "startPose.rotY + delta * t",
    "startPose.rotY + delta * smoothT", 1)

# Narration: natural default rate and pitch.
h = h.replace(old_voice, new_voice, 1)
h = h.replace("Number(config.rate ?? 1.05)", "Number(config.rate ?? 0.98)", 1)
h = h.replace("Number(config.pitch ?? 1.35)", "Number(config.pitch ?? 1.0)", 1)

# Preserve all existing actor and prop definitions.
actors = d.get("actors", [])
props = d.get("props", [])
if {a.get("id") for a in actors} != {"hero", "rich_boy", "police", "millionaire"}:
    raise SystemExit("Unexpected actor IDs; backups created, story not rewritten.")

actor_positions = {
    "hero": [-3, 0, 0],
    "rich_boy": [3, 0, -1],
    "police": [5, 0, 2],
    "millionaire": [-5, 0, -2]
}
for actor in actors:
    actor["position"] = actor_positions[actor["id"]]

for prop in props:
    if prop.get("id") == "briefcase":
        prop["position"] = [1, 0.4, 0]
    elif prop.get("id") == "money":
        prop["position"] = [1, 0.85, 0]

def shot(n, caption, narration, dialogue, cam_from, cam_to, look, actions, fov=43):
    return {
        "id": f"shot_{n:02d}",
        "start": (n - 1) * 6,
        "duration": 6,
        "caption": caption,
        "narration": narration,
        "dialogue": dialogue,
        "camera": {
            "from": cam_from,
            "to": cam_to,
            "lookAt": look,
            "fov": fov
        },
        "actions": actions
    }

def act(actor, anim=None, move=None, turn=None, face=None):
    a = {"actorId": actor}
    if anim: a["anim"] = anim
    if move is not None: a["moveTo"] = move
    if turn is not None: a["turnTo"] = turn
    if face: a["face"] = face
    return a

d["title"] = "The Lost Briefcase"
d["shots"] = [
    shot(1, "A quiet morning in Roblox Town.",
         "In Roblox Town, a young Noob was walking home when something unusual caught his eye.",
         [{"speaker":"Noob","text":"Wait... what's that on the ground?"}],
         [0,3,10], [-1,2.5,7], [-1,0.8,0],
         [act("hero","walk",[-1.5,0,0],0)], 45),

    shot(2, "A mysterious briefcase lies beside the path.",
         "A golden briefcase had been left beside the path. Nobody was nearby.",
         [{"speaker":"Noob","text":"Someone must have dropped this."}],
         [1,2.8,7], [0.5,2.2,5], [0.5,0.6,0],
         [act("hero","walk",[0,0,0],0)], 40),

    shot(3, "The briefcase is full of money.",
         "When he opened it, he discovered bundles of cash. It was far more money than he had ever seen.",
         [{"speaker":"Noob","text":"Whoa! There's so much money in here!"}],
         [2,2.2,5], [1.5,1.8,3.8], [0.6,0.9,0],
         [act("hero","jump",[0,0,0],0,"surprised")], 36),

    shot(4, "Noob decides to find the owner.",
         "For a moment, he imagined keeping it. Then he remembered that someone might be desperately searching for it.",
         [{"speaker":"Noob","text":"This isn't mine. I need to find its owner."}],
         [-1,3,7], [-0.2,2.5,5.5], [0,1,0],
         [act("hero","idle",None,0,"smile")], 43),

    shot(5, "Rich Boy approaches the briefcase.",
         "Just then, Rich Boy noticed the cash and hurried over, already thinking about what he could buy.",
         [{"speaker":"Rich Boy","text":"That's a lot of money! You should give it to me."},
          {"speaker":"Noob","text":"I found it. I'm trying to return it."}],
         [4,2.8,7], [2.7,2.5,5.5], [0.8,1,0],
         [act("rich_boy","walk",[2,0,1.5],3.14),
          act("hero","idle",None,0)], 42),

    shot(6, "Rich Boy tries to take the money.",
         "Rich Boy insisted that the money should belong to whoever found it. Noob refused to take something that was not his.",
         [{"speaker":"Rich Boy","text":"Nobody will know. Just take it!"},
          {"speaker":"Noob","text":"No. The owner deserves it back."}],
         [0,2.8,7], [0.5,2.3,5.5], [0.5,1,0],
         [act("rich_boy","wave",[1.8,0,1.8],3.14,"angry"),
          act("hero","idle",None,0,"serious")], 42),

    shot(7, "A police officer arrives.",
         "Noob asked a nearby police officer for help. The officer came over to secure the briefcase and identify its owner.",
         [{"speaker":"Noob","text":"Officer, I found this briefcase. Can you help?"},
          {"speaker":"Police Officer","text":"Of course. You did the right thing."}],
         [5,3,8], [3,2.5,6], [1,1,0],
         [act("police","run",[3,0,2],3.14),
          act("hero","idle",None,0),
          act("rich_boy","idle",None,3.14)], 42),

    shot(8, "The owner arrives to collect his briefcase.",
         "A worried elderly businessman soon arrived. He explained that the briefcase belonged to him and thanked everyone for helping.",
         [{"speaker":"Millionaire","text":"There it is! I've been looking everywhere for it."},
          {"speaker":"Police Officer","text":"This young man found it and brought it to us."}],
         [-5,3,7], [-3,2.5,5.5], [-1,1,0],
         [act("millionaire","walk",[-2,0,-2],1.57),
          act("hero","idle",None,0),
          act("police","idle",None,1.57)], 42),

    shot(9, "Noob returns the briefcase.",
         "The businessman checked the briefcase and found everything untouched. He was impressed by the young man's honesty.",
         [{"speaker":"Millionaire","text":"You could have kept this money. Why did you return it?"},
          {"speaker":"Noob","text":"Because it belongs to you. That was the right thing to do."}],
         [0,2.8,7], [-0.8,2.3,5], [-0.8,1,0],
         [act("millionaire","wave",[-1.8,0,-1.8],1.57),
          act("hero","idle",None,0)], 40),

    shot(10, "The businessman rewards Noob.",
         "Grateful for his honesty, the businessman offered Noob a reward and promised to help him build a better future.",
         [{"speaker":"Millionaire","text":"Your honesty deserves a reward. I'd like to help you."},
          {"speaker":"Noob","text":"Thank you! I'll never forget this."}],
         [-1,3,7], [0,2.6,6], [-0.3,1,0],
         [act("hero","jump",[0.3,0,0.3],0,"happy"),
          act("millionaire","wave",[-1.8,0,-1.8],1.57)], 44),

    shot(11, "Honesty wins the day.",
         "Rich Boy watched quietly. He finally understood that doing the right thing mattered more than getting rich quickly.",
         [{"speaker":"Rich Boy","text":"I should have helped instead of trying to take it."},
          {"speaker":"Noob","text":"Doing the right thing is worth more than money."}],
         [3,2.8,8], [1.5,2.5,6], [0,1,0],
         [act("rich_boy","idle",None,3.14,"sad"),
          act("hero","wave",[0.3,0,0.3],0,"smile"),
          act("millionaire","idle",None,1.57)], 43)
]

# Validate continuity and IDs before writing.
assert len(d["shots"]) == 11
assert len({s["id"] for s in d["shots"]}) == 11
assert all(len(s["camera"]["from"]) == 3 and len(s["camera"]["to"]) == 3 for s in d["shots"])
assert all(a["actorId"] in actor_positions for s in d["shots"] for a in s["actions"])

engine.write_text(e)
html.write_text(h)
story_file.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")

print("Updated story-engine.js, index.html and story.json")
print("Backups:", stamp)
print("Shots:", len(d["shots"]), "| Duration:", d["shots"][-1]["start"] + d["shots"][-1]["duration"], "seconds")
