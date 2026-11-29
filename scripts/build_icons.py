#!/usr/bin/env python3
"""Generate crisp editorial ClipForAI PNG icons (16, 48, 128) with zero external dependencies."""

import math
import struct
import zlib
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent.parent / "extension" / "icons"

INK = (23, 22, 20, 255)
PAPER = (250, 247, 242, 255)
TERRACOTTA = (200, 90, 50, 255)
TRANSPARENT = (0, 0, 0, 0)


def write_png(path: Path, width: int, height: int, rgba: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)  # filter type 0
        raw_rows.extend(rgba[y * stride : (y + 1) * stride])

    png = bytearray(b"\x89PNG\r\n\x1a\n")
    png.extend(chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)))
    png.extend(chunk(b"IDAT", zlib.compress(bytes(raw_rows), level=9)))
    png.extend(chunk(b"IEND", b""))
    path.write_bytes(png)


def rounded_rect_sdf(px: float, py: float, half: float, radius: float) -> float:
    qx = abs(px) - (half - radius)
    qy = abs(py) - (half - radius)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - radius


def render_icon(size: int) -> bytes:
    """Render an ink rounded square with a crisp paper page & terracotta corner bookmark."""
    buf = bytearray(size * size * 4)
    # 2x2 supersampling for smooth edges
    samples = (-0.25, 0.25)
    for y in range(size):
        for x in range(size):
            r_acc = g_acc = b_acc = a_acc = 0.0
            for sy in samples:
                for sx in samples:
                    u = ((x + 0.5 + sx) / size) * 2.0 - 1.0  # -1..1
                    v = ((y + 0.5 + sy) / size) * 2.0 - 1.0
                    bg_d = rounded_rect_sdf(u, v, 0.92, 0.28)
                    if bg_d > 0:
                        col = TRANSPARENT
                    else:
                        col = INK
                        # Inner paper sheet silhouette
                        page_d = rounded_rect_sdf(u, v, 0.54, 0.12)
                        if page_d <= 0:
                            col = PAPER
                            # Terracotta clip tab on top-right corner of the paper sheet
                            if u > 0.14 and v < -0.14 and (u - v) > 0.42:
                                col = TERRACOTTA
                            # Crisp ink lines inside the page (Markdown bars)
                            elif -0.34 <= u <= 0.18 and -0.18 <= v <= -0.08:
                                col = INK
                            elif -0.34 <= u <= 0.34 and 0.04 <= v <= 0.14:
                                col = INK
                            elif -0.34 <= u <= 0.22 and 0.24 <= v <= 0.34:
                                col = TERRACOTTA
                    r_acc += col[0]
                    g_acc += col[1]
                    b_acc += col[2]
                    a_acc += col[3]
            idx = (y * size + x) * 4
            buf[idx] = int(round(r_acc / 4))
            buf[idx + 1] = int(round(g_acc / 4))
            buf[idx + 2] = int(round(b_acc / 4))
            buf[idx + 3] = int(round(a_acc / 4))
    return bytes(buf)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in (16, 48, 128):
        out = OUT_DIR / f"icon{size}.png"
        write_png(out, size, size, render_icon(size))
        print(f"Generated {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
