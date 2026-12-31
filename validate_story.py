#!/usr/bin/env python3
import json
import re
import sys
from pathlib import Path

HEX_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")
ALLOWED_PROP_TYPES = {"box", "sphere", "cylinder", "ramp", "plane", "light"}
ALLOWED_FINISHES = {"matte", "glossy", "shiny", "metallic", "metal", "plastic"}
ALLOWED_FACES = {"smile", "angry", "shocked", "serious", "none"}
BODY_PARTS = {
    "head", "torso", "leftArm", "rightArm",
    "leftLeg", "rightLeg", "leftShoe", "rightShoe",
}


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def is_vec3(v):
    return isinstance(v, list) and len(v) == 3 and all(is_num(x) for x in v)


def is_hex(v):
    return isinstance(v, str) and bool(HEX_RE.match(v.strip()))


def validate_story(data, schema=None):
    errors = []
    warnings = []

    if not isinstance(data, dict):
        return ["Root must be a JSON object"], warnings

    version = data.get("version")
    if version != 2:
        if version == 1:
            warnings.append("version is 1 (v2 is recommended for body.parts & environment.ground)")
        else:
            errors.append(f"version must be 2 (got {version!r})")

    if not isinstance(data.get("title"), str) or not data["title"].strip():
        warnings.append("title is missing or empty")

    fps = data.get("fps", 30)
    if not isinstance(fps, int) or isinstance(fps, bool) or not (1 <= fps <= 120):
        errors.append(f"fps must be an integer between 1 and 120 (got {fps!r})")

    res = data.get("resolution")
    if not isinstance(res, dict):
        errors.append("resolution must be an object with width and height")
    else:
        for k in ("width", "height"):
            v = res.get(k)
            if not isinstance(v, int) or isinstance(v, bool) or v <= 0:
                errors.append(f"resolution.{k} must be a positive integer")

    # Environment
    env = data.get("environment")
    if env is not None:
        if not isinstance(env, dict):
            errors.append("environment must be an object")
        else:
            if "background" in env and not is_hex(env["background"]):
                errors.append("environment.background must be a hex color")
            fog = env.get("fog")
            if isinstance(fog, dict):
                if "color" in fog and not is_hex(fog["color"]):
                    errors.append("environment.fog.color must be a hex color")
                for k in ("near", "far"):
                    if k in fog and not is_num(fog[k]):
                        errors.append(f"environment.fog.{k} must be a number")
            lighting = env.get("lighting")
            if isinstance(lighting, dict):
                sun = lighting.get("sun")
                if isinstance(sun, dict):
                    if "color" in sun and not is_hex(sun["color"]):
                        errors.append("environment.lighting.sun.color must be a hex color")
                    if "position" in sun and not is_vec3(sun["position"]):
                        errors.append("environment.lighting.sun.position must be [x, y, z]")
            ground = env.get("ground")
            if isinstance(ground, dict):
                if "color" in ground and not is_hex(ground["color"]):
                    errors.append("environment.ground.color must be a hex color")
                if "size" in ground and (
                    not isinstance(ground["size"], list)
                    or len(ground["size"]) != 2
                    or not all(is_num(x) and x > 0 for x in ground["size"])
                ):
                    errors.append("environment.ground.size must be [width, depth]")

    # Props
    props = data.get("props", [])
    prop_ids = set()
    if not isinstance(props, list):
        errors.append("props must be an array")
    else:
        for i, p in enumerate(props):
            if not isinstance(p, dict):
                errors.append(f"props[{i}] must be an object")
                continue
            pid = p.get("id")
            if not isinstance(pid, str) or not pid:
                warnings.append(f"props[{i}] missing string id")
            elif pid in prop_ids:
                errors.append(f"duplicate prop id: {pid!r}")
            else:
                prop_ids.add(pid)

            ptype = p.get("type")
            if ptype not in ALLOWED_PROP_TYPES:
                errors.append(f"props[{i}].type invalid: {ptype!r}")
            if "position" in p and not is_vec3(p["position"]):
                errors.append(f"props[{i}].position must be [x, y, z]")
            if "rotation" in p and not is_vec3(p["rotation"]):
                errors.append(f"props[{i}].rotation must be [x, y, z]")
            if "scale" in p and not is_vec3(p["scale"]):
                errors.append(f"props[{i}].scale must be [x, y, z]")
            if "size" in p and not is_vec3(p["size"]):
                errors.append(f"props[{i}].size must be [x, y, z]")

            mat = p.get("material")
            if isinstance(mat, dict):
                if "color" in mat and not is_hex(mat["color"]):
                    errors.append(f"props[{i}].material.color must be a hex color")
                if "finish" in mat and str(mat["finish"]).lower() not in ALLOWED_FINISHES:
                    warnings.append(f"props[{i}].material.finish unknown: {mat['finish']!r}")
            elif "color" in p and not is_hex(p["color"]):
                errors.append(f"props[{i}].color must be a hex color")

    # Actors
    actors = data.get("actors", [])
    actor_ids = set()
    if not isinstance(actors, list):
        errors.append("actors must be an array")
    else:
        for i, a in enumerate(actors):
            if not isinstance(a, dict):
                errors.append(f"actors[{i}] must be an object")
                continue
            aid = a.get("id")
            if not isinstance(aid, str) or not aid:
                errors.append(f"actors[{i}] missing string id")
            elif aid in actor_ids:
                errors.append(f"duplicate actor id: {aid!r}")
            else:
                actor_ids.add(aid)

            if "position" in a and not is_vec3(a["position"]):
                errors.append(f"actors[{i}].position must be [x, y, z]")
            if "rotationY" in a and not is_num(a["rotationY"]):
                errors.append(f"actors[{i}].rotationY must be a number")
            if "scale" in a and not is_num(a["scale"]):
                errors.append(f"actors[{i}].scale must be a number")

            body = a.get("body")
            if isinstance(body, dict):
                finish = body.get("finish")
                if finish and str(finish).lower() not in ALLOWED_FINISHES:
                    warnings.append(f"actors[{i}].body.finish unknown: {finish!r}")
                face = body.get("face")
                if face and str(face).lower() not in ALLOWED_FACES:
                    warnings.append(f"actors[{i}].body.face unknown: {face!r}")
                parts = body.get("parts")
                if isinstance(parts, dict):
                    for part_name, hex_val in parts.items():
                        if part_name not in BODY_PARTS:
                            warnings.append(f"actors[{i}].body.parts.{part_name} is non-standard")
                        if not is_hex(hex_val):
                            errors.append(f"actors[{i}].body.parts.{part_name} must be a hex color")
            elif "colors" in a:
                warnings.append(f"actors[{i}] uses legacy colors instead of body.parts")
            else:
                warnings.append(f"actors[{i}] ({aid}) has neither body.parts nor colors")

    # Shots
    shots = data.get("shots")
    if not isinstance(shots, list) or not shots:
        errors.append("shots must be a non-empty array")
    else:
        prev_end = None
        for i, s in enumerate(shots):
            if not isinstance(s, dict):
                errors.append(f"shots[{i}] must be an object")
                continue
            start = s.get("start")
            dur = s.get("duration")
            if not is_num(start) or start < 0:
                errors.append(f"shots[{i}].start must be a number >= 0")
            if not is_num(dur) or dur <= 0:
                errors.append(f"shots[{i}].duration must be a number > 0")
            if is_num(start) and is_num(dur):
                if prev_end is not None and abs(start - prev_end) > 1e-6:
                    warnings.append(f"shots[{i}] start ({start}) does not match previous end ({prev_end})")
                prev_end = start + dur

            cam = s.get("camera")
            if isinstance(cam, dict):
                for k in ("from", "to", "lookAt"):
                    if k in cam and not is_vec3(cam[k]):
                        errors.append(f"shots[{i}].camera.{k} must be [x, y, z]")
                if "fov" in cam and (not is_num(cam["fov"]) or not (10 <= cam["fov"] <= 140)):
                    errors.append(f"shots[{i}].camera.fov out of range (10..140)")

            for j, act in enumerate(s.get("actions", []) or []):
                if not isinstance(act, dict):
                    errors.append(f"shots[{i}].actions[{j}] must be an object")
                    continue
                ref = act.get("actorId")
                if ref not in actor_ids:
                    errors.append(f"shots[{i}].actions[{j}].actorId {ref!r} not found in actors")
                if "moveTo" in act and not is_vec3(act["moveTo"]):
                    errors.append(f"shots[{i}].actions[{j}].moveTo must be [x, y, z]")
                if "turnTo" in act and not is_num(act["turnTo"]):
                    errors.append(f"shots[{i}].actions[{j}].turnTo must be a number")
                if "face" in act and str(act["face"]).lower() not in ALLOWED_FACES:
                    warnings.append(f"shots[{i}].actions[{j}].face unknown: {act['face']!r}")

    if schema is not None and not isinstance(schema, dict):
        warnings.append("schema file was not a JSON object; skipped schema header check")

    return errors, warnings


def main():
    args = sys.argv[1:]
    if not args:
        print("Usage: python3 validate_story.py <story.json> [story-schema.json]", file=sys.stderr)
        sys.exit(2)

    story_path = Path(args[0])
    schema_path = Path(args[1]) if len(args) > 1 else Path("story-schema.json")

    try:
        story = json.loads(story_path.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"FAIL: Invalid JSON in {story_path}: {exc}", file=sys.stderr)
        sys.exit(1)

    schema = None
    if schema_path.exists():
        try:
            schema = json.loads(schema_path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"WARN: Could not parse schema {schema_path}: {exc}")

    errors, warnings = validate_story(story, schema)

    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERROR: {e}", file=sys.stderr)

    if errors:
        print(f"FAIL: {len(errors)} error(s), {len(warnings)} warning(s)", file=sys.stderr)
        sys.exit(1)

    print(f"PASS: {story_path} is valid ({len(warnings)} warning(s))")


if __name__ == "__main__":
    main()
