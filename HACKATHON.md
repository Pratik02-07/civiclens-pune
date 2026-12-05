# CivicLens Pune | Hackathon submission

**One-line pitch**  
A photo shows the pothole. A rider’s Marathi voice note explains why it matters. CivicLens Pune turns both into a bilingual complaint the resident can review, share, and file.

**Problem and audience**  
A Pune resident who sees a road hazard may know the landmark and describe the danger in Marathi, yet still need to identify the responsible office and write a formal complaint. A photo alone can miss what the resident has witnessed.

**What we built**  
Residents upload a photo or short video, optionally record a voice note, and provide GPS or a Pune locality. Gemini receives the visual and spoken evidence together through the Interactions API. A Pydantic schema constrains the category details, severity, bilingual complaint and department options. The server validates the response. Unrelated uploads receive an explanation. Accepted evidence opens a private review. Residents edit the Marathi and English text, correct the pin, and explicitly publish to receive a reference and printable grievance card. A precise location can surface matching reports within 100 metres from the last 30 days. Residents may confirm one instead. Device-local drafts support offline capture after a first online visit. Residents choose when to copy or share the draft. Filing with the authority remains their action.

**What makes this different**  
The model can explain how the rider’s testimony changes its assessment. Code looks up the ward from coordinates against 15 administrative office polygons. A manual locality uses its representative point, so exact street-level routing requires GPS at the issue site. Outside the mapped area, the card asks the resident to confirm the authority. Pune Civic Pulse places accepted reports on a severity-coded map. Its three example reports are labeled in their popups.

**Impact and evaluation**  
Our target is a shareable draft in 15 seconds. To evaluate it, time the same reporting task in the existing workflow and CivicLens, from the first action to a draft the resident approves. Record language, retries, correct department and ward, and edits needed before filing. Report median time alongside completion rate and sample size. The target is unmeasured.

**Build and data**  
FastAPI, Google Gen AI Python SDK, Pydantic, SQLite, vanilla JavaScript, Leaflet and OpenStreetMap. SQLite survives browser refreshes and is instance-local on Cloud Run. A 2025 administrative boundary snapshot is bundled for offline lookup, sourced from Parisar Pune through OpenCity and distributed by Bharatlas as CC0. [OpenCity resource](https://data.opencity.in/dataset/pune-wards-info/resource/326cdb81-a9a7-44e9-9950-32af1079a36b) · [Bharatlas dataset and license](https://bharatlas.com/view/wards_pune_2025)

## 90-second live demo

| Time | On the phone | Say |
|---|---|---|
| 0–10 s | Open CivicLens. Show a real pothole photo taken in Baner. | “The photo shows a pothole. What it can’t tell you is what happened to riders here yesterday.” |
| 10–24 s | Add the photo. Tap Record and speak, then stop. | “इथे दोन दिवसांपासून खड्डा आहे, बाईक घसरतेय.” Explain once: “The pothole has been here for two days. Bikes are slipping.” |
| 24–35 s | Select Baner if presenting away from the issue. Tap Analyze. | “I’m using the issue location. The image and the Marathi recording travel together in one Gemini request.” |
| 35–50 s | During inference, point to the existing example pins. When the card appears, point to the visual observation, translated voice note, and any uncertainty before reading the severity. | “Listen for the distinction between what the camera saw and what the rider reported.” Quote the returned explanation. |
| 50–65 s | Check the ward and both drafts. Drag over a number plate in the public photo preview, tick consent, and publish. | “I choose exactly what other residents see. This reviewed image goes on the map.” |
| 65–78 s | Open the pin and tap **Recheck this spot**. Pick **Still present** and take a fresh photo of the same site, or use a clearly identified rehearsal photo. Review it and approve sharing. | “A resident returning here can record what they see today.” |
| 78–90 s | Publish the observation and show the original and dated follow-up together. | “Both visits belong to one report. The status describes the resident’s observation. Municipal closure is a separate step.” |

**Rehearsal:** Run one actual photo-plus-audio request on the presentation phone, check permissions and model availability, and time it. Use a saved recording of a genuine successful run if connectivity fails and identify it as a recording. Show the measured severity. A Critical outcome depends on the evidence. For a guardrail follow-up, submit a desk photo and compare the report count before and after.

## PMC department routing matrix

| Detected issue | Department in the JSON response | Priority evidence |
|---|---|---|
| Pothole, caved-in road, damaged footpath | Road Department | Deep crater, arterial traffic, proximity to a school or hospital |
| Failed streetlight, exposed wire | Electrical Department | Exposed live wire (Critical), dark blind spot |
| Waterlogging, choked drain, open manhole | Drainage / Stormwater Department | Open manhole (Critical), road flooding |
| Garbage dump, overflowing bin, dead animal | Solid Waste Management (SWM) | Biohazard, obstructed footpath or traffic |
| Pipeline leak, reported water contamination | Water Supply Department | Burst supply pipe, active flooding from a leak |

The schema also permits **Encroachment / Public Works** for other damaged public assets or encroachments. Department selection uses the submitted evidence. Ward-office lookup uses the supplied coordinates. A locality preset represents a single point within that locality.

## Sample Gemini structured output

Illustrative response for a Baner pothole photo and Marathi voice note. The API adds ward, coordinates and model after validation. Explicit publication assigns the local ticket reference.

```json
{
  "is_valid_civic_issue": true,
  "rejection_reason": "",
  "issue_category": "Pothole / Road Damage",
  "severity": "Critical",
  "severity_score": 9,
  "visual_evidence": "Standing water fills a pothole across part of the lane.",
  "evidence_limits": "Its depth cannot be established from the photo.",
  "severity_reason": "The photo shows a water-filled pothole extending across half the lane. The resident reports that motorcycles are slipping there, indicating an immediate risk to riders.",
  "pmc_department": "Road Department",
  "location_context": "Baner, Pune (18.56, 73.786)",
  "recommended_sla_hours": 4,
  "detected_language": "Marathi",
  "voice_summary_english": "The resident says the pothole has been there for two days and motorcycles are slipping.",
  "ticket_english": "Subject: Urgent pothole repair in Baner\nA water-filled pothole extends across half the lane near 18.56, 73.786. A resident reports that motorcycles are slipping there. Please mark the hazard and arrange urgent inspection and repair.",
  "ticket_marathi": "विषय: बाणेर येथील खड्ड्याची तातडीने दुरुस्ती करण्याबाबत\nबाणेर येथे (18.56, 73.786) रस्त्याच्या एका मार्गिकेचा अर्धा भाग पाण्याने भरलेल्या खड्ड्याने व्यापला आहे. येथून जाताना दुचाकी घसरत असल्याचे स्थानिक रहिवाशाने सांगितले आहे. कृपया धोक्याची खूण लावून तातडीने पाहणी व दुरुस्ती करावी."
}
```

## Photo privacy and follow-up evidence

The photo sent to Gemini is the analysis input. Public sharing is a separate choice during review. Tap a face or drag a rectangle across a plate or house number to obscure it; undo and preview the pixels before opting in. Video and voice stay outside the public photo history. On an existing pin, **Recheck this spot** accepts a reviewed photo with **Still present**, **Partly fixed**, or **Looks fixed**. The original public image and dated resident observations appear together. A report without an original public photo can still receive follow-ups.

Public JPEGs are decoded and re-encoded without camera metadata and stored transactionally with the SQLite records. Local files persist across app restarts when DB_PATH points to persistent storage. The default /tmp database on Cloud Run is instance-local; persistence across instance replacements requires a durable deployment backend.

## Judging evidence

| Criterion | What to show | How to evaluate it |
|---|---|---|
| Impact (40%) | A Marathi-speaking rider produces a bilingual, ward-routed complaint they can review and file. | Time a resident reaching a draft they approve. Count corrections to location, department and wording. Report actual results and sample size. |
| Technical depth and execution (30%) | Submit the same pothole photo twice, first alone and then with the Marathi recording. Compare visible evidence, translated testimony, uncertainty and urgency. | Check the translation with a Marathi speaker. A useful note may strengthen the explanation even when the severity stays the same. Check that a desk photo is rejected. |
| Creativity (20%) | Follow one observation from spoken warning through Gemini triage to a resident-reviewed pin, then revisit that pin with a dated follow-up. | Show how the rider’s words affect the draft and how the next resident can add evidence at the same location. |

## Deploy the phone demo to Cloud Run

The phone posts media to FastAPI at `/api/analyze`. Cloud Run injects the Gemini key into the running container. FastAPI uses it to call Gemini and returns a private review draft. The Dockerfile starts Uvicorn on the port supplied by Cloud Run.

**Project setup.** The last deployment attempt stopped because billing was not linked to `civiclens-pune`. Link billing, sign in with an account authorized to enable services and deploy, and run the following PowerShell commands from the repository root.

```powershell
$gcloud = "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"
$project = "civiclens-pune"
$region = "asia-south1"
$runtime = "civiclens-runtime@$project.iam.gserviceaccount.com"
& $gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --project $project
```

**Gemini credentials.** In Secret Manager, create the secret `gemini-api-key` with the Google AI Studio key as its value. The command below uses version 1; select the enabled version containing the intended key. Create the runtime account once, then grant it access to that secret. The deploying identity needs permission to act as this account.

```powershell
& $gcloud iam service-accounts create civiclens-runtime --project $project
& $gcloud secrets add-iam-policy-binding gemini-api-key --project $project --member "serviceAccount:$runtime" --role roles/secretmanager.secretAccessor
```

**Build and deploy.** Enter a model ID tested with the Gemini Interactions API for this key. Source deployment builds the existing Dockerfile. Public access allows judges to use the demo on their phones and consumes the project's Gemini quota when visitors analyze evidence.

```powershell
$model = Read-Host "Verified Gemini Interactions model ID"
& $gcloud run deploy civiclens-pune --source . --project $project --region $region --service-account $runtime --set-secrets "GEMINI_API_KEY=gemini-api-key:1" --set-env-vars "GEMINI_MODELS=$model" --allow-unauthenticated
$url = & $gcloud run services describe civiclens-pune --project $project --region $region --format="value(status.url)"
Invoke-RestMethod "$url/health"
```

**Demo acceptance check.** Open the returned URL on a phone. Submit a genuine civic photo with a short Marathi voice note. Confirm the private review contains a visual observation, translated testimony and bilingual complaint. Record the model_used field from the analysis response. The health endpoint checks service startup and configuration; this submission exercises inference. Rehearse using fresh reports because SQLite and public photos are instance-local.

[Cloud Run source deployments](https://cloud.google.com/run/docs/deploying-source-code) · [Cloud Run secret configuration](https://cloud.google.com/run/docs/configuring/services/secrets)
