"""Backend API tests for AI Project Assistant."""
import io
import json
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://ado-ai-assistant.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def s():
    return requests.Session()


# ---------- Dashboard ----------
def test_dashboard_summary(s):
    r = s.get(f"{API}/dashboard/summary", timeout=30)
    assert r.status_code == 200
    d = r.json()
    assert "counts" in d and "active_sprints" in d and "recent_stories" in d
    assert d["counts"]["sprints"] >= 2
    assert d["counts"]["stories"] >= 6
    assert isinstance(d["active_sprints"], list)


# ---------- Sprints ----------
def test_list_sprints(s):
    r = s.get(f"{API}/sprints", timeout=30)
    assert r.status_code == 200
    sprints = r.json()
    assert len(sprints) >= 2
    pytest.SPRINT_ID = sprints[0]["id"]


def test_get_sprint_detail(s):
    sid = pytest.SPRINT_ID
    r = s.get(f"{API}/sprints/{sid}", timeout=30)
    assert r.status_code == 200
    d = r.json()
    assert "sprint" in d and "stories" in d and "metrics" in d and "blockers" in d
    assert "completion_pct" in d["metrics"]


# ---------- Stories ----------
def test_list_stories(s):
    r = s.get(f"{API}/stories", timeout=30)
    assert r.status_code == 200
    arr = r.json()
    assert len(arr) >= 6
    pytest.STORY_ID = arr[0]["id"]


def test_filter_priority_high(s):
    r = s.get(f"{API}/stories", params={"priority": "High"}, timeout=30)
    assert r.status_code == 200
    arr = r.json()
    assert all(x["priority"] == "High" for x in arr)
    assert len(arr) >= 1


def test_filter_status_done(s):
    r = s.get(f"{API}/stories", params={"status": "Done"}, timeout=30)
    assert r.status_code == 200
    arr = r.json()
    assert all(x["status"] == "Done" for x in arr)


def test_filter_tag_ai(s):
    r = s.get(f"{API}/stories", params={"tag": "AI"}, timeout=30)
    assert r.status_code == 200
    arr = r.json()
    assert all("AI" in x.get("tags", []) for x in arr)
    assert len(arr) >= 1


# ---------- Epics ----------
def test_list_epics(s):
    r = s.get(f"{API}/epics", timeout=30)
    assert r.status_code == 200
    epics = r.json()
    assert len(epics) >= 2


# ---------- Update story ----------
def test_patch_story(s):
    sid = pytest.STORY_ID
    payload = {"status": "In Progress", "priority": "Medium", "blocker": "TEST_blocker"}
    r = s.patch(f"{API}/stories/{sid}", json=payload, timeout=30)
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "In Progress"
    assert body["blocker"] == "TEST_blocker"

    # Verify persistence
    r2 = s.get(f"{API}/stories/{sid}", timeout=30)
    assert r2.status_code == 200
    assert r2.json()["blocker"] == "TEST_blocker"

    # Cleanup
    s.patch(f"{API}/stories/{sid}", json={"blocker": ""}, timeout=30)


# ---------- Export ----------
def test_export_json(s):
    r = s.get(f"{API}/stories/export/json", timeout=30)
    assert r.status_code == 200
    assert "attachment" in r.headers.get("content-disposition", "").lower()
    data = json.loads(r.content)
    assert isinstance(data, list)


def test_export_csv(s):
    r = s.get(f"{API}/stories/export/csv", timeout=30)
    assert r.status_code == 200
    assert "attachment" in r.headers.get("content-disposition", "").lower()
    body = r.content.decode("utf-8")
    assert "Title" in body.splitlines()[0]


# ---------- Documents ----------
SAMPLE_TXT = b"""Requirements: Build a notes app.
Users can create, edit and delete notes.
Notes must support tags and search.
The system should provide a REST API.
"""


def test_upload_txt(s):
    files = {"file": ("TEST_req.txt", io.BytesIO(SAMPLE_TXT), "text/plain")}
    r = s.post(f"{API}/documents/upload", files=files, timeout=30)
    assert r.status_code == 200
    d = r.json()
    assert d["filename"] == "TEST_req.txt"
    assert d["size"] > 0
    pytest.DOC_ID = d["id"]


def test_upload_unsupported(s):
    files = {"file": ("bad.exe", io.BytesIO(b"\x00\x01"), "application/octet-stream")}
    r = s.post(f"{API}/documents/upload", files=files, timeout=30)
    assert r.status_code == 400


def test_generate_stories_llm(s):
    doc_id = pytest.DOC_ID
    r = s.post(f"{API}/documents/{doc_id}/generate-stories", timeout=120)
    assert r.status_code == 200, f"Body: {r.text[:500]}"
    d = r.json()
    assert d["document_id"] == doc_id
    assert d["stories_created"] >= 1
    assert d["epics_created"] >= 1


def test_delete_document_cascades(s):
    doc_id = pytest.DOC_ID
    r = s.delete(f"{API}/documents/{doc_id}", timeout=30)
    assert r.status_code == 200
    # Verify cascade
    r2 = s.get(f"{API}/stories", params={"document_id": doc_id}, timeout=30)
    assert r2.status_code == 200
    assert len(r2.json()) == 0


# ---------- Chat ----------
def test_chat_response(s):
    r = s.post(f"{API}/chat", json={"message": "How many sprints exist and what are their goals?"}, timeout=120)
    assert r.status_code == 200, f"Body: {r.text[:500]}"
    d = r.json()
    assert "session_id" in d
    assert d["assistant_message"]["content"]
    pytest.SESSION_ID = d["session_id"]


def test_chat_sessions(s):
    r = s.get(f"{API}/chat/sessions", timeout=30)
    assert r.status_code == 200
    arr = r.json()
    assert any(x["session_id"] == pytest.SESSION_ID for x in arr)


def test_chat_session_messages(s):
    sid = pytest.SESSION_ID
    r = s.get(f"{API}/chat/sessions/{sid}/messages", timeout=30)
    assert r.status_code == 200
    msgs = r.json()
    assert len(msgs) >= 2
