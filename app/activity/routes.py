import json
import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Request, WebSocket, WebSocketDisconnect
from fastapi.templating import Jinja2Templates

from app.activity.state import broadcast, lock, state

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/activity", tags=["activity"])
templates = Jinja2Templates(directory="templates")


@router.get("/admin")
async def activity_admin(request: Request):
    return templates.TemplateResponse(request, "activity_admin.html")


@router.get("")
async def activity_join(request: Request):
    return templates.TemplateResponse(request, "activity_join.html")


async def _handle_message(role: str, pid: str, msg: dict):
    msg_type = msg.get("type")
    changed = False
    async with lock:
        if role == "admin":
            if msg_type == "next":
                state.current_page = min(4, state.current_page + 1)
                changed = True
            elif msg_type == "prev":
                state.current_page = max(1, state.current_page - 1)
                changed = True
            elif msg_type == "reset":
                state.reset()
                changed = True
        else:
            if msg_type == "submit_word":
                text = str(msg.get("text", "")).strip()[:80]
                if not text:
                    return
                if state.current_page == 2:
                    state.page2_words.append(text)
                    changed = True
                elif state.current_page == 3:
                    state.page3_ideas.append(text)
                    changed = True
            elif msg_type == "vote":
                idea = str(msg.get("idea", "")).strip()
                if state.current_page != 4 or idea not in state.page3_ideas:
                    return
                previous = state.voter_choice.get(pid)
                if previous == idea:
                    return
                if previous:
                    state.votes[previous] = max(0, state.votes.get(previous, 0) - 1)
                state.votes[idea] = state.votes.get(idea, 0) + 1
                state.voter_choice[pid] = idea
                changed = True
    if changed:
        await broadcast()


@router.websocket("/ws")
async def activity_ws(websocket: WebSocket, role: str = "user", pid: Optional[str] = None):
    await websocket.accept()
    role = "admin" if role == "admin" else "user"
    pid = pid or str(uuid.uuid4())

    if role == "admin":
        state.admin_sockets.add(websocket)
    else:
        state.user_sockets.add(websocket)
        async with lock:
            state.participant_ids.add(pid)

    await websocket.send_text(json.dumps({"type": "welcome", "pid": pid}, ensure_ascii=False))
    await broadcast()

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            await _handle_message(role, pid, msg)
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("activity websocket error")
    finally:
        state.admin_sockets.discard(websocket)
        state.user_sockets.discard(websocket)
