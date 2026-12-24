"""Synnio FastAPI server: REST API + /ws/meeting real-time stream + static web app."""

from __future__ import annotations

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .config import settings
from .engine import MeetingEngine
from .models import (
    AddTurnRequest,
    CreateMeetingRequest,
    ResolveConflictRequest,
    UpdateIdeaRequest,
)

app = FastAPI(title="Synnoia Meeting Intelligence API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = MeetingEngine()


class AuthPayload(BaseModel):
    username: str
    password: str
    display_name: str = ""


class RenameSpeakerPayload(BaseModel):
    name: str
    role: str | None = None


class MergeSpeakersPayload(BaseModel):
    source_id: str
    target_id: str


@app.post("/api/auth/register")
def auth_register(payload: AuthPayload, response: Response):
    try:
        user = engine.auth.register_user(payload.username, payload.password, payload.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    token = engine.auth.create_session(user["id"])
    response.set_cookie("synnio_session", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 14)
    return {"user": user}


@app.post("/api/auth/login")
def auth_login(payload: AuthPayload, response: Response):
    user = engine.auth.authenticate(payload.username, payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    token = engine.auth.create_session(user["id"])
    response.set_cookie("synnio_session", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 14)
    return {"user": user}


@app.post("/api/auth/logout")
def auth_logout(request: Request, response: Response):
    engine.auth.revoke_session(request.cookies.get("synnio_session"))
    response.delete_cookie("synnio_session")
    return {"ok": True}


@app.get("/api/auth/me")
def auth_me(request: Request):
    user = engine.auth.get_user_by_token(request.cookies.get("synnio_session"))
    return {"user": user}


@app.patch("/api/speakers/{speaker_id}")
async def rename_speaker(speaker_id: str, payload: RenameSpeakerPayload):
    state = await engine.rename_speaker(speaker_id, payload.name, payload.role)
    if not state:
        raise HTTPException(status_code=404, detail="Speaker not found or invalid name")
    return {"meeting": state.model_dump()}


@app.post("/api/speakers/merge")
async def merge_speakers(payload: MergeSpeakersPayload):
    state = await engine.merge_speakers(payload.source_id, payload.target_id)
    if not state:
        raise HTTPException(status_code=404, detail="Speakers not found")
    return {"meeting": state.model_dump()}


@app.post("/api/audio/upload")
async def upload_audio(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    append: bool = Form(default=False),
    expected_speakers: int = Form(default=0),
    fallback_transcript: str = Form(default=""),
):
    raw_bytes = await file.read()
    filename = file.filename or "meeting.wav"
    suffix = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ".wav"
    final_title = title.strip() or filename.rsplit(".", 1)[0]
    try:
        result = await engine.process_audio_upload(
            final_title,
            raw_bytes,
            suffix=suffix,
            append=append,
            expected_speakers=expected_speakers if expected_speakers > 0 else None,
            fallback_transcript=fallback_transcript,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Audio processing failed: {exc}")
    return result


@app.post("/api/summary/refresh")
async def refresh_summary():
    state = await engine.refresh_ai_summary()
    return {"meeting": state.model_dump(), "llm": engine.get_system_status()["llm"]}


@app.get("/api/voiceprints")
def list_voiceprints(room_id: str = "default"):
    return {"voiceprints": engine.auth.list_voiceprints(room_id)}


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, **engine.get_system_status()}


@app.get("/api/meetings")
def list_meetings():
    return {"meetings": [m.model_dump() for m in engine.list_meetings()], "active_id": engine.active_state.id}


@app.get("/api/meeting")
def get_active_meeting():
    return {"meeting": engine.active_state.model_dump(), "system": engine.get_system_status()}


@app.post("/api/meetings")
async def create_meeting(req: CreateMeetingRequest):
    state = await engine.create_meeting(req.title, req.description)
    return {"meeting": state.model_dump()}


@app.post("/api/meetings/{meeting_id}/activate")
async def activate_meeting(meeting_id: str):
    state = await engine.load_meeting(meeting_id)
    if not state:
        raise HTTPException(status_code=404, detail="Meeting not found")
    return {"meeting": state.model_dump()}


@app.delete("/api/meetings/{meeting_id}")
def delete_meeting(meeting_id: str):
    ok = engine.delete_meeting(meeting_id)
    if not ok:
        raise HTTPException(status_code=400, detail="Cannot delete active or missing meeting")
    return {"deleted": True}


@app.post("/api/demo/load")
async def load_demo():
    state = await engine.reset_demo_meeting()
    return {"meeting": state.model_dump()}


@app.post("/api/demo/play")
async def play_demo(interval_s: float = Query(default=1.4, ge=0.3, le=6.0)):
    state = await engine.start_demo_playback(interval_s=interval_s)
    return {"meeting": state.model_dump(), "playing": True}


@app.post("/api/demo/stop")
def stop_demo():
    engine.stop_playback()
    return {"playing": False}


@app.post("/api/turns")
async def add_turn(req: AddTurnRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Turn text cannot be empty")
    state = await engine.add_turn(req)
    return {"meeting": state.model_dump()}


@app.patch("/api/conflicts/{conflict_id}")
async def resolve_conflict(conflict_id: str, req: ResolveConflictRequest):
    state = await engine.resolve_conflict(conflict_id, req)
    if not state:
        raise HTTPException(status_code=404, detail="Conflict not found")
    return {"meeting": state.model_dump()}


@app.patch("/api/ideas/{idea_id}")
async def update_idea(idea_id: str, req: UpdateIdeaRequest):
    state = await engine.update_idea(idea_id, req)
    if not state:
        raise HTTPException(status_code=404, detail="Idea not found")
    return {"meeting": state.model_dump()}


@app.post("/api/import")
async def import_transcript(
    file: UploadFile = File(...),
    title: str = Form(default=""),
):
    raw_bytes = await file.read()
    try:
        content = raw_bytes.decode("utf-8", errors="replace")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read file: {exc}")
    filename = (file.filename or "meeting.txt").lower()
    fmt = "json" if filename.endswith(".json") else ("csv" if filename.endswith(".csv") else "txt")
    final_title = title.strip() or (file.filename or "Imported Meeting").rsplit(".", 1)[0]
    try:
        state = await engine.import_transcript(final_title, content, fmt=fmt)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse transcript: {exc}")
    return {"meeting": state.model_dump()}


@app.get("/api/export/doc")
def export_doc():
    doc_html = engine.export_word_html()
    safe_id = engine.active_state.id.replace('"', "")
    filename = f"{safe_id}-notes.doc"
    return PlainTextResponse(
        content=doc_html,
        media_type="application/msword",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/export/csv")
def export_csv():
    csv_text = engine.export_csv()
    filename = f"{engine.active_state.id}-transcript.csv"
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/export/json")
def export_json():
    filename = f"{engine.active_state.id}-report.json"
    return JSONResponse(
        content=engine.active_state.model_dump(),
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.websocket("/ws/meeting")
async def ws_meeting(ws: WebSocket):
    await engine.connect(ws)
    try:
        while True:
            msg = await ws.receive()
            if msg.get("type") == "websocket.disconnect":
                break
            # Binary audio chunks are accepted gracefully when live mic is enabled.
            # When sherpa-onnx / Whisper are installed, audio can be streamed into VAD here.
            if "text" in msg and msg["text"]:
                if msg["text"] == "ping":
                    await ws.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        engine.disconnect(ws)


# Serve built React app if present
if settings.web_dist_dir.exists() and (settings.web_dist_dir / "index.html").exists():
    assets_dir = settings.web_dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = settings.web_dist_dir / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(settings.web_dist_dir / "index.html"))
