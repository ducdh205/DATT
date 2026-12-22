# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless", "onnxruntime"]
# ///
"""Renders the landing hero film from still photos (Unsplash licence).

Each photo gets a depth map, so a small camera move shifts near things more than far ones, plus moving
water and drifting mist. The scenes crossfade in a ring, so the film loops with no visible seam.

    uv run make_film.py                 # writes ../../public/media/{hero.mp4,hero-mobile.mp4,hero-poster.jpg}
    uv run make_film.py --preview out/  # quick 960x540 version somewhere else

Needs ffmpeg. Photos and the depth model (Depth Anything V2 Small, Apache-2.0) are cached in ~/.cache/hst-hero-film.
"""

import argparse
import subprocess
import urllib.request
from dataclasses import dataclass
from multiprocessing import get_context
from pathlib import Path

import cv2
import numpy as np

FPS = 30
SCENE_S = 3.6
FADE_S = 0.7
STEP_S = SCENE_S - FADE_S
CACHE = Path.home() / ".cache" / "hst-hero-film"
MODEL_URL = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx"


@dataclass(frozen=True)
class Scene:
    name: str
    photo: str
    crop_y: float  # which part of a tall photo to keep: 0 = top, 1 = bottom
    move: tuple[float, float]  # camera travel across the scene, share of the width
    zoom: tuple[float, float]  # start and end zoom
    horizon: float | None = None  # where the water starts (share of the height)
    water_end: float = 1.0
    mist: float = 0.0


SCENES = [
    Scene("ha-long", "photo-1528127269322-539801943592", 0.45, (0.052, -0.010), (1.09, 1.18), horizon=0.46),
    Scene("ha-giang", "photo-1728613902676-1d8b4e10eee5", 0.5, (-0.058, 0.0), (1.10, 1.17), mist=0.30),
    Scene("ninh-binh", "photo-1557750255-c76072a7aad1", 0.5, (0.016, -0.016), (1.06, 1.24), horizon=0.785, mist=0.22),
    Scene("hoi-an", "photo-1660562925534-3f6948ac654f", 0.5, (0.056, 0.0), (1.10, 1.16), horizon=0.52, water_end=0.68),
    Scene("phu-quoc", "photo-1767553669090-6c21addbf523", 0.5, (-0.034, -0.008), (1.07, 1.17), horizon=0.545),
]
TOTAL_FRAMES = round(len(SCENES) * STEP_S * FPS)


def fetch(url: str, name: str) -> Path:
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(".part")
        urllib.request.urlretrieve(url, part)
        part.rename(path)
    return path


def load_photo(scene: Scene, w: int, h: int) -> np.ndarray:
    url = f"https://images.unsplash.com/{scene.photo}?w=2560&q=90&fm=jpg&fit=max"
    img = cv2.imread(str(fetch(url, f"{scene.name}.jpg")))
    ih, iw = img.shape[:2]
    ch = min(ih, round(iw * h / w))
    top = round((ih - ch) * scene.crop_y)
    img = img[top : top + ch]
    return cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def depth_of(img: np.ndarray) -> np.ndarray:
    """Relative nearness, 0 = far, 1 = near, softened so the warp has no torn edges."""
    import onnxruntime as ort

    session = ort.InferenceSession(str(fetch(MODEL_URL, "depth.onnx")), providers=["CPUExecutionProvider"])
    small = cv2.cvtColor(cv2.resize(img, (770, 434), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    small = (small - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = small.transpose(2, 0, 1)[None].astype(np.float32)
    d = session.run(None, {session.get_inputs()[0].name: x})[0].squeeze()
    lo, hi = np.percentile(d, [1, 99])
    d = np.clip((d - lo) / (hi - lo), 0, 1).astype(np.float32)
    h, w = img.shape[:2]
    d = cv2.resize(d, (w, h), interpolation=cv2.INTER_CUBIC)
    k = max(3, w // 160) | 1
    return cv2.GaussianBlur(cv2.dilate(d, np.ones((k, k), np.uint8)), (0, 0), w / 220)


def water_mask(scene: Scene, img: np.ndarray) -> np.ndarray:
    """Water only: below the horizon, without boats, trees or other dark or sharp-edged things."""
    h, w = img.shape[:2]
    if scene.horizon is None:
        return np.zeros((h, w), np.float32)
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    band = np.clip((y - scene.horizon) / 0.03, 0, 1) * np.clip((scene.water_end - y) / 0.03, 0, 1)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edges = cv2.GaussianBlur(np.abs(gray - cv2.GaussianBlur(gray, (0, 0), w / 300)), (0, 0), w / 240)
    calm = 1 - np.clip((edges - 0.02) / 0.03, 0, 1)
    lit = np.clip((cv2.GaussianBlur(gray, (0, 0), w / 400) - 0.10) / 0.08, 0, 1)
    return cv2.GaussianBlur(band * calm * lit, (0, 0), w / 400).astype(np.float32)


def mist_texture(w: int, h: int, seed: int) -> np.ndarray:
    """Soft clouds, tileable from left to right so they can drift."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    for cells, weight in ((3, 0.55), (6, 0.3), (12, 0.15)):
        grid = rng.random((cells + 2, cells), dtype=np.float32)
        grid = np.concatenate([grid, grid, grid], axis=1)
        out += weight * cv2.resize(grid, (w * 3, h), interpolation=cv2.INTER_CUBIC)[:, w : 2 * w]
    return np.clip((out - 0.35) / 0.4, 0, 1)


def ease(t: float) -> float:
    """Nearly constant speed, so a scene is still moving while it fades in and out."""
    return 0.85 * t + 0.15 * (t * t * (3 - 2 * t))


_scenes: list[dict] = []
_size = (0, 0)


def prepare(args: tuple[int, int, int]) -> dict:
    i, w, h = args
    scene = SCENES[i]
    img = load_photo(scene, w, h)
    return {"scene": scene, "img": img, "depth": depth_of(img), "water": water_mask(scene, img), "mist": mist_texture(w, h, i)}


def render_scene(data: dict, t: float) -> np.ndarray:
    """One scene at `t` seconds from its start."""
    scene, img, depth = data["scene"], data["img"], data["depth"]
    h, w = img.shape[:2]
    p = ease(t / SCENE_S)
    zoom = scene.zoom[0] + (scene.zoom[1] - scene.zoom[0]) * p
    dx, dy = ((p - 0.5) * m * w for m in scene.move)

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Look up where each output pixel comes from; near things travel further than far ones.
    mx = (xx - w / 2) / zoom + w / 2
    my = (yy - h / 2) / zoom + h / 2
    sx, sy = mx, my
    for _ in range(3):
        near = cv2.remap(depth, sx, sy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        push = 1 + (p - 0.5) * 0.08 * near  # a slow push forward opens up the foreground
        sx = (mx - w / 2) / push + w / 2 + dx * (near - 0.35)
        sy = (my - h / 2) / push + h / 2 + dy * (near - 0.35)

    glint = None
    if scene.horizon is not None:
        water = cv2.remap(data["water"], sx, sy, cv2.INTER_LINEAR)
        below = np.clip(sy / h - scene.horizon, 0.004, 1)
        far = 0.35 / (below + 0.05)  # waves look closer together towards the horizon
        u = sx / w
        wave = (
            np.sin(far * 26 + u * 9 - t * 3.1)
            + 0.7 * np.sin(far * 43 - u * 21 - t * 4.3)
            + 0.5 * np.sin(far * 71 + u * 47 + t * 5.2)
        ) / 2.2
        amp = water * (0.0006 + 0.006 * below) * w
        sx = sx + amp * wave
        sy = sy + 0.45 * amp * wave
        glint = 1 + 0.07 * water * wave

    out = cv2.remap(img, sx, sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if glint is not None:
        out = out * glint[..., None]
    if scene.mist:
        drift = np.roll(data["mist"], int(t * w * 0.022), axis=1)
        height = np.clip(1 - np.abs(yy / h - 0.42) / 0.42, 0, 1)
        veil = scene.mist * drift * height * (1 - 0.8 * near)
        out = out + (np.array([0.98, 0.93, 0.88], np.float32) - out) * veil[..., None]
    return np.clip(out, 0, 1)


def grade(frame: np.ndarray) -> np.ndarray:
    """One look for all five photos: slightly cooler and calmer, darker at the edges."""
    h, w = frame.shape[:2]
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)[..., None]
    frame = gray + (frame - gray) * 0.90
    shadow = np.array([0.055, 0.020, 0.0], np.float32)  # navy, in BGR
    frame = frame + shadow * (1 - gray) ** 2
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = ((xx / w - 0.5) ** 2 + (yy / h - 0.5) ** 2) * 2
    return np.clip(frame * (1 - 0.28 * r[..., None]), 0, 1)


def render_frame(n: int) -> bytes:
    # Start once the first fade is over: frame 0, also the poster, shows the first scene alone.
    now = n / FPS + FADE_S
    total = len(SCENES) * STEP_S
    frame = np.zeros((_size[1], _size[0], 3), np.float32)
    for i, data in enumerate(_scenes):
        t = (now - i * STEP_S) % total
        if t >= SCENE_S:
            continue
        # Fading in over the scene before it; weights of the two always add up to 1.
        weight = min(1.0, t / FADE_S, (SCENE_S - t) / FADE_S)
        weight = weight * weight * (3 - 2 * weight)
        if weight > 0:
            frame += weight * render_scene(data, t)
    return (grade(frame) * 255 + 0.5).astype(np.uint8).tobytes()


def encode(src: Path, dst: Path, view: str, crf: int) -> None:
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", src, "-vf", view, "-an",
         "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", dst],
        check=True,
    )  # fmt: skip


def main() -> None:
    global _scenes, _size
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", type=Path, help="write a quick 960x540 version to this folder")
    args = parser.parse_args()
    out = args.preview or Path(__file__).resolve().parents[2] / "public" / "media"
    out.mkdir(parents=True, exist_ok=True)
    _size = (960, 540) if args.preview else (1920, 1080)
    _scenes = [prepare((i, *_size)) for i in range(len(SCENES))]

    master = CACHE / "master.mkv"
    ffmpeg = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{_size[0]}x{_size[1]}",
         "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "10", master],
        stdin=subprocess.PIPE,
    )  # fmt: skip
    cv2.setNumThreads(1)
    # Workers are forked after the scenes are ready, so they share them.
    with get_context("fork").Pool(6) as pool:
        for n, raw in enumerate(pool.imap(render_frame, range(TOTAL_FRAMES), chunksize=4)):
            if n == 0:
                poster = np.frombuffer(raw, np.uint8).reshape(_size[1], _size[0], 3)
                cv2.imwrite(str(out / "hero-poster.jpg"), poster, [cv2.IMWRITE_JPEG_QUALITY, 82])
            ffmpeg.stdin.write(raw)
    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")

    encode(master, out / "hero.mp4", "null", 26)
    # Phones get the middle of the picture at full height: as sharp as the desktop film, a third of the size.
    encode(master, out / "hero-mobile.mp4", "crop=ih*2/3:ih", 27)
    for f in sorted(out.glob("hero*")):
        print(f"{f.name}: {f.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
