#!/usr/bin/env python3
"""Build the art prompt library for the Red Rising fan game.

Prompt entries live in data/*.json (each file is a JSON list of entries).
This script wraps every entry in the approved house style, so the style text
is identical in every prompt, and writes:

  * one Markdown file per category (characters.md, environments-1.md, ...)
  * README.md, the index
  * checklist.csv, to track which images are done

Usage:
  python3 build.py                      build everything
  python3 build.py --check FILE [...]   only validate the given data files
"""
import collections
import csv
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
DATA = HERE / "data"

# ---------------------------------------------------------------------------
# The house style. These sentences come from the approved Darrow sheet
# (../darrow-gold-turnaround.webp). Change them here and rebuild; never edit
# the generated Markdown by hand.
# ---------------------------------------------------------------------------
OPEN = "hand-drawn comic-book illustration with a light touch of the Spider-Verse films' texture."

STYLE_PEOPLE = (
    "clean hand-drawn ink lines over solid, slightly 3D-feeling shapes, with expressive line accents on the "
    "face, hair and cloth folds; shadows made of fine halftone dots in a darker shade of each color; a very "
    "slight magenta and cyan misprint offset on a few outer edges; subtle paper grain."
)
STYLE_THINGS = (
    "clean hand-drawn ink lines over solid, slightly 3D-feeling shapes, with expressive line accents on edges, "
    "cracks and textures; shadows made of fine halftone dots in a darker shade of each color; a very slight "
    "magenta and cyan misprint offset on a few outer edges; subtle paper grain."
)
STYLE_CREATURES = (
    "clean hand-drawn ink lines over solid, slightly 3D-feeling shapes, with expressive line accents on fur, "
    "muscle and scales; shadows made of fine halftone dots in a darker shade of each color; a very slight "
    "magenta and cyan misprint offset on a few outer edges; subtle paper grain."
)
STYLE_FLAT = (
    "bold, confident hand-drawn ink outlines and flat colors, with a few fine halftone dots for shading; a very "
    "slight magenta and cyan misprint offset on the outer edges; subtle paper grain. Simple, strong shapes that "
    "read clearly at small sizes."
)
STYLE_FX = (
    "bold hand-drawn ink shapes and flat colors, with fine halftone dots and a very slight magenta and cyan "
    "misprint offset on the edges, like effects drawn in a comic book."
)

LIGHT_SHEET = (
    "Lighting: soft, even, neutral light from the front, like a real animation model sheet. No neon, no colored "
    "rim lights, no glow effects, no dramatic shadows."
)
LIGHT_ASSET = (
    "Lighting: soft, even daylight from the upper left, the same for every game asset. No neon, no colored rim "
    "lights, no glow effects, no dramatic shadows."
)
LIGHT_FLAT = "Lighting: flat and even. No neon, no colored rim lights, no glow effects."
LIGHT_MAP = "Lighting: soft, even light, like a printed map. No neon, no colored rim lights, no glow effects."

# Added 2026-12-02: without it Soul Cinema drew some of the cast as cartoon caricatures.
PEOPLE_ANCHOR = (
    "Everyone is drawn with realistic human proportions and a natural, believable face, like a serious graphic "
    "novel, in the same grounded drawing style as the rest of the game's cast."
)

TOPDOWN_CAMERA = (
    "Camera: high three-quarter overhead view tilted about 60 degrees, so you see the tops of heads, roofs and "
    "walls and a little of each front. Everything casts a short shadow toward the bottom-right. Characters are "
    "small, about one eighth of the screen tall."
)

# ---------------------------------------------------------------------------
# Models: aspect ratios each one accepts in Higgsfield, and how many
# reference images it takes.
# ---------------------------------------------------------------------------
MODELS = {
    "Soul Cinema": {"aspects": {"1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "21:9"}, "refs": 1, "transparent": False},
    "GPT Image 2.6": {"aspects": {"1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9", "4:5", "5:4"}, "refs": 16, "transparent": True},
    "Nano Banana Pro": {"aspects": {"1:1", "3:2", "2:3", "4:3", "3:4", "4:5", "5:4", "9:16", "16:9", "21:9"}, "refs": 14, "transparent": False},
    "Nano Banana 2": {"aspects": {"1:1", "3:2", "2:3", "4:3", "3:4", "4:5", "5:4", "9:16", "16:9", "21:9"}, "refs": 14, "transparent": False},
    "Seedream 5.5": {"aspects": {"1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "21:9"}, "refs": 10, "transparent": True},
}

# Which Markdown file each ID goes into: (prefix, first number, last number, file, title)
OUTPUTS = [
    ("CH", 1, 999, "characters.md", "Characters"),
    ("EX", 1, 999, "expressions.md", "Expression sheets"),
    ("CR", 1, 999, "creatures.md", "Creatures"),
    ("EN", 1, 60, "environments-1.md", "Environments: Lykos, the Sons, the surface and the Institute halls"),
    ("EN", 61, 999, "environments-2.md", "Environments: the Institute valley and Olympus"),
    ("TD", 1, 999, "topdown-mockups.md", "Top-down in-game mockups"),
    ("BL", 1, 999, "buildings.md", "Buildings (game assets)"),
    ("TL", 1, 999, "tiles.md", "Tilesets and terrain"),
    ("MP", 1, 999, "maps.md", "Maps"),
    ("WP", 1, 999, "weapons.md", "Weapons"),
    ("AR", 1, 999, "armor-clothing.md", "Armor and clothing"),
    ("GD", 1, 999, "gadgets.md", "Gadgets and tech"),
    ("VH", 1, 999, "vehicles.md", "Vehicles"),
    ("PR", 1, 999, "props.md", "Props"),
    ("IC", 1, 999, "icons.md", "Inventory icons"),
    ("CS", 1, 60, "cutscenes-1.md", "Cutscene panels: Prologue to Chapter 19"),
    ("CS", 61, 999, "cutscenes-2.md", "Cutscene panels: Chapters 20 to 44"),
    ("EM", 1, 999, "emblems.md", "Emblems, sigils and banners"),
    ("UI", 1, 999, "ui.md", "Interface"),
    ("FX", 1, 999, "effects.md", "Visual effects"),
    ("AN", 1, 999, "animation.md", "Animation sheets"),
    ("PM", 1, 999, "promo.md", "Key art, title, loading screens and color scripts"),
]

TYPES = {
    "character_sheet", "lineup", "expression_sheet", "creature_sheet", "environment", "topdown", "building",
    "tileset", "prop_sheet", "icon_sheet", "map", "emblem", "panel", "ui", "fx", "animation", "promo",
}
NEEDS_LIGHT = {"environment", "topdown", "panel", "promo"}
SHEET_TYPES = {"character_sheet", "lineup", "expression_sheet", "creature_sheet", "building", "tileset",
               "prop_sheet", "icon_sheet", "emblem", "ui", "fx", "animation"}


def sentence(text):
    text = " ".join(str(text).split())
    return text if text.endswith((".", "!", "?", '"')) else text + "."


def clause(text):
    return " ".join(str(text).split()).rstrip(".")


def background(e, default="Plain off-white background."):
    return "Transparent background." if e.get("background") == "transparent" else default


def avoid(e):
    items = ["spiders"]
    if not e.get("allow_silk"):
        items.append("spider webs")
    if not e.get("allow_masks"):
        items.append("masks")
    items.append("superhero suits")
    first = "Only the art style: no " + ", ".join(items[:-1]) + " or " + items[-1] + "."
    t, text = e["type"], e.get("text")
    if t == "panel":
        second = "No speech bubbles, no captions, no text, no watermark."
    elif text:
        second = sentence(text) + " No other text, no watermark."
    elif t == "map":
        second = "No text or labels; place names are added later in the game. No watermark."
    elif t == "topdown":
        second = "No interface, no text, no labels, no watermark."
    elif t == "emblem":
        second = "No scenery, no text, no letters, no watermark."
    elif t == "fx":
        second = "No characters, no scenery, no text, no watermark."
    elif t in SHEET_TYPES:
        second = "No scenery, no text, no labels, no watermark."
    else:
        second = "No text, no labels, no watermark."
    return f"{first} {second} Not pixel art, not photorealistic."


def scene_light(e):
    return f"Lighting: {sentence(e['light'])} No neon and no colored rim lights."


def render(e):
    t, s, colors = e["type"], sentence(e["subject"]), clause(e["colors"])
    pron = e.get("pronoun", "his")
    if t == "character_sheet":
        pose = sentence(e.get("pose", "Relaxed but confident standing pose"))
        parts = [
            f"Character turnaround sheet for a 2D action game: {OPEN} {background(e)}",
            "The same character appears five times in one row, evenly spaced, with identical height, proportions, "
            "colors and outfit in every view: full body front view, full body three-quarter front view, full body "
            "side view facing right, full body back view, and at the far right a large close-up of "
            f"{pron} head and shoulders. {pose} {PEOPLE_ANCHOR}",
            f"Character: {s}",
            f"Style: {STYLE_PEOPLE} Natural colors true to the outfit: {colors}.",
            LIGHT_SHEET,
        ]
    elif t == "lineup":
        parts = [f"Character lineup sheet for a 2D action game: {OPEN} {background(e)}", f"{s} {PEOPLE_ANCHOR}",
                 f"Style: {STYLE_PEOPLE} Natural colors true to the outfits: {colors}.", LIGHT_SHEET]
    elif t == "expression_sheet":
        expr = clause(e.get("expressions", "calm, angry, grieving, laughing, surprised, and coldly determined"))
        parts = [
            f"Expression sheet for a 2D action game: {OPEN} {background(e)}",
            "The same character's head and shoulders appear six times in a grid of three columns and two rows, all "
            f"at the same size and angle, each with a different expression: {expr}. {PEOPLE_ANCHOR}",
            f"Character: {s}",
            f"Style: {STYLE_PEOPLE} Natural colors: {colors}.",
            LIGHT_SHEET,
        ]
    elif t == "creature_sheet":
        pose = sentence(e.get("pose", "Natural standing pose"))
        parts = [
            f"Creature turnaround sheet for a 2D action game: {OPEN} {background(e)}",
            "The same creature appears four times in one row, evenly spaced, with identical size, proportions and "
            "colors in every view: full body front view, full body side view facing right, full body back view, "
            f"and at the far right a large close-up of its head. {pose}",
            f"Creature: {s}",
            f"Style: {STYLE_CREATURES} Natural colors: {colors}.",
            LIGHT_SHEET,
        ]
    elif t == "environment":
        parts = [f"Environment concept art for a 2D action game: {OPEN}", s,
                 f"Style: {STYLE_THINGS} Colors: {colors}.", scene_light(e)]
    elif t == "topdown":
        parts = [f"In-game screenshot mockup for a 2D top-down action game: {OPEN}", TOPDOWN_CAMERA,
                 f"Scene: {s}", f"Style: {STYLE_THINGS} Colors: {colors}.", scene_light(e)]
    elif t == "building":
        parts = [
            f"Building asset for a 2D top-down action game: {OPEN} {background(e)}",
            "One building, isolated and centered, seen from a high three-quarter overhead angle tilted about 60 "
            "degrees, the same camera as the game: its roof, the tops of its walls and a little of its front, with "
            "a short shadow toward the bottom-right. Nothing else in the image.",
            f"Building: {s}",
            f"Style: {STYLE_THINGS} Colors: {colors}.",
            LIGHT_ASSET,
        ]
    elif t == "tileset":
        parts = [
            f"Tileset sheet for a 2D top-down action game: {OPEN} {background(e)}",
            "Seen from above at the game's high three-quarter angle. The tiles sit in a neat grid with thin gaps "
            "between them, and each tile's texture runs cleanly to its edges so it can repeat seamlessly next to "
            "copies of itself.",
            f"Tiles: {s}",
            f"Style: {STYLE_THINGS} Colors: {colors}.",
            LIGHT_ASSET,
        ]
    elif t == "prop_sheet":
        parts = [f"Prop sheet for a 2D action game: {OPEN} {background(e)}", s,
                 f"Style: {STYLE_THINGS} Natural colors: {colors}.", LIGHT_SHEET]
    elif t == "icon_sheet":
        parts = [f"Inventory icon sheet for a 2D action game: {OPEN} {background(e)}", s,
                 f"Style: {STYLE_FLAT} Colors: {colors}.", LIGHT_SHEET]
    elif t == "map":
        parts = [f"Illustrated game map for a 2D action game: {OPEN}", s,
                 f"Style: {STYLE_THINGS} Colors: {colors}.", LIGHT_MAP]
    elif t == "emblem":
        parts = [
            "Emblem design for a 2D action game: bold hand-drawn comic-book ink work with a light touch of the "
            f"Spider-Verse films' texture. {background(e)}",
            "One design, centered, flat and readable at small sizes.",
            f"Design: {s}",
            f"Style: {STYLE_FLAT} Colors: {colors}.",
        ]
    elif t == "panel":
        framing = clause(e.get("framing", "medium"))
        parts = [f"Comic-book panel for a cutscene in a 2D action game: {OPEN}",
                 f"One {framing} panel filling the whole frame, with a thin black panel border.",
                 f"Scene: {s}", f"Style: {STYLE_PEOPLE} Colors: {colors}.", scene_light(e)]
    elif t == "ui":
        parts = [f"Game interface art for a 2D action game: {OPEN} {background(e)}", s,
                 f"Style: {STYLE_FLAT} Colors: {colors}.", LIGHT_FLAT]
    elif t == "fx":
        parts = [
            "Visual effects sheet for a 2D action game: hand-drawn comic-book effects with a light touch of the "
            "Spider-Verse films' texture. "
            + background(e, "Plain flat dark gray background so the effects stand out."),
            s,
            f"Style: {STYLE_FX} Colors: {colors}.",
        ]
    elif t == "animation":
        parts = [f"Animation frame sheet for a 2D top-down action game: {OPEN} {background(e)}", s,
                 f"Style: {STYLE_PEOPLE} Natural colors true to the outfit: {colors}.", LIGHT_SHEET]
    elif t == "promo":
        parts = [f"Key art for a 2D action game: {OPEN}", s,
                 f"Style: {STYLE_PEOPLE} Colors: {colors}.", scene_light(e)]
    else:
        raise ValueError(t)
    parts.append(avoid(e))
    return "\n\n".join(parts)


ID_RE = re.compile(r"^([A-Z]{2})-(\d{3})$")
REF_RE = re.compile(r"\b[A-Z]{2}-\d{3}\b")
STYLE_WORDS = re.compile(r"halftone|misprint|paper grain|spider-verse|comic-book|pixel art|photorealistic", re.I)
BANNED = re.compile(r"spider-?man|\bspiders?\b|marvel|\bred rising\b|pierce brown", re.I)


def output_for(pid):
    m = ID_RE.match(pid)
    prefix, num = m.group(1), int(m.group(2))
    for p, lo, hi, fname, title in OUTPUTS:
        if p == prefix and lo <= num <= hi:
            return fname, title
    return None, None


def check(entries, source):
    errors, warnings = [], []
    for i, e in enumerate(entries):
        where = f"{source} #{i + 1} ({e.get('id', '?')})"
        for key in ("id", "title", "type", "model", "aspect", "subject", "colors"):
            if not str(e.get(key, "")).strip():
                errors.append(f"{where}: missing '{key}'")
        if errors and errors[-1].startswith(where):
            continue
        if not ID_RE.match(e["id"]) or output_for(e["id"])[0] is None:
            errors.append(f"{where}: bad id")
        if e["type"] not in TYPES:
            errors.append(f"{where}: unknown type '{e['type']}'")
        if e["type"] in NEEDS_LIGHT and not str(e.get("light", "")).strip():
            errors.append(f"{where}: type '{e['type']}' needs 'light'")
        model = MODELS.get(e["model"])
        if not model:
            errors.append(f"{where}: unknown model '{e['model']}' (use one of: {', '.join(MODELS)})")
        else:
            if e["aspect"] not in model["aspects"]:
                errors.append(f"{where}: {e['model']} has no aspect ratio {e['aspect']}")
            refs = REF_RE.findall(str(e.get("reference", "")))
            if len(refs) > model["refs"]:
                errors.append(f"{where}: {e['model']} takes {model['refs']} reference image(s), got {len(refs)}")
            if e.get("background") == "transparent" and not model["transparent"]:
                errors.append(f"{where}: {e['model']} can't make transparent backgrounds")
        words = len(str(e["subject"]).split())
        if words < 12 or words > 190:
            warnings.append(f"{where}: subject is {words} words (aim for 30-150)")
        body = " ".join(str(e.get(k, "")) for k in ("subject", "colors", "light", "pose", "expressions"))
        if STYLE_WORDS.search(body):
            warnings.append(f"{where}: style words in the subject; the template adds the style")
        if BANNED.search(body) and not e.get("text"):
            errors.append(f"{where}: uses a word that pulls in the wrong things ({BANNED.search(body).group(0)})")
        try:
            render(e)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{where}: can't render ({exc})")
    return errors, warnings


def load(paths):
    entries = []
    for p in paths:
        data = json.loads(pathlib.Path(p).read_text(encoding="utf-8"))
        if not isinstance(data, list):
            raise SystemExit(f"{p}: the file must be a JSON list")
        for e in data:
            e["_source"] = pathlib.Path(p).name
        entries.extend(data)
    return entries


def main(argv):
    if argv and argv[0] == "--check":
        paths = argv[1:]
        entries = load(paths)
        errors, warnings = check(entries, ", ".join(pathlib.Path(p).name for p in paths))
        seen = collections.Counter(e.get("id") for e in entries)
        errors += [f"duplicate id {i}" for i, n in seen.items() if n > 1]
        for w in warnings:
            print("warning:", w)
        for err in errors:
            print("ERROR:", err)
        print(f"{len(entries)} entries, {len(errors)} errors, {len(warnings)} warnings")
        return 1 if errors else 0

    paths = sorted(DATA.glob("*.json"))
    entries = load(paths)
    errors, warnings = check(entries, "data")
    seen = collections.Counter(e["id"] for e in entries)
    errors += [f"duplicate id {i}" for i, n in seen.items() if n > 1]
    for w in warnings:
        print("warning:", w)
    if errors:
        for err in errors:
            print("ERROR:", err)
        return 1

    by_file = collections.defaultdict(list)
    for e in entries:
        fname, _ = output_for(e["id"])
        by_file[fname].append(e)

    index_rows = []
    for prefix, lo, hi, fname, title in OUTPUTS:
        items = sorted(by_file.get(fname, []), key=lambda e: e["id"])
        if not items:
            continue
        lines = [f"# {title}", "", f"{len(items)} prompts. How to use them: [README.md](README.md).", ""]
        for e in items:
            ref = e.get("reference", "").strip() or "nothing"
            settings = f"**Model:** {e['model']} · **Aspect ratio:** {e['aspect']}"
            if e.get("background") == "transparent":
                settings += " · **Background:** transparent"
            settings += f" · **Attach:** {ref}"
            lines += [f"### {e['id']} · {e['title']}", "", settings, ""]
            if e.get("notes"):
                lines += [f"*{clause(e['notes'])}.*", ""]
            lines += ["```text", render(e), "```", ""]
        (HERE / fname).write_text("\n".join(lines), encoding="utf-8")
        index_rows.append((fname, title, len(items), items[0]["id"], items[-1]["id"]))

    with open(HERE / "checklist.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id", "title", "file", "model", "aspect", "background", "attach", "done"])
        for e in sorted(entries, key=lambda e: (output_for(e["id"])[0], e["id"])):
            w.writerow([e["id"], e["title"], output_for(e["id"])[0], e["model"], e["aspect"],
                        e.get("background", ""), e.get("reference", ""), ""])

    total = sum(r[2] for r in index_rows)
    table = ["| File | What's in it | Prompts | IDs |", "|---|---|---|---|"]
    table += [f"| [{f}]({f}) | {t} | {n} | {a}–{b} |" for f, t, n, a, b in index_rows]
    readme = (HERE / "README.template.md").read_text(encoding="utf-8")
    readme = readme.replace("{{TOTAL}}", str(total)).replace("{{TABLE}}", "\n".join(table))
    (HERE / "README.md").write_text(readme, encoding="utf-8")
    print(f"built {total} prompts into {len(index_rows)} files, {len(warnings)} warnings")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
