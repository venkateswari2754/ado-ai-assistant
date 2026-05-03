from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException, Query
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import io
import csv
import json
import uuid
import logging
import re
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta

from pypdf import PdfReader
from docx import Document as DocxDocument

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="AI Project Assistant API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


# ---------- MODELS ----------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class DocumentModel(BaseModel):
    id: str
    filename: str
    size: int
    content_preview: str
    full_text: str
    uploaded_at: str
    processed: bool = False
    story_count: int = 0


class DocumentOut(BaseModel):
    id: str
    filename: str
    size: int
    content_preview: str
    uploaded_at: str
    processed: bool
    story_count: int


class Epic(BaseModel):
    id: str
    title: str
    description: str
    document_id: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class AcceptanceCriterion(BaseModel):
    given: str
    when: str
    then: str


class Story(BaseModel):
    id: str
    title: str
    role: str
    goal: str
    benefit: str
    acceptance_criteria: List[AcceptanceCriterion] = []
    story_points: int = 3
    priority: str = "Medium"   # High / Medium / Low
    tags: List[str] = []
    dependencies: List[str] = []
    epic_id: Optional[str] = None
    status: str = "To Do"  # To Do / In Progress / Done
    sprint_id: Optional[str] = None
    document_id: Optional[str] = None
    blocker: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class StoryUpdate(BaseModel):
    status: Optional[str] = None
    sprint_id: Optional[str] = None
    priority: Optional[str] = None
    story_points: Optional[int] = None
    blocker: Optional[str] = None


class Sprint(BaseModel):
    id: str
    name: str
    goal: str
    start_date: str
    end_date: str
    status: str = "Active"  # Planning / Active / Completed
    capacity_points: int = 40
    created_at: str = Field(default_factory=now_iso)


class ChatMessageIn(BaseModel):
    session_id: Optional[str] = None
    message: str


class ChatMessage(BaseModel):
    id: str
    session_id: str
    role: str  # user / assistant
    content: str
    timestamp: str


# ---------- HELPERS ----------
def extract_text_from_pdf(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    parts = []
    for page in reader.pages:
        t = page.extract_text() or ""
        parts.append(t)
    return "\n".join(parts).strip()


def extract_text_from_docx(data: bytes) -> str:
    doc = DocxDocument(io.BytesIO(data))
    return "\n".join(p.text for p in doc.paragraphs if p.text).strip()


def extract_text_from_txt(data: bytes) -> str:
    return data.decode("utf-8", errors="ignore").strip()


STORY_SYSTEM_PROMPT = """You are an AI Project Assistant integrated with Azure DevOps.
You extract Epics and User Stories from a requirement document.
Rules:
- Base output ONLY on the provided requirement document.
- Never hallucinate features or acceptance criteria.
- Use Fibonacci story points: 1, 2, 3, 5, 8, 13.
- Priority must be one of: High, Medium, Low.
- Tags must be from: Backend, Frontend, API, AI, Database, Infrastructure, Security, UX.
- Acceptance Criteria must be in GIVEN-WHEN-THEN and be testable.
- Dependencies refer to other story titles within the SAME document.

You MUST respond with a single valid JSON object and nothing else.
Schema:
{
  "epics": [{"title": "...", "description": "..."}],
  "stories": [{
    "title": "short, clear, imperative",
    "epic_title": "must match one title in epics",
    "role": "user role",
    "goal": "what they want",
    "benefit": "business value",
    "acceptance_criteria": [{"given": "...", "when": "...", "then": "..."}],
    "story_points": 3,
    "priority": "High|Medium|Low",
    "tags": ["Backend","API"],
    "dependencies": ["Other Story Title"]
  }]
}
"""


async def llm_generate_stories(doc_text: str) -> Dict[str, Any]:
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="EMERGENT_LLM_KEY not configured")
    session_id = f"story-gen-{uuid.uuid4()}"
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=STORY_SYSTEM_PROMPT,
    ).with_model("openai", "gpt-5.2")

    # Truncate if super long to stay safe
    trimmed = doc_text[:20000]
    prompt = f"Requirement Document:\n---\n{trimmed}\n---\n\nReturn JSON only."
    resp = await chat.send_message(UserMessage(text=prompt))
    raw = resp if isinstance(resp, str) else str(resp)

    # Strip code fences if any
    cleaned = raw.strip()
    m = re.search(r"\{[\s\S]*\}", cleaned)
    if not m:
        raise HTTPException(status_code=500, detail="LLM did not return JSON")
    try:
        data = json.loads(m.group(0))
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Invalid JSON from LLM: {e}")
    return data


# ---------- DOCUMENT ROUTES ----------
@api_router.post("/documents/upload", response_model=DocumentOut)
async def upload_document(file: UploadFile = File(...)):
    data = await file.read()
    name = file.filename or "document"
    lower = name.lower()
    if lower.endswith(".pdf"):
        text = extract_text_from_pdf(data)
    elif lower.endswith(".docx"):
        text = extract_text_from_docx(data)
    elif lower.endswith(".txt") or lower.endswith(".md"):
        text = extract_text_from_txt(data)
    else:
        raise HTTPException(status_code=400, detail="Only PDF, DOCX, TXT, or MD are supported")

    if not text:
        raise HTTPException(status_code=400, detail="Could not extract text from document")

    doc_id = str(uuid.uuid4())
    preview = text[:400]
    doc = {
        "id": doc_id,
        "filename": name,
        "size": len(data),
        "content_preview": preview,
        "full_text": text,
        "uploaded_at": now_iso(),
        "processed": False,
        "story_count": 0,
    }
    await db.documents.insert_one(doc)
    return DocumentOut(**{k: doc[k] for k in DocumentOut.model_fields})


@api_router.get("/documents", response_model=List[DocumentOut])
async def list_documents():
    docs = await db.documents.find({}, {"_id": 0, "full_text": 0}).sort("uploaded_at", -1).to_list(200)
    return [DocumentOut(**d) for d in docs]


@api_router.get("/documents/{doc_id}")
async def get_document(doc_id: str):
    d = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Document not found")
    return d


@api_router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str):
    await db.documents.delete_one({"id": doc_id})
    await db.epics.delete_many({"document_id": doc_id})
    await db.stories.delete_many({"document_id": doc_id})
    return {"ok": True}


@api_router.post("/documents/{doc_id}/generate-stories")
async def generate_stories(doc_id: str):
    d = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Document not found")

    result = await llm_generate_stories(d["full_text"])

    # Create epics
    epic_title_to_id: Dict[str, str] = {}
    for e in result.get("epics", []):
        eid = str(uuid.uuid4())
        epic_doc = {
            "id": eid,
            "title": e.get("title", "Untitled Epic"),
            "description": e.get("description", ""),
            "document_id": doc_id,
            "created_at": now_iso(),
        }
        await db.epics.insert_one(epic_doc)
        epic_title_to_id[epic_doc["title"]] = eid

    # Create stories
    created_stories = []
    title_to_id: Dict[str, str] = {}
    raw_stories = result.get("stories", [])

    # First pass: assign ids
    for s in raw_stories:
        sid = str(uuid.uuid4())
        s["_id"] = sid
        title_to_id[s.get("title", "")] = sid

    for s in raw_stories:
        sid = s["_id"]
        story_doc = {
            "id": sid,
            "title": s.get("title", "Untitled Story"),
            "role": s.get("role", "user"),
            "goal": s.get("goal", ""),
            "benefit": s.get("benefit", ""),
            "acceptance_criteria": s.get("acceptance_criteria", []),
            "story_points": int(s.get("story_points", 3)) if str(s.get("story_points", 3)).isdigit() else 3,
            "priority": s.get("priority", "Medium"),
            "tags": s.get("tags", []) or [],
            "dependencies": [title_to_id[t] for t in (s.get("dependencies") or []) if t in title_to_id],
            "epic_id": epic_title_to_id.get(s.get("epic_title", ""), None),
            "status": "To Do",
            "sprint_id": None,
            "document_id": doc_id,
            "blocker": None,
            "created_at": now_iso(),
        }
        await db.stories.insert_one(story_doc)
        story_doc.pop("_id", None)
        created_stories.append(story_doc)

    await db.documents.update_one(
        {"id": doc_id},
        {"$set": {"processed": True, "story_count": len(created_stories)}},
    )

    return {
        "document_id": doc_id,
        "epics_created": len(epic_title_to_id),
        "stories_created": len(created_stories),
        "stories": created_stories,
    }


# ---------- EPIC / STORY ROUTES ----------
@api_router.get("/epics")
async def list_epics():
    epics = await db.epics.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return epics


@api_router.get("/stories")
async def list_stories(
    priority: Optional[str] = None,
    tag: Optional[str] = None,
    status: Optional[str] = None,
    epic_id: Optional[str] = None,
    sprint_id: Optional[str] = None,
    document_id: Optional[str] = None,
):
    q: Dict[str, Any] = {}
    if priority:
        q["priority"] = priority
    if tag:
        q["tags"] = tag
    if status:
        q["status"] = status
    if epic_id:
        q["epic_id"] = epic_id
    if sprint_id is not None:
        q["sprint_id"] = sprint_id if sprint_id != "backlog" else None
    if document_id:
        q["document_id"] = document_id
    stories = await db.stories.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return stories


@api_router.get("/stories/{story_id}")
async def get_story(story_id: str):
    s = await db.stories.find_one({"id": story_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Story not found")
    return s


@api_router.patch("/stories/{story_id}")
async def update_story(story_id: str, patch: StoryUpdate):
    update = {k: v for k, v in patch.model_dump().items() if v is not None}
    if not update:
        return {"ok": True}
    res = await db.stories.update_one({"id": story_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "Story not found")
    s = await db.stories.find_one({"id": story_id}, {"_id": 0})
    return s


@api_router.get("/stories/export/{fmt}")
async def export_stories(fmt: str, sprint_id: Optional[str] = None, document_id: Optional[str] = None):
    q: Dict[str, Any] = {}
    if sprint_id:
        q["sprint_id"] = sprint_id
    if document_id:
        q["document_id"] = document_id
    stories = await db.stories.find(q, {"_id": 0}).to_list(2000)

    if fmt == "json":
        buf = io.BytesIO(json.dumps(stories, indent=2).encode("utf-8"))
        return StreamingResponse(
            buf,
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=stories.json"},
        )
    elif fmt == "csv":
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(
            ["ID", "Title", "Role", "Goal", "Benefit", "Priority", "Story Points", "Tags", "Status", "Epic ID", "Sprint ID", "Acceptance Criteria"]
        )
        for s in stories:
            ac_joined = " | ".join(
                f"GIVEN {a.get('given','')} WHEN {a.get('when','')} THEN {a.get('then','')}"
                for a in s.get("acceptance_criteria", [])
            )
            writer.writerow(
                [
                    s.get("id"),
                    s.get("title"),
                    s.get("role"),
                    s.get("goal"),
                    s.get("benefit"),
                    s.get("priority"),
                    s.get("story_points"),
                    ",".join(s.get("tags", []) or []),
                    s.get("status"),
                    s.get("epic_id"),
                    s.get("sprint_id"),
                    ac_joined,
                ]
            )
        out.seek(0)
        return StreamingResponse(
            io.BytesIO(out.read().encode("utf-8")),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=stories.csv"},
        )
    else:
        raise HTTPException(400, "Unsupported format. Use json or csv.")


# ---------- SPRINT ROUTES ----------
@api_router.post("/sprints")
async def create_sprint(sprint: Sprint):
    doc = sprint.model_dump()
    await db.sprints.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/sprints")
async def list_sprints():
    sprints = await db.sprints.find({}, {"_id": 0}).sort("start_date", -1).to_list(200)
    return sprints


@api_router.get("/sprints/{sprint_id}")
async def get_sprint(sprint_id: str):
    sp = await db.sprints.find_one({"id": sprint_id}, {"_id": 0})
    if not sp:
        raise HTTPException(404, "Sprint not found")
    stories = await db.stories.find({"sprint_id": sprint_id}, {"_id": 0}).to_list(1000)

    total_points = sum(int(s.get("story_points", 0)) for s in stories)
    done_points = sum(int(s.get("story_points", 0)) for s in stories if s.get("status") == "Done")
    in_progress_points = sum(int(s.get("story_points", 0)) for s in stories if s.get("status") == "In Progress")
    todo_points = sum(int(s.get("story_points", 0)) for s in stories if s.get("status") == "To Do")
    blockers = [s for s in stories if s.get("blocker")]

    return {
        "sprint": sp,
        "stories": stories,
        "metrics": {
            "total_points": total_points,
            "done_points": done_points,
            "in_progress_points": in_progress_points,
            "todo_points": todo_points,
            "completion_pct": round(done_points / total_points * 100) if total_points else 0,
            "story_count": len(stories),
            "blocker_count": len(blockers),
        },
        "blockers": blockers,
    }


# ---------- CHAT ROUTES ----------
async def build_context() -> str:
    docs = await db.documents.find({}, {"_id": 0, "full_text": 0}).to_list(50)
    epics = await db.epics.find({}, {"_id": 0}).to_list(200)
    stories = await db.stories.find({}, {"_id": 0}).to_list(500)
    sprints = await db.sprints.find({}, {"_id": 0}).to_list(50)

    lines = []
    lines.append("### REQUIREMENTS (Documents)")
    for d in docs:
        lines.append(f"- {d['filename']} (uploaded {d['uploaded_at'][:10]}): {d['content_preview'][:200]}")

    lines.append("\n### EPICS")
    for e in epics:
        lines.append(f"- [{e['id'][:8]}] {e['title']} — {e['description']}")

    lines.append("\n### USER STORIES")
    for s in stories:
        ac = "; ".join(
            f"G: {a.get('given','')} / W: {a.get('when','')} / T: {a.get('then','')}"
            for a in s.get("acceptance_criteria", [])[:3]
        )
        lines.append(
            f"- [{s['id'][:8]}] {s['title']} | Priority: {s['priority']} | Points: {s['story_points']} | "
            f"Tags: {','.join(s.get('tags',[]))} | Status: {s['status']} | Sprint: {s.get('sprint_id')} | AC: {ac}"
        )

    lines.append("\n### SPRINTS")
    for sp in sprints:
        lines.append(f"- [{sp['id'][:8]}] {sp['name']}: goal='{sp['goal']}' ({sp['start_date'][:10]} → {sp['end_date'][:10]}) status={sp['status']}")

    return "\n".join(lines)


CHAT_SYSTEM_PROMPT = """You are an AI Project Assistant integrated with Azure DevOps.
Responsibilities: Requirement Analysis, User Story Creation, Sprint Planning Assistance, Query Resolution.

RULES:
- Answer ONLY using the provided project context below. Never hallucinate.
- If data is missing, reply exactly: "Insufficient data provided."
- Respond in clean structured markdown (headers, bullets, tables when needed).
- Be precise, actionable, avoid verbosity.
- If the query is outside the available data, reply: "This information is not available in the current project context."
"""


@api_router.post("/chat")
async def chat(msg_in: ChatMessageIn):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(500, "EMERGENT_LLM_KEY not configured")

    session_id = msg_in.session_id or str(uuid.uuid4())

    # Save user message
    user_msg = {
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "role": "user",
        "content": msg_in.message,
        "timestamp": now_iso(),
    }
    await db.chat_messages.insert_one(dict(user_msg))

    context = await build_context()
    sys_prompt = f"{CHAT_SYSTEM_PROMPT}\n\n### PROJECT CONTEXT\n{context}"

    # Load prior messages in session for multi-turn
    prior = await db.chat_messages.find({"session_id": session_id}, {"_id": 0}).sort("timestamp", 1).to_list(50)

    chat_obj = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=sys_prompt,
    ).with_model("openai", "gpt-5.2")

    # Build conversational prompt: include prior exchange
    convo = []
    for m in prior[:-1]:  # exclude the one we just inserted (last one is current user msg)
        convo.append(f"{m['role'].upper()}: {m['content']}")
    convo.append(f"USER: {msg_in.message}")
    full_prompt = "\n".join(convo)

    response = await chat_obj.send_message(UserMessage(text=full_prompt))
    reply = response if isinstance(response, str) else str(response)

    asst_msg = {
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "role": "assistant",
        "content": reply,
        "timestamp": now_iso(),
    }
    await db.chat_messages.insert_one(dict(asst_msg))

    user_msg.pop("_id", None)
    asst_msg.pop("_id", None)
    return {"session_id": session_id, "user_message": user_msg, "assistant_message": asst_msg}


@api_router.get("/chat/sessions")
async def chat_sessions():
    pipeline = [
        {"$sort": {"timestamp": -1}},
        {
            "$group": {
                "_id": "$session_id",
                "last_message": {"$first": "$content"},
                "last_role": {"$first": "$role"},
                "last_timestamp": {"$first": "$timestamp"},
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"last_timestamp": -1}},
        {"$limit": 50},
    ]
    rows = await db.chat_messages.aggregate(pipeline).to_list(50)
    return [
        {
            "session_id": r["_id"],
            "last_message": r["last_message"][:120],
            "last_role": r["last_role"],
            "last_timestamp": r["last_timestamp"],
            "count": r["count"],
        }
        for r in rows
    ]


@api_router.get("/chat/sessions/{session_id}/messages")
async def get_messages(session_id: str):
    msgs = await db.chat_messages.find({"session_id": session_id}, {"_id": 0}).sort("timestamp", 1).to_list(500)
    return msgs


# ---------- DASHBOARD SUMMARY ----------
@api_router.get("/dashboard/summary")
async def dashboard_summary():
    doc_count = await db.documents.count_documents({})
    epic_count = await db.epics.count_documents({})
    story_count = await db.stories.count_documents({})
    sprint_count = await db.sprints.count_documents({})
    todo = await db.stories.count_documents({"status": "To Do"})
    in_progress = await db.stories.count_documents({"status": "In Progress"})
    done = await db.stories.count_documents({"status": "Done"})
    backlog = await db.stories.count_documents({"sprint_id": None})
    active_sprints = await db.sprints.find({"status": "Active"}, {"_id": 0}).to_list(10)

    recent_stories = await db.stories.find({}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)

    return {
        "counts": {
            "documents": doc_count,
            "epics": epic_count,
            "stories": story_count,
            "sprints": sprint_count,
            "todo": todo,
            "in_progress": in_progress,
            "done": done,
            "backlog": backlog,
        },
        "active_sprints": active_sprints,
        "recent_stories": recent_stories,
    }


# ---------- SEED DATA ----------
@api_router.post("/seed")
async def seed():
    """Populate demo data: 2 sprints + sample epics and stories if DB is empty."""
    if await db.sprints.count_documents({}) > 0:
        return {"ok": True, "message": "Already seeded"}

    # Sprints
    today = datetime.now(timezone.utc)
    sp1 = {
        "id": str(uuid.uuid4()),
        "name": "Sprint 24.01 — Foundation",
        "goal": "Ship authentication, document upload, and core story generation MVP.",
        "start_date": (today - timedelta(days=10)).isoformat(),
        "end_date": (today + timedelta(days=4)).isoformat(),
        "status": "Active",
        "capacity_points": 40,
        "created_at": now_iso(),
    }
    sp2 = {
        "id": str(uuid.uuid4()),
        "name": "Sprint 24.02 — Intelligence",
        "goal": "Chat assistant, sprint analytics, and export pipelines.",
        "start_date": (today + timedelta(days=5)).isoformat(),
        "end_date": (today + timedelta(days=19)).isoformat(),
        "status": "Planning",
        "capacity_points": 45,
        "created_at": now_iso(),
    }
    await db.sprints.insert_many([dict(sp1), dict(sp2)])

    # Epic
    epic1 = {
        "id": str(uuid.uuid4()),
        "title": "Requirements Intelligence",
        "description": "Convert raw requirement docs into structured, testable user stories.",
        "document_id": None,
        "created_at": now_iso(),
    }
    epic2 = {
        "id": str(uuid.uuid4()),
        "title": "Sprint Operations",
        "description": "Plan, track, and report sprint progress with live metrics.",
        "document_id": None,
        "created_at": now_iso(),
    }
    await db.epics.insert_many([dict(epic1), dict(epic2)])

    # Stories
    sample_stories = [
        {
            "title": "Upload PDF requirement document",
            "role": "Product Owner",
            "goal": "upload a PDF requirement document",
            "benefit": "the system can extract text and generate stories automatically",
            "acceptance_criteria": [
                {"given": "the user is on the Documents page", "when": "they upload a valid PDF", "then": "the document appears in the list with a preview"},
                {"given": "an unsupported file is uploaded", "when": "they submit", "then": "an error message is shown"},
            ],
            "story_points": 3, "priority": "High", "tags": ["Backend", "API"],
            "epic_id": epic1["id"], "status": "Done", "sprint_id": sp1["id"],
        },
        {
            "title": "AI-generate user stories from requirements",
            "role": "Business Analyst",
            "goal": "convert a requirement document into structured user stories",
            "benefit": "the team gets a ready backlog with acceptance criteria",
            "acceptance_criteria": [
                {"given": "a processed document exists", "when": "user clicks Generate", "then": "epics and stories are created with GIVEN-WHEN-THEN criteria"},
            ],
            "story_points": 8, "priority": "High", "tags": ["AI", "Backend"],
            "epic_id": epic1["id"], "status": "In Progress", "sprint_id": sp1["id"],
        },
        {
            "title": "Sprint burndown widget",
            "role": "Scrum Master",
            "goal": "see a burndown chart for the active sprint",
            "benefit": "I can identify risk of missing sprint goal early",
            "acceptance_criteria": [
                {"given": "an active sprint has committed stories", "when": "I open the sprint page", "then": "a burndown chart is displayed with done/total points"},
            ],
            "story_points": 5, "priority": "Medium", "tags": ["Frontend", "UX"],
            "epic_id": epic2["id"], "status": "To Do", "sprint_id": sp1["id"],
        },
        {
            "title": "Export backlog as CSV",
            "role": "Developer",
            "goal": "download the backlog as CSV",
            "benefit": "I can share it with stakeholders outside the tool",
            "acceptance_criteria": [
                {"given": "stories exist", "when": "user clicks Export CSV", "then": "a CSV file downloads with all story fields"},
            ],
            "story_points": 2, "priority": "Low", "tags": ["Backend", "API"],
            "epic_id": epic2["id"], "status": "To Do", "sprint_id": sp2["id"],
        },
        {
            "title": "Chat with project context",
            "role": "Product Owner",
            "goal": "ask questions about stories and sprints",
            "benefit": "I don't need to dig through the backlog manually",
            "acceptance_criteria": [
                {"given": "project data exists", "when": "I type a question", "then": "the assistant answers using only available project data"},
            ],
            "story_points": 8, "priority": "High", "tags": ["AI", "Frontend"],
            "epic_id": epic2["id"], "status": "To Do", "sprint_id": sp2["id"],
            "blocker": "Waiting on final LLM provider decision.",
        },
        {
            "title": "Role-based dashboard views",
            "role": "QA Engineer",
            "goal": "see the dashboard tailored to my role",
            "benefit": "I focus on what matters to me (test criteria, defects)",
            "acceptance_criteria": [
                {"given": "user is QA", "when": "they load dashboard", "then": "AC summaries are prioritized"},
            ],
            "story_points": 5, "priority": "Medium", "tags": ["Frontend", "UX"],
            "epic_id": epic2["id"], "status": "To Do", "sprint_id": None,
        },
    ]
    for s in sample_stories:
        doc = {
            "id": str(uuid.uuid4()),
            "role": s["role"],
            "goal": s["goal"],
            "benefit": s["benefit"],
            "title": s["title"],
            "acceptance_criteria": s["acceptance_criteria"],
            "story_points": s["story_points"],
            "priority": s["priority"],
            "tags": s["tags"],
            "dependencies": [],
            "epic_id": s["epic_id"],
            "status": s["status"],
            "sprint_id": s.get("sprint_id"),
            "document_id": None,
            "blocker": s.get("blocker"),
            "created_at": now_iso(),
        }
        await db.stories.insert_one(doc)

    return {"ok": True, "message": "Seeded sample sprints, epics, and stories."}


@api_router.get("/")
async def root():
    return {"service": "AI Project Assistant", "status": "ok"}


# ---------- REGISTER ----------
app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    # Auto-seed if DB empty
    if await db.sprints.count_documents({}) == 0:
        try:
            await seed()
            logger.info("Auto-seeded demo data on startup")
        except Exception as e:
            logger.warning(f"Auto-seed failed: {e}")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
