#!/usr/bin/env python3
"""Fetch the Zenithlane YouTube playlist into the site.

Writes site/videos.json (id, episode, title, duration; playlist order) and one thumbnail per video,
site/assets/videos/<id>.webp, so the page never loads anything from YouTube. main.js renders the list.
Both outputs are generated at build time and git-ignored.

  python3 tools/videos.py                 # from YouTube (needs yt-dlp and Pillow)
  python3 tools/videos.py --from-live     # copy what https://zenithlane.at serves now (fallback)

Exit code 0 on success, 1 if nothing could be fetched (the page then shows only the playlist link).
"""
import argparse
import io
import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

PLAYLIST = "PLdDxsyLXzZHs"
LIVE = "https://zenithlane.at"
SITE = pathlib.Path(__file__).resolve().parent.parent / "site"
OUT_JSON = SITE / "videos.json"
OUT_DIR = SITE / "assets" / "videos"
UA = {"User-Agent": "zenithlane-web build"}
TITLE = re.compile(r"^\s*(\d+)\s*:\s*Zenithlane\s*[-–—]\s*(.+?)\s*$")


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read()


def from_youtube() -> list[dict]:
    from yt_dlp import YoutubeDL

    opts = {"extract_flat": "in_playlist", "quiet": True, "no_warnings": True, "skip_download": True}
    with YoutubeDL(opts) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/playlist?list={PLAYLIST}", download=False)

    videos = []
    for e in info.get("entries") or []:
        # unavailable, private or deleted videos come without a duration
        if not e or not e.get("id") or not e.get("title") or not e.get("duration"):
            continue
        m = TITLE.match(e["title"])
        videos.append({
            "id": e["id"],
            "episode": int(m.group(1)) if m else None,
            "title": m.group(2) if m else e["title"],
            "duration": int(e["duration"]),
        })
    if not videos:
        raise RuntimeError("the playlist returned no videos")
    return videos


def thumbnail(video_id: str) -> bytes:
    """16:9 WebP, 640x360: maxresdefault if the video has one, else hqdefault without its letterbox bars."""
    from PIL import Image

    try:
        img = Image.open(io.BytesIO(get(f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg")))
    except urllib.error.HTTPError:
        img = Image.open(io.BytesIO(get(f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg")))
        w, h = img.size
        bar = (h - w * 9 // 16) // 2
        img = img.crop((0, bar, w, h - bar))
    img = img.convert("RGB").resize((640, 360), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=78, method=6)
    return buf.getvalue()


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from-live", action="store_true", help="copy the list and thumbnails from the live site")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    try:
        if args.from_live:
            videos = json.loads(get(f"{LIVE}/videos.json"))
            thumbs = {v["id"]: get(f"{LIVE}/assets/videos/{v['id']}.webp") for v in videos}
        else:
            videos = from_youtube()
            thumbs = {v["id"]: thumbnail(v["id"]) for v in videos}
    except Exception as exc:  # noqa: BLE001 - any failure means: no list this build
        print(f"videos: could not fetch ({exc})", file=sys.stderr)
        return 1

    for old in OUT_DIR.glob("*.webp"):
        if old.stem not in thumbs:
            old.unlink()
    for vid, data in thumbs.items():
        (OUT_DIR / f"{vid}.webp").write_bytes(data)
    OUT_JSON.write_text(json.dumps(videos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"videos: {len(videos)} written ({'live site' if args.from_live else 'YouTube'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
