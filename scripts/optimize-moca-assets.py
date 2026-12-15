"""MoCA Phase-10 asset optimization pipeline (Pillow).

Reads owner-supplied originals from ./Moca (never modified), writes optimized copies:
  - interface illustrations -> public/moca-assets/interface/*.webp (responsive, white bg kept)
  - naming animals          -> uploads/moca-experimental/naming/*.webp (normalized canvas)
  - cube                    -> uploads/moca-experimental/visuospatial/moca-cube.{webp,svg}
Writes docs/moca/asset-inventory.json (original vs optimized sizes, SHA-256, dimensions).
Run: python scripts/optimize-moca-assets.py
"""
import hashlib
import json
import os
import sys

from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "Moca")
PUBLIC_INTERFACE = os.path.join(ROOT, "public", "moca-assets", "interface")
PRIVATE_EXP = os.path.join(ROOT, "uploads", "moca-experimental")
os.makedirs(PUBLIC_INTERFACE, exist_ok=True)
os.makedirs(os.path.join(PRIVATE_EXP, "naming"), exist_ok=True)
os.makedirs(os.path.join(PRIVATE_EXP, "visuospatial"), exist_ok=True)


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def to_webp(src: str, dst: str, quality: int, max_width: int | None = None) -> dict:
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        orig_size = im.size
        if max_width and im.width > max_width:
            im = im.resize((max_width, round(im.height * max_width / im.width)), Image.LANCZOS)
        im.save(dst, "WEBP", quality=quality, method=6)
    return {"width": orig_size[0], "height": orig_size[1], "optimizedWidth": Image.open(dst).width, "optimizedHeight": Image.open(dst).height}


def normalize_animal(src: str, dst: str, canvas=(1400, 1050), quality=90) -> dict:
    """Pad animal onto a shared white canvas: consistent visual scale elements, anatomy untouched."""
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        orig = im.size
        box_w, box_h = int(canvas[0] * 0.92), int(canvas[1] * 0.92)
        scale = min(box_w / im.width, box_h / im.height)
        resized = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        canvas_im = Image.new("RGB", canvas, (255, 255, 255))
        x = (canvas[0] - resized.width) // 2
        y = (canvas[1] - resized.height) // 2
        canvas_im.paste(resized, (x, y))
        canvas_im.save(dst, "WEBP", quality=quality, method=6)
    return {"width": orig[0], "height": orig[1], "optimizedWidth": canvas[0], "optimizedHeight": canvas[1]}


def measure_cube_vertices(path: str):
    """Detect the 8 cube corners in moca-cube.png via grayscale corner response clusters."""
    import cv2
    import numpy as np

    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    if img is None:
        return None
    corners = cv2.goodFeaturesToTrack(img, 40, 0.01, 30)
    if corners is None:
        return None
    pts = [tuple(map(float, c[0])) for c in corners]
    clusters: list[list[tuple[float, float]]] = []
    for p in pts:
        placed = False
        for cluster in clusters:
            cx = sum(q[0] for q in cluster) / len(cluster)
            cy = sum(q[1] for q in cluster) / len(cluster)
            if abs(p[0] - cx) < 45 and abs(p[1] - cy) < 45:
                cluster.append(p)
                placed = True
                break
        if not placed:
            clusters.append([p])
    centers = sorted(
        {(round(sum(q[0] for q in c) / len(c)), round(sum(q[1] for q in c) / len(c))) for c in clusters if len(c) >= 1},
        key=lambda p: (p[1], p[0]),
    )
    from itertools import combinations

    def order_square(group):
        tl = min(group, key=lambda p: p[0] + p[1])
        br = max(group, key=lambda p: p[0] + p[1])
        tr = max(group, key=lambda p: p[0] - p[1])
        bl = min(group, key=lambda p: p[0] - p[1])
        return [tl, tr, br, bl]

    def square_error(group):
        xs = [p[0] for p in group]; ys = [p[1] for p in group]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        return abs(w - h) / max(w, h, 1)

    best = None
    for combo in combinations(centers, 8):
        rest = list(combo)
        # partition: fix first point in group A to halve search
        first, others = rest[0], rest[1:]
        for partners in combinations(others, 3):
            group_a = [first, *partners]
            group_b = [p for p in rest if p not in group_a]
            if len(group_b) != 4:
                continue
            err = square_error(group_a) + square_error(group_b)
            if err > 0.35:
                continue
            oa, ob = order_square(group_a), order_square(group_b)
            offsets = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(oa, ob)]
            mx = sum(o[0] for o in offsets) / 4; my = sum(o[1] for o in offsets) / 4
            spread = sum(abs(o[0] - mx) + abs(o[1] - my) for o in offsets) / 4
            score = err + spread / 400.0
            if best is None or score < best[0]:
                best = (score, list(combo), oa, ob)
    chosen = best[1] if best else centers
    return {"imageWidth": int(img.shape[1]), "imageHeight": int(img.shape[0]), "corners": [list(p) for p in chosen], "rawCorners": [list(p) for p in centers], "fitScore": round(best[0], 4) if best else None}


def build_cube_svg(vertices, width: int, height: int) -> str:
    """Connect the 8 measured corners as a Necker cube: two squares + 4 connectors.

    Partition into the two faces by exhaustive search minimizing square error plus
    connector-offset spread (the true faces are near-squares linked by near-parallel
    offset vectors); crossings were already excluded during measurement.
    """
    if len(vertices) != 8:
        raise ValueError(f"expected 8 cube vertices, detected {len(vertices)}: {vertices}")
    from itertools import combinations

    def order_square(pts):
        tl = min(pts, key=lambda p: p[0] + p[1])
        br = max(pts, key=lambda p: p[0] + p[1])
        tr = max(pts, key=lambda p: p[0] - p[1])
        bl = min(pts, key=lambda p: p[0] - p[1])
        return [tl, tr, br, bl]

    def square_error(group):
        xs = [p[0] for p in group]; ys = [p[1] for p in group]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        return abs(w - h) / max(w, h, 1)

    pts = [tuple(p) for p in vertices]
    best = None
    first, others = pts[0], pts[1:]
    for partners in combinations(others, 3):
        group_a = [first, *partners]
        group_b = [p for p in pts if p not in group_a]
        if len(group_b) != 4:
            continue
        oa, ob = order_square(group_a), order_square(group_b)
        if len({tuple(p) for p in oa}) != 4 or len({tuple(p) for p in ob}) != 4:
            continue
        offsets = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(oa, ob)]
        mx = sum(o[0] for o in offsets) / 4; my = sum(o[1] for o in offsets) / 4
        spread = sum(abs(o[0] - mx) + abs(o[1] - my) for o in offsets) / 4
        score = square_error(group_a) + square_error(group_b) + spread / 400.0
        if best is None or score < best[0]:
            best = (score, oa, ob)
    if best is None:
        raise ValueError("no valid cube partition found")
    _, O, I = best
    pairs = list(zip(O, I))
    lines = []
    for sq in (O, I):
        for i in range(4):
            lines.append((sq[i], sq[(i + 1) % 4]))
    lines.extend(pairs)
    body = "\n".join(
        f'  <line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}" stroke="#000000" stroke-width="3"/>' for a, b in lines
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">\n'
        f'  <rect width="{width}" height="{height}" fill="#ffffff"/>\n{body}\n</svg>\n'
    ), {"outerSquare": O, "innerSquare": I, "connectorPairs": pairs}


INTERFACE_MAP = [
    ("Color-Coded Human Brain Anatomy.png", "moca-cover.webp", "interface", "MoCA assessment cover (brain illustration)"),
    ("Teal Studio Microphone with Sound Waves.png", "microphone-guide.webp", "interface", "Microphone guide"),
    ("Teal Speaker with Radiating Sound Waves.png", "speaker-guide.webp", "interface", "Speaker/audio guide"),
    ("Stylus Drawing a Blue Wave.png", "drawing-guide.webp", "interface", "Drawing guide (generic wave, no scored shape)"),
    ("Tap the Teal Dot.png", "touch-guide.webp", "interface", "Touch interaction guide"),
    ("Persian Attention Test Interface.png", "attention-guide.webp", "interface", "Attention guide (intro/preparation only; contains sample UI text)"),
    ("Brainpower Checklist Timer.png", "assessment-complete.webp", "interface", "Assessment completion / preparation checklist"),
]
ANIMAL_MAP = [
    ("lion.png", "lion.webp", "moca.naming.lion.color.v1"),
    ("rhinoceros.png", "rhinoceros.webp", "moca.naming.rhinoceros.color.v1"),
    ("camel.png", "camel.webp", "moca.naming.camel.color.v1"),
]


def main() -> int:
    inventory = []
    for src_name, dst_name, category, intended in INTERFACE_MAP:
        src = os.path.join(SRC, src_name)
        dst = os.path.join(PUBLIC_INTERFACE, dst_name)
        if not os.path.exists(src):
            print(f"MISSING source {src_name}")
            continue
        info = to_webp(src, dst, quality=82, max_width=1200)
        inventory.append({
            "originalFilename": src_name, "finalFilename": dst_name, "category": category,
            "intendedUse": intended, "sourceType": "GENERATED_INTERFACE_ASSET",
            "clinicalApproved": False, "researchApproved": False, "validationStatus": "UNVALIDATED_INTERFACE",
            "storagePath": f"/moca-assets/interface/{dst_name}",
            **info, "originalBytes": os.path.getsize(src), "optimizedBytes": os.path.getsize(dst),
            "sha256": sha256(dst), "originalSha256": sha256(src),
        })
        print(f"OK {dst_name}: {info['width']}x{info['height']} -> {os.path.getsize(dst)//1024}KB")

    for src_name, dst_name, asset_id in ANIMAL_MAP:
        src = os.path.join(SRC, src_name)
        dst = os.path.join(PRIVATE_EXP, "naming", dst_name)
        if not os.path.exists(src):
            print(f"MISSING source {src_name}")
            continue
        info = normalize_animal(src, dst)
        inventory.append({
            "originalFilename": src_name, "finalFilename": dst_name, "category": "experimental-naming-stimulus",
            "intendedUse": f"Experimental naming stimulus {asset_id} (not official/clinical)",
            "sourceType": "AI_GENERATED_EXPERIMENTAL_STIMULUS", "assetId": asset_id,
            "clinicalApproved": False, "researchApproved": False, "validationStatus": "NOT_VALIDATED",
            "storagePath": f"moca-experimental/naming/{dst_name}",
            **info, "originalBytes": os.path.getsize(src), "optimizedBytes": os.path.getsize(dst),
            "sha256": sha256(dst), "originalSha256": sha256(src),
        })
        print(f"OK {asset_id} -> {dst_name} {info}")

    cube_src = os.path.join(SRC, "moca-cube.png")
    if os.path.exists(cube_src):
        cube_dst = os.path.join(PRIVATE_EXP, "visuospatial", "moca-cube.webp")
        info = to_webp(cube_src, cube_dst, quality=95)
        inventory.append({
            "originalFilename": "moca-cube.png", "finalFilename": "moca-cube.webp", "category": "experimental-visuospatial-stimulus",
            "intendedUse": "Reconstructed cube-copy reference (PNG fallback; SVG preferred)",
            "sourceType": "RECONSTRUCTED_GEOMETRIC_STIMULUS", "assetId": "moca.visuospatial.cube.v1",
            "clinicalApproved": False, "researchApproved": False, "validationStatus": "NOT_VALIDATED",
            "storagePath": "moca-experimental/visuospatial/moca-cube.webp",
            **info, "originalBytes": os.path.getsize(cube_src), "optimizedBytes": os.path.getsize(cube_dst),
            "sha256": sha256(cube_dst), "originalSha256": sha256(cube_src),
        })
        measured = measure_cube_vertices(cube_src)
        print("cube measure:", json.dumps(measured, ensure_ascii=False)[:400])
        svg_path = os.path.join(PRIVATE_EXP, "visuospatial", "moca-cube.svg")
        svg_info = None
        if measured and len(measured["corners"]) >= 8:
            try:
                svg_text, geom = build_cube_svg(measured["corners"][:8] if len(measured["corners"]) == 8 else measured["corners"], measured["imageWidth"], measured["imageHeight"])
                with open(svg_path, "w", encoding="utf-8") as f:
                    f.write(svg_text)
                svg_info = {"measuredVertices": geom, "svgBytes": os.path.getsize(svg_path), "svgSha256": sha256(svg_path)}
                print("cube svg written", svg_path)
            except Exception as exc:
                print("cube svg build failed:", exc)
        inventory.append({
            "originalFilename": "moca-cube.png (vectorized)", "finalFilename": "moca-cube.svg", "category": "experimental-visuospatial-stimulus",
            "intendedUse": "Reconstructed cube-copy reference (preferred SVG; geometry measured from supplied PNG)",
            "sourceType": "RECONSTRUCTED_GEOMETRIC_STIMULUS", "assetId": "moca.visuospatial.cube.v1",
            "clinicalApproved": False, "researchApproved": False, "validationStatus": "NOT_VALIDATED",
            "storagePath": "moca-experimental/visuospatial/moca-cube.svg",
            "width": measured["imageWidth"] if measured else None, "height": measured["imageHeight"] if measured else None,
            "optimizedWidth": measured["imageWidth"] if measured else None, "optimizedHeight": measured["imageHeight"] if measured else None,
            "originalBytes": os.path.getsize(cube_src), "optimizedBytes": os.path.getsize(svg_path) if os.path.exists(svg_path) else 0,
            "sha256": sha256(svg_path) if os.path.exists(svg_path) else None, "originalSha256": sha256(cube_src),
            "geometry": svg_info,
        })

    # unclassified leftovers are reported, never silently dropped
    classified_srcs = {m[0] for m in INTERFACE_MAP} | {m[0] for m in ANIMAL_MAP} | {"moca-cube.png"}
    all_files = sorted(os.listdir(SRC))
    for name in all_files:
        if name not in classified_srcs:
            inventory.append({
                "originalFilename": name, "finalFilename": None, "category": "unclassified",
                "intendedUse": "Not integrated (see asset-integration-report.md)", "sourceType": "GENERATED_INTERFACE_ASSET",
                "clinicalApproved": False, "researchApproved": False, "validationStatus": "NOT_VALIDATED",
                "storagePath": None, "width": None, "height": None, "optimizedWidth": None, "optimizedHeight": None,
                "originalBytes": os.path.getsize(os.path.join(SRC, name)), "optimizedBytes": 0,
                "sha256": None, "originalSha256": sha256(os.path.join(SRC, name)),
            })

    out = os.path.join(ROOT, "docs", "moca", "asset-inventory.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(inventory, f, ensure_ascii=False, indent=1)
    print(f"inventory written: {out} ({len(inventory)} rows)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
