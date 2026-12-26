"""Local HTTP bridge for the high-accuracy aligner.

Run with:
    python -m uvicorn server:app --host 127.0.0.1 --port 8765
"""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from engine import align_file, get_aligner

ROOT = Path(__file__).resolve().parents[2]
# The frontend is built by Vite into dist/ (single-file offline bundle). Only
# serve that explicit directory; never fall back to a parent directory, which
# would expose unrelated files when the service is staged outside the repo.
DIST_DIR = ROOT / "dist"
ALLOWED_ORIGINS = [
    "app://lyricmora",
    "null",
    "http://127.0.0.1:8791",
    "http://localhost:8791",
    "http://127.0.0.1:8765",
    "http://localhost:8765",
]
ALLOWED_HOSTS = {"127.0.0.1", "localhost"}
STATE = {"ready": False, "error": None, "device": None}

app = FastAPI(title="LyricMora HQ Align")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.middleware("http")
async def local_only(request, call_next):
    host = (request.headers.get("host") or "").split(":")[0].strip("[]").lower()
    if host not in ALLOWED_HOSTS:
        return JSONResponse({"error": "forbidden host"}, status_code=403)
    response = await call_next(request)
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


@app.on_event("startup")
def startup():
    try:
        aligner = get_aligner()
        STATE["ready"] = True
        STATE["device"] = aligner.device
        print("HQ aligner ready on", aligner.device, flush=True)
    except Exception as exc:  # noqa: BLE001
        STATE["error"] = str(exc)
        print("HQ aligner failed:", exc, flush=True)


@app.get("/api/ping")
def ping():
    return {"ok": STATE["ready"], "error": STATE["error"], "device": STATE["device"]}


@app.post("/api/align")
async def align(audio: UploadFile = File(...), project: str = Form(...)):
    if not STATE["ready"]:
        return JSONResponse({"error": STATE["error"] or "aligner not ready"}, status_code=503)
    data = await audio.read()
    if not data:
        return JSONResponse({"error": "empty audio"}, status_code=400)
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    path = tmp.name
    try:
        tmp.write(data)
        tmp.close()
        try:
            proj = json.loads(project)
        except json.JSONDecodeError as exc:
            return JSONResponse({"error": "bad project json: " + str(exc)}, status_code=400)
        result = await run_in_threadpool(align_file, path, proj)
        return result
    except Exception as exc:  # noqa: BLE001
        return JSONResponse({"error": str(exc)}, status_code=500)
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass


if (DIST_DIR / "index.html").is_file():
    app.mount("/", StaticFiles(directory=str(DIST_DIR), html=True), name="app")
