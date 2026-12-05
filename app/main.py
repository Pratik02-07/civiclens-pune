from .photos import clean_jpeg, Photo, Recheck
from fastapi.responses import Response
import json
import math
import secrets
from uuid import UUID
from pydantic import BaseModel, Field
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from . import db, gemini_service
from .pmc_routing import AREAS, CONTACT, DEPARTMENTS, ward_office

STATIC = Path(__file__).resolve().parents[1] / "static"

@asynccontextmanager
async def lifespan(app):
    db.initialize()
    yield

app = FastAPI(lifespan=lifespan)
app.mount("/static",StaticFiles(directory=STATIC),name="static")

@app.get("/")
def home():
    return FileResponse(STATIC / "index.html")

@app.get("/health")
def health():
    return {"status":"ok","models_configured":gemini_service.models()}

@app.get("/api/areas")
def areas():
    return AREAS

@app.get("/api/tickets")
def tickets():
    return db.recent()

async def read_media(upload, limits):
    mime = (upload.content_type or "").split(";")[0]
    family = mime.partition("/")[0]
    if family not in limits:
        raise HTTPException(415,"Unsupported media type.")
    maximum = limits[family] * 1024**2
    data = await upload.read(maximum+1)
    if len(data)>maximum:
        raise HTTPException(413,"File exceeds the size limit.")
    if not data:
        raise HTTPException(422,"The file is empty.")
    return data,mime

@app.post("/api/analyze")
async def analyze(media: Annotated[UploadFile,File()], audio: Annotated[UploadFile | None, File()]=None,
                  locality: Annotated[str,Form(max_length=150)]="Pune", lat: Annotated[float | None,Form(ge=-90,le=90)]=None,
                  lng: Annotated[float | None,Form(ge=-180,le=180)]=None, note: Annotated[str,Form(max_length=2000)]=""):
    if (lat is None) != (lng is None):
        raise HTTPException(422,"Supply both coordinates.")
    if lat is None:
        lat,lng = AREAS.get(locality,(None,None))
    ward = ward_office(lat, lng)
    context = dict(ward_office=ward, locality=locality,lat=lat,lng=lng,note=note)
    parts = [await read_media(media,{"image":8,"video":15})]
    if audio:
        parts.append(await read_media(audio,{"audio":5}))
    result,model = await gemini_service.analyze(parts,context)
    result.update(ward_office=ward,locality=locality,lat=lat,lng=lng,model_used=model)
    if result["is_valid_civic_issue"]:
        result.update(department_marathi=DEPARTMENTS[result["pmc_department"]],**(CONTACT if ward else {}))
        with db.connection() as conn:
            result["review_token"] = secrets.token_urlsafe(32)
            conn.execute("INSERT INTO reviews(token,payload) VALUES (?,?)",(result["review_token"],json.dumps(result)))
    return result



class Pin(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    precise: bool = False

class Publication(Pin):
    locality: str = Field(min_length=1, max_length=150)
    ticket_english: str = Field(min_length=1, max_length=16000)
    ticket_marathi: str = Field(min_length=1, max_length=16000)
    device: UUID
    confirm: int | None = None
    photo: Photo | None = None

def review(conn, token):
    row = conn.execute("SELECT * FROM reviews WHERE token=?", (token,)).fetchone()
    if row is None:
        raise HTTPException(404, "Draft expired. Analyze the evidence again.")
    return row

def nearby(conn, category, pin):
    if not pin.precise:
        return []
    rows = conn.execute("""SELECT id,ticket_code,locality,issue_category,lat,lng FROM tickets
        WHERE precise=1 AND lower(trim(issue_category))=lower(trim(?))
        AND julianday(created_at)>=julianday('now','-30 days') AND abs(lat-?)<0.001""",(category,pin.lat))
    matches = []
    for row in rows:
        meters = 111195 * math.hypot(row["lat"]-pin.lat,(row["lng"]-pin.lng)*math.cos(math.radians(pin.lat)))
        if meters <= 100:
            matches.append(dict(row, distance_m=round(meters)))
    return sorted(matches,key=lambda row:row["distance_m"])[:5]

@app.post("/api/reviews/{token}/location")
def review_location(token: str, pin: Pin):
    with db.connection() as conn:
        draft = json.loads(review(conn,token)["payload"])
        return {"ward_office":ward_office(pin.lat,pin.lng),"nearby":nearby(conn,draft["issue_category"],pin)}

@app.post("/api/reviews/{token}/publish")
def publish(token: str, edits: Publication):
    with db.connection() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = review(conn,token)
        target = row["outcome"]
        if target is None:
            draft = json.loads(row["payload"])
            if edits.confirm is not None:
                if edits.confirm not in {r["id"] for r in nearby(conn,draft["issue_category"],edits)}:
                    raise HTTPException(409,"Nearby report changed. Review the location again.")
                target = edits.confirm
            else:
                draft.update(edits.model_dump(include={"lat","lng","locality","ticket_english","ticket_marathi"}))
                target = db.insert(conn,draft)["id"]
                if edits.photo:
                    conn.execute("INSERT INTO observations(ticket,kind,request_id,jpeg) VALUES (?,?,?,?)",
                                 (target,"Original report","original",clean_jpeg(edits.photo.jpeg)))
                conn.execute("UPDATE tickets SET precise=? WHERE id=?", (edits.precise,target))
            conn.execute("INSERT OR IGNORE INTO sightings VALUES (?,?)",(target,str(edits.device)))
            conn.execute("UPDATE reviews SET outcome=?,payload='{}' WHERE token=?",(target,token))
        ticket = dict(conn.execute("SELECT * FROM tickets WHERE id=?",(target,)).fetchone())
        ward = ward_office(ticket["lat"],ticket["lng"])
        return dict(ticket,ward_office=ward,**(CONTACT if ward else {}))

@app.get("/sw.js")
def offline_worker():
    from fastapi.responses import FileResponse
    return FileResponse(STATIC / "sw.js", media_type="application/javascript",headers={"Cache-Control":"no-cache"})


@app.get("/api/tickets/{ticket_id}/observations")
def observations(ticket_id: int):
    with db.connection() as conn:
        ticket = conn.execute("SELECT ticket_code,issue_category,locality FROM tickets WHERE id=?", (ticket_id,)).fetchone()
        if ticket is None:
            raise HTTPException(404,"Report unavailable.")
        rows = conn.execute("SELECT id,kind,created_at FROM observations WHERE ticket=? ORDER BY id DESC",(ticket_id,))
        return {"ticket": dict(ticket), "photos": [dict(row) for row in rows]}

@app.get("/api/photos/{photo_id}")
def public_photo(photo_id: int):
    with db.connection() as conn:
        row = conn.execute("SELECT jpeg FROM observations WHERE id=?",(photo_id,)).fetchone()
    if row is None:
        raise HTTPException(404,"Photo unavailable.")
    return Response(row["jpeg"], media_type="image/jpeg", headers={"X-Content-Type-Options":"nosniff"})

@app.post("/api/tickets/{ticket_id}/observations")
def recheck(ticket_id: int, observation: Recheck):
    jpeg = clean_jpeg(observation.photo.jpeg)
    with db.connection() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if not conn.execute("SELECT 1 FROM tickets WHERE id=?",(ticket_id,)).fetchone():
            raise HTTPException(404,"Report unavailable.")
        conn.execute("""INSERT INTO observations(ticket,kind,request_id,jpeg) VALUES (?,?,?,?)
            ON CONFLICT(ticket,request_id) DO NOTHING""",(ticket_id,observation.kind,str(observation.request_id),jpeg))
    return {"saved":True}
