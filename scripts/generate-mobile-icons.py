#!/usr/bin/env python3
"""Generate crisp, anti-aliased SentinelWin PNG icons for iOS, Android, and PWA."""
import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else hi if v > hi else v


def sd_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    denom = bax * bax + bay * bay
    h = 0.0 if denom == 0 else clamp((pax * bax + pay * bay) / denom, 0.0, 1.0)
    dx, dy = pax - bax * h, pay - bay * h
    return math.hypot(dx, dy)


def point_in_poly(px: float, py: float, pts) -> bool:
    inside = False
    n = len(pts)
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def sd_rounded_box(px: float, py: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    qx = abs(px - cx) - hw + r
    qy = abs(py - cy) - hh + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def blend(bg, fg, alpha: float):
    a = clamp(alpha)
    return (
        bg[0] * (1.0 - a) + fg[0] * a,
        bg[1] * (1.0 - a) + fg[1] * a,
        bg[2] * (1.0 - a) + fg[2] * a,
    )


def build_shield_polygon(scale: float):
    # Normalized coordinates centered at (0.5, 0.5)
    raw = [
        (0.50, 0.16),
        (0.77, 0.265),
        (0.77, 0.48),
        (0.755, 0.56),
        (0.72, 0.64),
        (0.665, 0.715),
        (0.59, 0.785),
        (0.50, 0.84),
        (0.41, 0.785),
        (0.335, 0.715),
        (0.28, 0.64),
        (0.245, 0.56),
        (0.23, 0.48),
        (0.23, 0.265),
    ]
    return [(0.5 + (x - 0.5) * scale, 0.5 + (y - 0.5) * scale) for (x, y) in raw]


def build_wave_segments(scale: float):
    pts = [
        (0.325, 0.51),
        (0.405, 0.51),
        (0.448, 0.405),
        (0.518, 0.605),
        (0.565, 0.475),
        (0.598, 0.51),
        (0.675, 0.51),
    ]
    scaled = [(0.5 + (x - 0.5) * scale, 0.5 + (y - 0.5) * scale) for (x, y) in pts]
    return list(zip(scaled[:-1], scaled[1:]))


def write_png_rgb(filepath: str, size: int, raw_rgb: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    stride = size * 3
    filtered = bytearray()
    for y in range(size):
        filtered.append(0)
        start = y * stride
        filtered.extend(raw_rgb[start : start + stride])

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(filtered), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    with open(filepath, "wb") as f:
        f.write(png)


def render_icon(size: int, maskable: bool = False) -> bytes:
    # Full-bleed dark slate background (#0B0F14) — required opaque RGB for App Store & maskable
    bg_top = (11.0, 15.0, 22.0)
    bg_bot = (15.0, 22.0, 34.0)
    accent_glow = (37.0, 99.0, 235.0)
    shield_fill = (17.0, 28.0, 46.0)
    shield_stroke = (59.0, 130.0, 246.0)
    wave_color = (96.0, 165.0, 250.0)
    border_col = (34.0, 46.0, 64.0)

    scale = 0.72 if maskable else 0.94
    shield = build_shield_polygon(scale)
    shield_edges = list(zip(shield, shield[1:] + [shield[0]]))
    wave_segs = build_wave_segments(scale)

    aa = max(1.0 / size, 0.0025)
    shield_half_w = 0.022 * scale
    wave_half_w = 0.020 * scale
    frame_half = 0.455
    frame_r = 0.175
    frame_stroke = 0.005

    buf = bytearray(size * size * 3)
    inv_s = 1.0 / size
    idx = 0

    for y in range(size):
        py = (y + 0.5) * inv_s
        t = py
        row_bg = (
            bg_top[0] * (1.0 - t) + bg_bot[0] * t,
            bg_top[1] * (1.0 - t) + bg_bot[1] * t,
            bg_top[2] * (1.0 - t) + bg_bot[2] * t,
        )
        for x in range(size):
            px = (x + 0.5) * inv_s
            col = row_bg

            # Soft centered radial blue ambient tint
            d_center = math.hypot(px - 0.5, py - 0.46)
            glow = max(0.0, 1.0 - d_center / 0.52)
            col = blend(col, accent_glow, glow * glow * 0.18)

            # Subtle inner frame line for non-maskable icons
            if not maskable:
                d_box = abs(sd_rounded_box(px, py, 0.5, 0.5, frame_half, frame_half, frame_r))
                frame_alpha = clamp(1.0 - (d_box - frame_stroke) / aa)
                if frame_alpha > 0.0:
                    col = blend(col, border_col, frame_alpha * 0.75)

            # Shield distance
            min_shield = 1e9
            for (ax, ay), (bx, by) in shield_edges:
                d = sd_segment(px, py, ax, ay, bx, by)
                if d < min_shield:
                    min_shield = d

            inside = point_in_poly(px, py, shield)
            if inside:
                fill_alpha = clamp(0.5 + min_shield / aa)
                col = blend(col, shield_fill, fill_alpha * 0.96)
                # Subtle inner top highlight inside shield
                top_glow = clamp(1.0 - abs(py - 0.30) / 0.36) * 0.14
                col = blend(col, (59.0, 130.0, 246.0), top_glow)

            # Shield stroke
            stroke_alpha = clamp(1.0 - (min_shield - shield_half_w) / aa)
            if stroke_alpha > 0.0:
                col = blend(col, shield_stroke, stroke_alpha)

            # Waveform stroke
            min_wave = 1e9
            for (ax, ay), (bx, by) in wave_segs:
                d = sd_segment(px, py, ax, ay, bx, by)
                if d < min_wave:
                    min_wave = d
            wave_alpha = clamp(1.0 - (min_wave - wave_half_w) / aa)
            if wave_alpha > 0.0:
                col = blend(col, wave_color, wave_alpha)

            buf[idx] = int(clamp(col[0], 0.0, 255.0))
            buf[idx + 1] = int(clamp(col[1], 0.0, 255.0))
            buf[idx + 2] = int(clamp(col[2], 0.0, 255.0))
            idx += 3

    return bytes(buf)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    specs = [
        ("pwa-192x192.png", 192, False),
        ("pwa-512x512.png", 512, False),
        ("pwa-maskable-512x512.png", 512, True),
        ("apple-touch-icon.png", 180, False),
        ("app-icon-1024.png", 1024, False),
    ]
    for name, size, maskable in specs:
        out = os.path.join(OUT_DIR, name)
        rgb = render_icon(size, maskable=maskable)
        write_png_rgb(out, size, rgb)
        print(f"Generated {name} ({size}x{size}, maskable={maskable}, {os.path.getsize(out)} bytes)")


if __name__ == "__main__":
    main()
