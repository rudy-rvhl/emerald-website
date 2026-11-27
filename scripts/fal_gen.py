#!/usr/bin/env python3
"""Minimal Fal.ai queue client for the Emerald Buildings film (stands in for media-gen's generate.py).

  python3 scripts/fal_gen.py image --model fal-ai/nano-banana-pro --prompt "..." --out film/keyframes/k0.png [--ref img.png ...]
  python3 scripts/fal_gen.py video --model fal-ai/kling-video/o1/image-to-video --start k0.png --end k1.png --prompt "..." --out film/clips/01.mp4 [--duration 5]

Auth: the request carries `Authorization: Key $FAL_KEY` (in this cloud session the network proxy injects the saved key).
Input images are sent inline as data URIs, so no separate upload step is needed.
"""
import argparse, base64, json, mimetypes, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone

QUEUE = "https://queue.fal.run"
KEY = os.environ.get("FAL_KEY", "proxy-injected")


def call(url, payload=None, method=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method or ("POST" if data else "GET"),
                                 headers={"Authorization": f"Key {KEY}", "Content-Type": "application/json", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        sys.exit(f"HTTP {e.code} from {url}: {body[:800]}")


def data_uri(path):
    mime = mimetypes.guess_type(path)[0] or "image/png"
    return f"data:{mime};base64,{base64.b64encode(open(path, 'rb').read()).decode()}"


def run(model, args, log):
    sub = call(f"{QUEUE}/{model}", args)
    rid = sub["request_id"]
    print(f"[fal] {model} queued {rid}", flush=True)
    t0 = time.time()
    while True:
        st = call(sub["status_url"])
        if st.get("status") == "COMPLETED":
            break
        if st.get("status") not in ("IN_QUEUE", "IN_PROGRESS"):
            sys.exit(f"[fal] unexpected status: {st}")
        if time.time() - t0 > 1800:
            sys.exit("[fal] timed out after 30 min")
        time.sleep(4)
    res = call(sub["response_url"])
    print(f"[fal] done in {time.time() - t0:.0f}s", flush=True)
    log.update(request_id=rid, seconds=round(time.time() - t0))
    return res


def download(url, out):
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    with urllib.request.urlopen(url, timeout=300) as r, open(out, "wb") as f:
        f.write(r.read())
    print(f"[fal] saved {out}", flush=True)


def append_log(entry):
    path = os.path.join(os.path.dirname(__file__), "..", "film", "generation-log.jsonl")
    with open(path, "a") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=["image", "video"])
    ap.add_argument("--model", required=True)
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--ref", action="append", default=[], help="reference image(s) for the edit model")
    ap.add_argument("--start"); ap.add_argument("--end")
    ap.add_argument("--duration", default="5")
    ap.add_argument("--aspect-ratio", default="16:9")
    ap.add_argument("--resolution", default="2K")
    ap.add_argument("--extra", default="{}", help="extra JSON arguments merged into the request")
    ap.add_argument("--start-field", default="start_image_url", help="kling o1: start_image_url · veo3.1: first_frame_url")
    ap.add_argument("--end-field", default="end_image_url", help="kling o1: end_image_url · veo3.1: last_frame_url")
    a = ap.parse_args()

    log = {"time": datetime.now(timezone.utc).isoformat(), "kind": a.kind, "model": a.model, "prompt": a.prompt, "out": a.out}
    if a.kind == "image":
        args = {"prompt": a.prompt, "num_images": 1, "aspect_ratio": a.aspect_ratio, "resolution": a.resolution, "output_format": "png"}
        if a.ref:
            args["image_urls"] = [data_uri(p) for p in a.ref]
            log["refs"] = a.ref
        args.update(json.loads(a.extra))
        res = run(a.model, args, log)
        download(res["images"][0]["url"], a.out)
    else:
        args = {"prompt": a.prompt, "duration": a.duration}
        args.update(json.loads(a.extra))
        if a.start:
            args[a.start_field] = data_uri(a.start); log["start"] = a.start
        if a.end:
            args[a.end_field] = data_uri(a.end); log["end"] = a.end
        res = run(a.model, args, log)
        video = res.get("video") or (res.get("videos") or [{}])[0]
        download(video["url"], a.out)
    append_log(log)
    print(json.dumps({"path": a.out}))


if __name__ == "__main__":
    main()
