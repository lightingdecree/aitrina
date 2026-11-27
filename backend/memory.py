"""
memory.py — Shared in-memory store for CareerPilot.
Single-process store (replace with Redis for multi-worker production).
"""

from __future__ import annotations
from typing import Any, Dict, List, Optional
from datetime import datetime
import threading

_lock = threading.Lock()

# ─────────────────────────────────────────────
#  Default / empty shapes
# ─────────────────────────────────────────────
_DEFAULT_PROFILE: Dict[str, Any] = {
    "name": "",
    "email": "",
    "skills": [],
    "education": [],
    "experience": [],
    "projects": [],
    "github_username": "",
    "github_repos": [],
    "resume_text": "",
    "uploaded_at": None,
}

_DEFAULT_STATE: Dict[str, Any] = {
    "profile": dict(_DEFAULT_PROFILE),
    "matched_jobs": [],       # List[JobMatch]
    "gaps": [],               # List[GapItem]
    "roadmap": [],            # List[WeekItem]
    "micro_project": None,    # MicroProject | None
    "interview_history": [],  # List[InterviewSession]
    "kanban": {
        "wishlist": [],
        "applied": [],
        "interview": [],
        "offer": [],
        "rejected": [],
    },
    "approval_queue": [],     # List[ApprovalItem]
    "scout_running": False,
    "last_updated": None,
}

# Single global store
_store: Dict[str, Any] = {k: (v.copy() if isinstance(v, dict) else v) for k, v in _DEFAULT_STATE.items()}


# ─────────────────────────────────────────────
#  Read helpers
# ─────────────────────────────────────────────
def get_profile() -> Dict[str, Any]:
    with _lock:
        return dict(_store["profile"])


def get_matched_jobs() -> List[Dict[str, Any]]:
    with _lock:
        return list(_store["matched_jobs"])


def get_gaps() -> List[Dict[str, Any]]:
    with _lock:
        return list(_store["gaps"])


def get_roadmap() -> List[Dict[str, Any]]:
    with _lock:
        return list(_store["roadmap"])


def get_micro_project() -> Optional[Dict[str, Any]]:
    with _lock:
        return _store.get("micro_project")


def get_interview_history() -> List[Dict[str, Any]]:
    with _lock:
        return list(_store["interview_history"])


def get_kanban() -> Dict[str, List]:
    with _lock:
        return {col: list(items) for col, items in _store["kanban"].items()}


def get_approval_queue() -> List[Dict[str, Any]]:
    with _lock:
        return list(_store["approval_queue"])


def is_scout_running() -> bool:
    with _lock:
        return bool(_store["scout_running"])


def get_full_state() -> Dict[str, Any]:
    with _lock:
        import copy
        return copy.deepcopy(_store)


# ─────────────────────────────────────────────
#  Write helpers
# ─────────────────────────────────────────────
def set_profile(profile: Dict[str, Any]) -> None:
    with _lock:
        _store["profile"].update(profile)
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_github_repos(repos: List[Dict[str, Any]]) -> None:
    with _lock:
        _store["profile"]["github_repos"] = repos
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_matched_jobs(jobs: List[Dict[str, Any]]) -> None:
    with _lock:
        _store["matched_jobs"] = jobs
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_gaps(gaps: List[Dict[str, Any]]) -> None:
    with _lock:
        _store["gaps"] = gaps
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_roadmap(roadmap: List[Dict[str, Any]]) -> None:
    with _lock:
        _store["roadmap"] = roadmap
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_micro_project(project: Optional[Dict[str, Any]]) -> None:
    with _lock:
        _store["micro_project"] = project
        _store["last_updated"] = datetime.utcnow().isoformat()


def add_interview_session(session: Dict[str, Any]) -> None:
    with _lock:
        _store["interview_history"].append(session)
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_kanban(kanban: Dict[str, List]) -> None:
    with _lock:
        _store["kanban"] = kanban
        _store["last_updated"] = datetime.utcnow().isoformat()


def move_kanban_item(item_id: str, to_column: str) -> bool:
    """Move a Kanban card to a different column. Returns True if found."""
    valid_cols = {"wishlist", "applied", "interview", "offer", "rejected"}
    if to_column not in valid_cols:
        return False
    with _lock:
        for col, items in _store["kanban"].items():
            for item in items:
                if item.get("id") == item_id:
                    items.remove(item)
                    item["status"] = to_column
                    item["moved_at"] = datetime.utcnow().isoformat()
                    _store["kanban"][to_column].append(item)
                    _store["last_updated"] = datetime.utcnow().isoformat()
                    return True
    return False


def add_to_kanban(column: str, item: Dict[str, Any]) -> None:
    with _lock:
        _store["kanban"].setdefault(column, []).append(item)
        _store["last_updated"] = datetime.utcnow().isoformat()


def set_approval_queue(queue: List[Dict[str, Any]]) -> None:
    with _lock:
        _store["approval_queue"] = queue
        _store["last_updated"] = datetime.utcnow().isoformat()


def approve_item(item_id: str, approved: bool) -> Optional[Dict[str, Any]]:
    """Approve or reject an item in the queue. Returns the item or None."""
    with _lock:
        for item in _store["approval_queue"]:
            if item.get("id") == item_id:
                item["approved"] = approved
                item["reviewed_at"] = datetime.utcnow().isoformat()
                _store["approval_queue"].remove(item)
                return item
    return None


def set_scout_running(running: bool) -> None:
    with _lock:
        _store["scout_running"] = running
        _store["last_updated"] = datetime.utcnow().isoformat()


def reset_store() -> None:
    """Reset to empty state (useful for testing)."""
    import copy
    with _lock:
        for key, val in _DEFAULT_STATE.items():
            _store[key] = copy.deepcopy(val)
