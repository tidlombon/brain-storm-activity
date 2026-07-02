import asyncio
import json
import logging
from typing import Dict, List, Set

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ActivityState:
    """In-memory state for the single live 'brainstorm' session (admin-controlled slides)."""

    def __init__(self):
        self.current_page: int = 1
        self.page2_words: List[str] = []
        self.page3_ideas: List[str] = []
        self.votes: Dict[str, int] = {}
        self.voter_choice: Dict[str, str] = {}
        self.participant_ids: Set[str] = set()
        self.admin_sockets: Set[WebSocket] = set()
        self.user_sockets: Set[WebSocket] = set()

    def reset(self):
        self.current_page = 1
        self.page2_words.clear()
        self.page3_ideas.clear()
        self.votes.clear()
        self.voter_choice.clear()

    @staticmethod
    def _word_cloud(words: List[str]) -> List[dict]:
        counts: Dict[str, int] = {}
        for raw in words:
            key = raw.strip()
            if not key:
                continue
            counts[key] = counts.get(key, 0) + 1
        items = [{"text": text, "value": value} for text, value in counts.items()]
        items.sort(key=lambda x: -x["value"])
        return items[:60]

    def ranking(self) -> List[dict]:
        seen: List[str] = []
        for idea in self.page3_ideas:
            idea = idea.strip()
            if idea and idea not in seen:
                seen.append(idea)
        results = [{"text": idea, "votes": self.votes.get(idea, 0)} for idea in seen]
        results.sort(key=lambda x: -x["votes"])
        return results

    def snapshot(self) -> dict:
        return {
            "type": "state",
            "current_page": self.current_page,
            "participant_count": len(self.participant_ids),
            "page2_cloud": self._word_cloud(self.page2_words),
            "page3_cloud": self._word_cloud(self.page3_ideas),
            "ranking": self.ranking(),
        }


state = ActivityState()
lock = asyncio.Lock()


async def broadcast():
    payload = json.dumps(state.snapshot(), ensure_ascii=False)
    dead: List[WebSocket] = []
    for ws in list(state.admin_sockets) + list(state.user_sockets):
        try:
            await ws.send_text(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        state.admin_sockets.discard(ws)
        state.user_sockets.discard(ws)
