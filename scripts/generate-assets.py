#!/usr/bin/env python3
"""
Deterministic Play Store, Android Adaptive & PWA Asset Generator for RackÓU.
Pure Python 3 + Pillow + stdlib (zero numpy dependency).

Inputs (read-only):
  - /home/antigravity/RackÓU_—_Identidade_visual_oficial.png (1024x803 RGBA)
  - /home/antigravity/RackOU_Icon_Pack.zip (rackou_android_background_432.png, w/ fallback)
  - rackou/app.config.json (for harmonized manifest.webmanifest)

Outputs (inside /home/antigravity/rackou/):
  - store-assets/app-icon-1024.png (1024x1024 RGB full-bleed)
  - store-assets/play-store-icon-512.png (512x512 RGB full-bleed)
  - store-assets/android-adaptive/ic_launcher_foreground.png (432x432 RGBA, r <= 132px)
  - store-assets/android-adaptive/ic_launcher_background.png (432x432 RGB full-bleed)
  - store-assets/android-adaptive/ic_launcher_monochrome.png (432x432 RGBA pure #FFFFFF, r <= 132px)
  - store-assets/android-adaptive/ic_launcher_splash_288.png (288x288 RGBA, r <= 80px)
  - store-assets/feature-graphic-1024x500.png (1024x500 RGB Play Store Feature Graphic)
  - public/brand/rackou-logo.png (1024x803 RGBA clean official logo)
  - public/brand/rackou-emblem.png (462x497 RGBA clean extracted emblem)
  - public/icons/icon-512.png, icon-maskable-512.png, icon-192.png, icon-180.png
  - public/icons/favicon-{16,32,48,64,128,256}.png
  - public/manifest.webmanifest (byte-identical to scripts/sync-config.mjs)
"""

from __future__ import annotations

import io
import json
import math
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
WORKSPACE_ROOT = PROJECT_ROOT.parent

OFFICIAL_LOGO_PATH = WORKSPACE_ROOT / "RackÓU_—_Identidade_visual_oficial.png"
ICON_PACK_ZIP_PATH = WORKSPACE_ROOT / "RackOU_Icon_Pack.zip"
APP_CONFIG_PATH = PROJECT_ROOT / "app.config.json"

STORE_ASSETS_DIR = PROJECT_ROOT / "store-assets"
ADAPTIVE_DIR = STORE_ASSETS_DIR / "android-adaptive"
PUBLIC_BRAND_DIR = PROJECT_ROOT / "public" / "brand"
PUBLIC_ICONS_DIR = PROJECT_ROOT / "public" / "icons"
MANIFEST_PATH = PROJECT_ROOT / "public" / "manifest.webmanifest"

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]


def ensure_dirs() -> None:
    for directory in (STORE_ASSETS_DIR, ADAPTIVE_DIR, PUBLIC_BRAND_DIR, PUBLIC_ICONS_DIR):
        directory.mkdir(parents=True, exist_ok=True)


def clean_logo_speckles(logo_rgba: Image.Image, alpha_floor: int = 8) -> Image.Image:
    """Remove stray low-alpha border speckles while preserving exact 1024x803 canvas."""
    cleaned = logo_rgba.copy()
    px = cleaned.load()
    w, h = cleaned.size
    for y in range(h):
        for x in range(w):
            if px[x, y][3] < alpha_floor:
                px[x, y] = (0, 0, 0, 0)
    return cleaned


def extract_clean_emblem(logo_rgba: Image.Image) -> Image.Image:
    """Extract unclipped 462x497 mini-rack emblem with zero wordmark bleed."""
    lp = logo_rgba.load()
    # Canvas covers x in [280..743] (w=464), y in [63..562] (h=500)
    emblem = Image.new("RGBA", (464, 500), (0, 0, 0, 0))
    ep = emblem.load()
    for y in range(63, 563):
        ey = y - 63
        if y <= 506:
            # 100% pure rack body (all 4 units, cables, LEDs, PWR, cyan outline)
            for x in range(280, 744):
                rgba = lp[x, y]
                if rgba[3] >= 10:
                    ep[x - 280, ey] = rgba
        elif y <= 531:
            # Symmetric bottom border + top of feet; mirror left half across x=511.5
            for x in range(280, 512):
                rgba = lp[x, y]
                if rgba[3] >= 10:
                    ep[x - 280, ey] = rgba
                    ep[(1023 - x) - 280, ey] = rgba
        else:
            # Isolated left foot (x=280..450) mirrored to right foot (x=573..743);
            # center gap (x=451..572) stays strictly transparent (blocks 'k' ascender).
            for x in range(280, 451):
                rgba = lp[x, y]
                if rgba[3] >= 10:
                    ep[x - 280, ey] = rgba
                    ep[(1023 - x) - 280, ey] = rgba
    bbox = emblem.getbbox()
    if bbox is None:
        raise RuntimeError("Failed to extract emblem: empty bounding box.")
    return emblem.crop(bbox)


def build_programmatic_background(size: int = 432) -> Image.Image:
    """Fallback navy/cyan-teal radial gradient matching rackou_android_background_432.png."""
    small_w, small_h = 108, 108
    small = Image.new("RGB", (small_w, small_h))
    px = small.load()
    for y in range(small_h):
        ny = y / (small_h - 1)
        for x in range(small_w):
            nx = x / (small_w - 1)
            # Base corner interpolation: TL #071F2D -> TR/BL #07111D -> BR #10161D
            r = 7.0 + 9.0 * (nx * ny)
            g = 31.0 * (1.0 - nx) * (1.0 - ny) + 17.0 * (nx * (1.0 - ny) + (1.0 - nx) * ny) + 22.0 * (nx * ny)
            b = 45.0 * (1.0 - nx) * (1.0 - ny) + 29.0 * (1.0 - (1.0 - nx) * (1.0 - ny))
            # Subtle upper-left cyan-teal glow centered at (0.25, 0.25)
            d = math.hypot(nx - 0.25, ny - 0.25)
            glow = max(0.0, 1.0 - d / 0.55) ** 2
            g = min(44.0, g + 14.0 * glow)
            b = min(60.0, b + 16.0 * glow)
            px[x, y] = (int(round(r)), int(round(g)), int(round(b)))
    return small.resize((size, size), Image.Resampling.BILINEAR)


def load_background_432() -> Image.Image:
    """Load rackou_android_background_432.png in memory from Icon Pack zip, or fallback."""
    if ICON_PACK_ZIP_PATH.exists():
        with zipfile.ZipFile(ICON_PACK_ZIP_PATH, "r") as zf:
            for name in zf.namelist():
                if name.endswith("rackou_android_background_432.png"):
                    raw = zf.read(name)
                    img = Image.open(io.BytesIO(raw)).convert("RGB")
                    if img.size != (432, 432):
                        img = img.resize((432, 432), Image.Resampling.LANCZOS)
                    return img
    return build_programmatic_background(432)


def measure_max_radius(img_rgba: Image.Image) -> tuple[float, int]:
    w, h = img_rgba.size
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    px = img_rgba.load()
    max_r = 0.0
    visible = 0
    for y in range(h):
        dy = y - cy
        for x in range(w):
            if px[x, y][3] > 0:
                visible += 1
                r = math.hypot(x - cx, dy)
                if r > max_r:
                    max_r = r
    return max_r, visible


def place_in_safe_circle(
    src_rgba: Image.Image,
    canvas_size: int,
    target_r: float,
    alpha_floor: int = 8,
    monochrome: bool = False,
) -> Image.Image:
    sw, sh = src_rgba.size
    src_max_r, _ = measure_max_radius(src_rgba)
    if src_max_r <= 0.0:
        raise RuntimeError("Source image has zero visible pixels.")
    scale = target_r / src_max_r
    nw = max(1, int(round(sw * scale)))
    nh = max(1, int(round(sh * scale)))
    ox = (canvas_size - nw) // 2
    oy = (canvas_size - nh) // 2

    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    if monochrome:
        alpha_l = src_rgba.getchannel("A").resize((nw, nh), Image.Resampling.LANCZOS)
        ap = alpha_l.load()
        cp = canvas.load()
        for y in range(nh):
            for x in range(nw):
                a = ap[x, y]
                if a >= alpha_floor:
                    cp[ox + x, oy + y] = (255, 255, 255, a)
    else:
        resized = src_rgba.resize((nw, nh), Image.Resampling.LANCZOS)
        rp = resized.load()
        for y in range(nh):
            for x in range(nw):
                if rp[x, y][3] < alpha_floor:
                    rp[x, y] = (0, 0, 0, 0)
        canvas.paste(resized, (ox, oy))
    return canvas


def build_monochrome_emblem(tight_rgba: Image.Image) -> Image.Image:
    """Derive high-contrast pure-white monochrome RGBA with interior luminance cutouts."""
    w, h = tight_rgba.size
    mono = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sp = tight_rgba.load()
    mp = mono.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = sp[x, y]
            if a < 10:
                continue
            max_c = max(r, g, b)
            if max_c < 40:
                out_a = 0
            elif max_c < 140:
                t = (max_c - 40) / 100.0
                out_a = int(round((85.0 + 95.0 * t) * (a / 255.0)))
            else:
                out_a = a
            if out_a >= 8:
                mp[x, y] = (255, 255, 255, min(255, out_a))
    return mono


def composite_full_bleed_icon(bg_432: Image.Image, tight_rgba: Image.Image) -> Image.Image:
    """Compose crisp 1024x1024 full-bleed app icon with zero black corners and zero baked frame."""
    bg_1024 = bg_432.resize((1024, 1024), Image.Resampling.LANCZOS).convert("RGBA")
    emb_resized = tight_rgba.resize((728, 784), Image.Resampling.LANCZOS)
    # Subtle RGB-only sharpening so pixel-art cyan outline stays sharp without alpha ringing
    rgb_sharp = emb_resized.convert("RGB").filter(
        ImageFilter.UnsharpMask(radius=1.0, percent=45, threshold=3)
    )
    alpha_ch = emb_resized.getchannel("A")
    emb_sharp = Image.merge("RGBA", (*rgb_sharp.split(), alpha_ch))
    layer = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    layer.paste(emb_sharp, (148, 120))
    return Image.alpha_composite(bg_1024, layer).convert("RGB")


def load_truetype_font(size: int) -> ImageFont.FreeTypeFont | None:
    for path in FONT_CANDIDATES:
        if Path(path).exists():
            return ImageFont.truetype(path, size=size)
    return None


def build_feature_graphic(logo_rgba: Image.Image) -> Image.Image:
    """Generate mandatory 1024x500 RGB Play Store Feature Graphic."""
    width, height = 1024, 500
    # 1. Smooth Navy/Cyan radial + vertical backdrop via 256x125 BILINEAR upscale (fast, zero black)
    gw, gh = 256, 125
    grad = Image.new("RGB", (gw, gh))
    gp = grad.load()
    for y in range(gh):
        ny = y / (gh - 1)
        for x in range(gw):
            nx = x / (gw - 1)
            d = math.hypot((nx - 0.5) * 1.45, (ny - 0.44) * 1.15)
            center_glow = max(0.0, 1.0 - d) ** 1.7
            halo = max(0.0, 1.0 - math.hypot((nx - 0.5) * 2.2, (ny - 0.43) * 1.9)) ** 2.2
            r = 4.0 + 3.0 * center_glow + 4.0 * halo
            g = 16.0 + 21.0 * center_glow + 22.0 * halo
            b = 20.0 + 32.0 * center_glow + 28.0 * halo
            gp[x, y] = (int(round(r)), int(round(g)), int(round(b)))
    canvas = grad.resize((width, height), Image.Resampling.BILINEAR).convert("RGBA")
    draw = ImageDraw.Draw(canvas, "RGBA")

    # 2. Subtle 32px cyan-navy architectural grid
    grid_color = (10, 46, 64, 150)
    for gx in range(32, width, 32):
        draw.line([(gx, 0), (gx, height - 1)], fill=grid_color, width=1)
    for gy in range(32, height, 32):
        draw.line([(0, gy), (width - 1, gy)], fill=grid_color, width=1)

    # 3. Left & right vertical 19" rack mounting rails with cage-nut perforations
    for rx0, rx1 in ((34, 62), (962, 990)):
        draw.rectangle([rx0, 26, rx1, height - 26], fill=(19, 38, 52, 235), outline=(29, 62, 82, 255), width=2)
        hole_x = (rx0 + rx1) // 2 - 3
        for hy in range(40, height - 38, 24):
            draw.rectangle([hole_x, hy, hole_x + 6, hy + 6], fill=(5, 16, 22, 255), outline=(42, 84, 108, 200))

    # 4. Left & right U-slot chassis silhouettes outside central logo safe zone
    def draw_chassis_stack(x0: int, x1: int, mirror: bool = False) -> None:
        units = [
            (74, 134, (0, 231, 252, 210), "switch"),
            (148, 228, (252, 168, 53, 210), "server"),
            (242, 322, (61, 255, 134, 200), "storage"),
            (336, 408, (0, 231, 252, 195), "pdu"),
        ]
        for y0, y1, accent, kind in units:
            draw.rounded_rectangle(
                [x0, y0, x1, y1],
                radius=4,
                fill=(10, 24, 34, 215),
                outline=(28, 66, 86, 230),
                width=2,
            )
            # Inner face line
            draw.line([(x0 + 8, y0 + 12), (x1 - 8, y0 + 12)], fill=(20, 48, 64, 190), width=1)
            # LED triplets
            led_start = x1 - 42 if mirror else x0 + 14
            for i, col in enumerate(((0, 231, 252, 235), (252, 168, 53, 235), (61, 255, 134, 220))):
                lx = led_start + i * 11
                draw.rectangle([lx, y0 + 20, lx + 6, y0 + 26], fill=col)
            # Unit detail blocks
            if kind == "switch":
                for p in range(6):
                    px0 = (x0 + 14 if mirror else x0 + 62) + p * 16
                    if px0 + 10 < x1 - 8:
                        draw.rectangle([px0, y0 + 34, px0 + 10, y0 + 46], fill=(5, 14, 20, 255), outline=(0, 231, 252, 150))
            elif kind == "server":
                for bar in range(4):
                    by = y0 + 36 + bar * 9
                    bw = 56 + (bar % 2) * 34
                    bx0 = x0 + 14 if not mirror else x1 - 14 - bw
                    draw.rectangle([bx0, by, bx0 + bw, by + 5], fill=(32, 68, 88, 200))
                bar_x = x1 - 30 if not mirror else x0 + 16
                draw.rectangle([bar_x, y0 + 36, bar_x + 14, y1 - 14], fill=accent)
            elif kind == "storage":
                for bay in range(4):
                    bx = x0 + 14 + bay * 38
                    if bx + 30 <= x1 - 12:
                        draw.rectangle([bx, y0 + 36, bx + 30, y1 - 14], fill=(15, 34, 46, 255), outline=(42, 82, 102, 200))
                        draw.rectangle([bx + 4, y0 + 42, bx + 10, y0 + 46], fill=accent)
            else:
                for out_i in range(5):
                    ox = x0 + 16 + out_i * 30
                    if ox + 18 <= x1 - 12:
                        draw.rectangle([ox, y0 + 34, ox + 18, y0 + 52], fill=(6, 15, 22, 255), outline=(252, 168, 53, 190))

        # Subtle curved cyan & amber side patch cable arcs
        cable_x = x1 - 10 if not mirror else x0 + 10
        offset = 14 if not mirror else -14
        draw.line([(cable_x, 114), (cable_x + offset, 150), (cable_x + offset, 260), (cable_x, 286)], fill=(0, 231, 252, 185), width=3)
        draw.line([(cable_x, 182), (cable_x + offset * 0.55, 210), (cable_x + offset * 0.55, 348), (cable_x, 372)], fill=(252, 168, 53, 190), width=3)

    draw_chassis_stack(76, 256, mirror=False)
    draw_chassis_stack(768, 948, mirror=True)

    # 5. Thin 6px top & bottom segmented cyan/amber tech accent bars
    for bar_y in (14, 480):
        x = 76
        idx = 0
        while x < width - 76:
            seg_w = 44 if idx % 3 != 2 else 18
            color = (0, 231, 252, 215) if idx % 2 == 0 else (252, 168, 53, 215)
            draw.rectangle([x, bar_y, min(width - 76, x + seg_w), bar_y + 5], fill=color)
            x += seg_w + 14
            idx += 1

    # 6. Official RackÓU Logo Hero centered in safe zone
    tight_logo_bbox = logo_rgba.getbbox()
    if tight_logo_bbox is None:
        raise RuntimeError("Official logo has empty bounding box.")
    tight_logo = logo_rgba.crop(tight_logo_bbox)
    hero_logo = tight_logo.resize((432, 340), Image.Resampling.LANCZOS)
    logo_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    logo_layer.paste(hero_logo, ((width - 432) // 2, 44))
    canvas = Image.alpha_composite(canvas, logo_layer)

    # 7. Crisp Tagline Pill (y=404..450)
    draw = ImageDraw.Draw(canvas, "RGBA")
    pill_box = [252, 404, 772, 450]
    draw.rounded_rectangle(pill_box, radius=10, fill=(5, 22, 33, 240), outline=(0, 231, 252, 255), width=2)
    draw.rectangle([268, 423, 276, 431], fill=(252, 168, 53, 255))
    draw.rectangle([748, 423, 756, 431], fill=(252, 168, 53, 255))

    font = load_truetype_font(20)
    if font is not None:
        tagline = "RACK BUILDER · DATA CENTER SIM"
        tb = draw.textbbox((0, 0), tagline, font=font)
        tw = tb[2] - tb[0]
        th = tb[3] - tb[1]
        tx = (width - tw) // 2
        ty = 404 + (46 - th) // 2 - tb[1]
        draw.text((tx, ty), tagline, font=font, fill=(236, 239, 233, 255))

    return canvas.convert("RGB")


def write_harmonized_manifest() -> None:
    app_name = "RackÓU"
    if APP_CONFIG_PATH.exists():
        cfg = json.loads(APP_CONFIG_PATH.read_text(encoding="utf-8"))
        app_name = str(cfg.get("appName", app_name))
    manifest = {
        "name": app_name,
        "short_name": app_name,
        "description": f"{app_name} — Mobile Pixel-Art Data Center & Server Rack Simulator",
        "start_url": "./",
        "scope": "./",
        "display": "standalone",
        "orientation": "portrait",
        "background_color": "#041014",
        "theme_color": "#041014",
        "icons": [
            {
                "src": "./icons/icon-192.png",
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": "./icons/icon-512.png",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": "./icons/icon-maskable-512.png",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "maskable",
            },
        ],
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def verify_all_outputs() -> None:
    """Self-verify every mathematical and visual invariant; raise on any failure."""
    print("\n[generate-assets] Running strict self-verification checks...")

    # 1. Full-bleed non-black corner & no-baked-border checks
    full_bleed_paths = [
        STORE_ASSETS_DIR / "app-icon-1024.png",
        STORE_ASSETS_DIR / "play-store-icon-512.png",
        ADAPTIVE_DIR / "ic_launcher_background.png",
        PUBLIC_ICONS_DIR / "icon-512.png",
        PUBLIC_ICONS_DIR / "icon-maskable-512.png",
        PUBLIC_ICONS_DIR / "icon-192.png",
        PUBLIC_ICONS_DIR / "icon-180.png",
        STORE_ASSETS_DIR / "feature-graphic-1024x500.png",
    ]
    for path in full_bleed_paths:
        img = Image.open(path)
        w, h = img.size
        corners = [
            img.getpixel((0, 0)),
            img.getpixel((w - 1, 0)),
            img.getpixel((0, h - 1)),
            img.getpixel((w - 1, h - 1)),
        ]
        for idx, c in enumerate(corners):
            rgb_sum = c[0] + c[1] + c[2]
            if rgb_sum < 30:
                raise AssertionError(f"{path.name} corner {idx} is near-black: {c}")
        print(f"  OK {path.relative_to(PROJECT_ROOT)} ({w}x{h} {img.mode}) corners={corners}")

    # No baked cyan border on 512 / 1024 store icons
    for path in (STORE_ASSETS_DIR / "play-store-icon-512.png", STORE_ASSETS_DIR / "app-icon-1024.png"):
        img = Image.open(path)
        w, h = img.size
        edges = [img.getpixel((0, h // 2)), img.getpixel((w - 1, h // 2)), img.getpixel((w // 2, 0)), img.getpixel((w // 2, h - 1))]
        for e in edges:
            if not (e[1] < 80 and e[2] < 90):
                raise AssertionError(f"{path.name} edge midpoint appears to have a baked border: {e}")

    # 2. Adaptive foreground safe circle <= 132.0px
    fg = Image.open(ADAPTIVE_DIR / "ic_launcher_foreground.png")
    fg_max_r, fg_vis = measure_max_radius(fg)
    assert fg.size == (432, 432) and fg.mode == "RGBA", f"Invalid fg: {fg.size} {fg.mode}"
    assert fg_vis > 10000 and fg_max_r <= 132.0, f"FG safe-zone violation: max_r={fg_max_r:.2f}, vis={fg_vis}"
    print(f"  OK ic_launcher_foreground.png max_r={fg_max_r:.2f}px (limit 132.0px), visible={fg_vis}px")

    # 3. Adaptive monochrome safe circle <= 132.0px + 100% pure #FFFFFF + interior cutouts
    mono = Image.open(ADAPTIVE_DIR / "ic_launcher_monochrome.png")
    mono_max_r, mono_vis = measure_max_radius(mono)
    assert mono.size == (432, 432) and mono.mode == "RGBA", f"Invalid mono: {mono.size} {mono.mode}"
    assert mono_vis > 10000 and mono_max_r <= 132.0, f"Mono safe-zone violation: max_r={mono_max_r:.2f}"
    mp = mono.load()
    non_white = 0
    inner_cutouts = 0
    inner_solid = 0
    for y in range(432):
        dy = y - 215.5
        for x in range(432):
            r, g, b, a = mp[x, y]
            if a > 0 and (r != 255 or g != 255 or b != 255):
                non_white += 1
            if math.hypot(x - 215.5, dy) <= 90.0:
                if a == 0:
                    inner_cutouts += 1
                elif a >= 240:
                    inner_solid += 1
    assert non_white == 0, f"Mono contains {non_white} non-white visible pixels!"
    assert inner_cutouts > 2000 and inner_solid > 1000, f"Mono cutouts/solid too low: {inner_cutouts}/{inner_solid}"
    print(
        f"  OK ic_launcher_monochrome.png max_r={mono_max_r:.2f}px, pure_white=100%, "
        f"inner_cutouts={inner_cutouts}, inner_solid={inner_solid}"
    )

    # 4. Android 12+ splash safe circle <= 80.0px
    splash = Image.open(ADAPTIVE_DIR / "ic_launcher_splash_288.png")
    sp_max_r, sp_vis = measure_max_radius(splash)
    assert splash.size == (288, 288) and splash.mode == "RGBA"
    assert sp_vis > 4000 and sp_max_r <= 80.0, f"Splash safe-zone violation: max_r={sp_max_r:.2f}"
    print(f"  OK ic_launcher_splash_288.png max_r={sp_max_r:.2f}px (limit 80.0px), visible={sp_vis}px")

    print("[generate-assets] ALL self-verification checks PASSED.")


def main() -> int:
    if not OFFICIAL_LOGO_PATH.exists():
        print(f"ERROR: Official logo not found at {OFFICIAL_LOGO_PATH}", file=sys.stderr)
        return 1

    ensure_dirs()

    raw_logo = Image.open(OFFICIAL_LOGO_PATH).convert("RGBA")
    clean_logo = clean_logo_speckles(raw_logo, alpha_floor=8)
    tight_emblem = extract_clean_emblem(raw_logo)
    mono_emblem = build_monochrome_emblem(tight_emblem)
    bg_432 = load_background_432()

    print(f"[generate-assets] Extracted spotless emblem: {tight_emblem.size} RGBA")

    # Store full-bleed icons
    app_icon_1024 = composite_full_bleed_icon(bg_432, tight_emblem)
    app_icon_1024.save(STORE_ASSETS_DIR / "app-icon-1024.png", "PNG", optimize=True)

    play_store_512 = app_icon_1024.resize((512, 512), Image.Resampling.LANCZOS)
    play_store_512.save(STORE_ASSETS_DIR / "play-store-icon-512.png", "PNG", optimize=True)

    # Android Adaptive & Splash layers
    adaptive_fg = place_in_safe_circle(tight_emblem, 432, target_r=125.0, alpha_floor=8, monochrome=False)
    adaptive_fg.save(ADAPTIVE_DIR / "ic_launcher_foreground.png", "PNG", optimize=True)

    bg_432.save(ADAPTIVE_DIR / "ic_launcher_background.png", "PNG", optimize=True)

    adaptive_mono = place_in_safe_circle(mono_emblem, 432, target_r=125.0, alpha_floor=8, monochrome=True)
    adaptive_mono.save(ADAPTIVE_DIR / "ic_launcher_monochrome.png", "PNG", optimize=True)

    splash_288 = place_in_safe_circle(tight_emblem, 288, target_r=75.0, alpha_floor=8, monochrome=False)
    splash_288.save(ADAPTIVE_DIR / "ic_launcher_splash_288.png", "PNG", optimize=True)

    # Feature Graphic 1024x500
    feature_graphic = build_feature_graphic(clean_logo)
    feature_graphic.save(STORE_ASSETS_DIR / "feature-graphic-1024x500.png", "PNG", optimize=True)

    # Public Brand assets
    clean_logo.save(PUBLIC_BRAND_DIR / "rackou-logo.png", "PNG", optimize=True)
    tight_emblem.save(PUBLIC_BRAND_DIR / "rackou-emblem.png", "PNG", optimize=True)

    # Public PWA / Web icons
    play_store_512.save(PUBLIC_ICONS_DIR / "icon-512.png", "PNG", optimize=True)

    bg_512 = bg_432.resize((512, 512), Image.Resampling.LANCZOS).convert("RGBA")
    maskable_fg = place_in_safe_circle(tight_emblem, 512, target_r=192.0, alpha_floor=8, monochrome=False)
    icon_maskable_512 = Image.alpha_composite(bg_512, maskable_fg).convert("RGB")
    icon_maskable_512.save(PUBLIC_ICONS_DIR / "icon-maskable-512.png", "PNG", optimize=True)

    app_icon_1024.resize((192, 192), Image.Resampling.LANCZOS).save(PUBLIC_ICONS_DIR / "icon-192.png", "PNG", optimize=True)
    app_icon_1024.resize((180, 180), Image.Resampling.LANCZOS).save(PUBLIC_ICONS_DIR / "icon-180.png", "PNG", optimize=True)

    for fav_size in (16, 32, 48, 64, 128, 256):
        app_icon_1024.resize((fav_size, fav_size), Image.Resampling.LANCZOS).save(
            PUBLIC_ICONS_DIR / f"favicon-{fav_size}.png", "PNG", optimize=True
        )

    # Harmonized manifest.webmanifest
    write_harmonized_manifest()

    verify_all_outputs()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
