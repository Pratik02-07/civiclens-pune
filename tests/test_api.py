import pytest
from fastapi.testclient import TestClient
from app.main import app

@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH",str(tmp_path / "test.db"))
    with TestClient(app) as client:
        yield client

def test_health_and_seed(client):
    assert client.get("/").status_code == 200
    assert client.get("/health").json()["models_configured"]
    assert client.get("/api/tickets").json()["counts"] == {"Critical":1,"Medium":1,"Low":1}

def test_invalid_upload(client):
    assert client.post("/api/analyze",files={"media":("file.txt",b"text","text/plain")}).status_code == 415
    assert client.get("/api/tickets").json()["total"] == 3

def test_ward_coverage_and_legacy_tickets(client):
    from app.pmc_routing import AREAS, ward_office
    assert "Baner" in ward_office(*AREAS["Baner"])
    assert ward_office(*AREAS["Wakad"]) is None
    assert ward_office(*AREAS["Hinjewadi Phase 1"]) is None
    assert ward_office(None, None) is None
    assert all("ward_office" in ticket for ticket in client.get("/api/tickets").json()["tickets"])

def test_interactions_request_and_fallback(client, monkeypatch):
    import base64
    import json
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    from threading import Thread
    from google import genai
    from app import gemini_service
    requests = []
    class Endpoint(BaseHTTPRequestHandler):
        def do_POST(self):
            requests.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            code = 404 if len(requests) == 1 else 400
            self.send_response(code)
            self.send_header("Content-Type","application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error":{"code":code,"message":"test response"}}).encode())
        def log_message(self, *args):
            pass
    with ThreadingHTTPServer(("127.0.0.1",0),Endpoint) as server:
        server_thread = Thread(target=server.serve_forever,daemon=True)
        server_thread.start()
        factory = genai.Client
        monkeypatch.setattr(gemini_service.genai,"Client",lambda **kwargs:factory(
            **kwargs,http_options={"base_url":f"http://127.0.0.1:{server.server_port}"}))
        monkeypatch.setenv("GEMINI_API_KEY","offline-test")
        monkeypatch.setenv("GEMINI_MODELS","first,second")
        try:
            response = client.post("/api/analyze",data={"locality":"Baner"},files={
                "media":("road.jpg",b"image bytes","image/jpeg"),"audio":("note.webm",b"voice bytes","audio/webm")})
        finally:
            server.shutdown()
            server_thread.join()
    assert response.status_code == 502
    assert [item["model"] for item in requests] == ["first","second"]
    body = requests[0]
    blocks = body["input"][0]["content"]
    assert [b["type"] for b in blocks] == ["text","image","audio"]
    assert base64.b64decode(blocks[2]["data"]) == b"voice bytes"
    assert "Baner" in json.loads(blocks[0]["text"])["ward_office"]
    assert "is_valid_civic_issue" in body["response_format"]["schema"]["required"]
    assert client.get("/api/tickets").json()["total"] == 3

def test_review_publish_and_confirm(client, monkeypatch):
    from uuid import uuid4
    from app import gemini_service
    async def assessment(parts, context):
        return dict(is_valid_civic_issue=True,issue_category="Pothole",severity="Critical",
                    severity_score=9,pmc_department="Road Department",ticket_english="Original",
                    ticket_marathi="मूळ",severity_reason="Deep crater",recommended_sla_hours=4), "fixture"
    monkeypatch.setattr(gemini_service,"analyze",assessment)
    def preview():
        response=client.post("/api/analyze",data={"locality":"Baner"},files={"media":("road.jpg",b"road","image/jpeg")})
        assert response.status_code==200
        return "/api/reviews/"+response.json()["review_token"]
    first=preview()
    assert client.get("/api/tickets").json()["total"]==3
    pin={"lat":18.561,"lng":73.785,"precise":True}
    edits=dict(pin,device=str(uuid4()),ticket_english="Edited",ticket_marathi="दुरुस्ती",locality="Baner")
    report=client.post(first+"/publish",json=edits).json()
    assert report["ticket_english"]=="Edited" and "Baner" in report["ward_office"]
    assert client.post(first+"/publish",json=edits).json()["id"]==report["id"]
    second=preview()
    assert not client.post(second+"/location",json=dict(pin,precise=False)).json()["nearby"]
    assert client.post(second+"/location",json=pin).json()["nearby"][0]["id"]==report["id"]
    confirm=dict(edits,confirm=report["id"],device=str(uuid4()))
    assert client.post(second+"/publish",json=dict(confirm,lat=18.6)).status_code==409
    assert client.post(second+"/publish",json=confirm).status_code==200
    assert client.post(preview()+"/publish",json=confirm).status_code==200
    feed=client.get("/api/tickets").json()
    assert feed["total"]==4 and feed["tickets"][0]["sightings"]==2

def test_public_photo_history(client):
    import base64
    from io import BytesIO
    from uuid import uuid4
    from PIL import Image

    buf = BytesIO()
    im = Image.new("RGB",(10,10),"blue")
    exif = Image.Exif()
    exif[315] = "private name"
    im.save(buf,"JPEG",exif=exif)
    photo = {"consent":True,"jpeg":base64.b64encode(buf.getvalue()).decode()}
    ticket = client.get("/api/tickets").json()["tickets"][0]["id"]
    url = f"/api/tickets/{ticket}/observations"
    assert client.get(url).json()["photos"] == []
    body = {"kind":"Looks fixed","request_id":str(uuid4()),"photo":photo}
    assert client.post(url,json={**body,"photo":{**photo,"consent":False}}).status_code==422
    assert client.post(url,json={**body,"photo":{**photo,"jpeg":"abcd"}}).status_code==422
    for retry in range(2):
        assert client.post(url,json=body).status_code==200
    history = client.get(url).json()["photos"]
    assert len(history)==1 and history[0]["kind"]=="Looks fixed"
    stored = client.get(f"/api/photos/{history[0]['id']}")
    assert stored.headers["content-type"]=="image/jpeg" and not Image.open(BytesIO(stored.content)).getexif()
