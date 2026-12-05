import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from uuid import uuid4
from .pmc_routing import AREAS, ward_office

FIELDS = "issue_category severity severity_score pmc_department locality lat lng ticket_english ticket_marathi severity_reason model_used".split()

@contextmanager
def connection():
    db = sqlite3.connect(os.getenv("DB_PATH","/tmp/civiclens.db"),timeout=10)
    db.row_factory = sqlite3.Row
    try:
        with db:
            yield db
    finally:
        db.close()

def insert(db, report):
    now = datetime.now(timezone.utc)
    code = f"PMC-{now.year}-{uuid4().hex[:12].upper()}"
    values = [code,now.isoformat()] + [report[k] for k in FIELDS]
    row = db.execute(f"INSERT INTO tickets (ticket_code,created_at,{','.join(FIELDS)}) VALUES ({','.join('?' for _ in values)}) RETURNING *",values).fetchone()
    return dict(row)

def initialize():
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, ticket_code TEXT UNIQUE, created_at TEXT, issue_category TEXT, severity TEXT, severity_score INTEGER, pmc_department TEXT, locality TEXT, lat REAL, lng REAL, ticket_english TEXT, ticket_marathi TEXT, severity_reason TEXT, model_used TEXT)""")
        db.execute("CREATE TABLE IF NOT EXISTS reviews(token TEXT PRIMARY KEY, payload TEXT, outcome INTEGER)")
        db.execute("CREATE TABLE IF NOT EXISTS sightings(ticket INTEGER, device TEXT, PRIMARY KEY(ticket,device))")
        db.execute("""CREATE TABLE IF NOT EXISTS observations(
            id INTEGER PRIMARY KEY, ticket INTEGER NOT NULL, kind TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            request_id TEXT NOT NULL, jpeg BLOB NOT NULL, UNIQUE(ticket,request_id))""")
        if "precise" not in {r["name"] for r in db.execute("PRAGMA table_info(tickets)")}:
            db.execute("ALTER TABLE tickets ADD COLUMN precise INTEGER DEFAULT 0")
        if db.execute("SELECT 1 FROM tickets LIMIT 1").fetchone():
            return
        for area,category,level,score,department,mr in [
            ("Hinjewadi Phase 1","Deep pothole","Critical",9,"Road Department","खोल खड्डा तातडीने दुरुस्त करावा."),
            ("Baner","Streetlight outage","Medium",5,"Electrical Department","बंद पथदिवा दुरुस्त करावा."),
            ("Shivajinagar","Garbage pileup","Low",3,"Solid Waste Management (SWM)","साचलेला कचरा हटवावा.")]:
            insert(db,dict(zip(FIELDS,[category,level,score,department,area,*AREAS[area],f"{category} in {area}. Please inspect and resolve.",mr,category,"Demo seed"])))

def recent():
    with connection() as db:
        rows = db.execute("SELECT tickets.*, (SELECT count(*) FROM sightings WHERE ticket=tickets.id) AS sightings FROM tickets ORDER BY id DESC LIMIT 50").fetchall()
        counts = dict(db.execute("SELECT severity,count(*) FROM tickets GROUP BY severity"))
        departments = db.execute("SELECT count(DISTINCT pmc_department) FROM tickets").fetchone()[0]
        return {"tickets":[dict(row, ward_office=ward_office(row["lat"], row["lng"])) for row in rows],"counts":counts,"departments_active":departments,"total":sum(counts.values())}



