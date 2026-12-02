<div align="center">

# 🏙️ CivicLens Pune

**Turn a 5-second photo or video into a formal, bilingual Pune Municipal Corporation (PMC) grievance ticket — in 15 seconds.**

[![Hackathon](https://img.shields.io/badge/Build%20with%20Gemini-Pune%20Metro%20Edition-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://www.kaggle.com/competitions/build-with-gemini-pune-metro-edition)
[![Theme](https://img.shields.io/badge/Theme-Civic%20%26%20Community%20Tools-34A853?style=for-the-badge)](#)
[![AI](https://img.shields.io/badge/Powered%20by-Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://aistudio.google.com/)

</div>

---

## 🚨 The Problem

Every day, Pune residents encounter potholes, overflowing garbage bins, waterlogging, and broken streetlights. Yet most issues go unreported because filing a complaint requires:

1. Navigating multi-step municipal portals.
2. Guessing which exact **PMC department** owns the issue.
3. Drafting a formal complaint—a major friction point for **Marathi-first citizens** and commuters on the move.

## 💡 The Solution

**CivicLens Pune** eliminates reporting friction using **Gemini’s native multimodality**:

- **Zero-Typing Capture:** Snap a photo or record a 5-second video (with an optional voice note in **Marathi, Hindi, or English**).
- **Multimodal Triage:** Gemini analyzes the visual + audio context to classify the hazard, score its **severity** (`Low`, `Medium`, `Critical`), and route it to the exact **PMC department**.
- **Bilingual Grievance Generation:** Produces a ready-to-submit formal ticket in both **Marathi (मराठी)** and **English**, complete with GPS coordinates, ready for one-click copy/share to **PMC Care** or WhatsApp grievance bots.

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph Client ["📱 Citizen Web App (Mobile-First)"]
        A[Camera / 5s Video Upload] --> D[Payload Builder]
        B[Optional Voice Note<br/>Marathi / Hindi / English] --> D
        C[Browser Geolocation API<br/>Lat / Lng + Area] --> D
    end

    subgraph CloudRun ["☁️ Google Cloud Run (Dockerized Backend)"]
        D -->|Multipart POST| E[API Handler & Media Validator]
        E -->|Multimodal Prompt + JSON Schema| F[Gemini API<br/>Google AI Studio]
        F -->|Deterministic JSON| G[Ticket Formatter & PMC Router]
    end

    subgraph Output ["📄 Actionable Grievance Output"]
        G --> H[Severity Badge<br/>Low / Medium / Critical]
        G --> I[Exact PMC Department<br/>& Escalation Tag]
        G --> J[Formal Bilingual Ticket<br/>Marathi + English]
        H & I & J --> K[One-Click Copy / PMC Care Share]
    end
```

---

## 🗺️ PMC Department Routing Matrix

Gemini maps visual and audio evidence directly to Pune Municipal Corporation departments using **Structured JSON Outputs**:

| Detected Civic Issue                             | Mapped PMC Department            | Priority Triggers                                     |
| :----------------------------------------------- | :------------------------------- | :---------------------------------------------------- |
| Potholes, caved-in roads, damaged footpaths      | **Road Department**              | Deep crater, main arterial road, near school/hospital |
| Non-functional streetlights, exposed wires       | **Electrical Department**        | Exposed live wire (`Critical`), dark blind-spot       |
| Waterlogging, choked storm drains, open manholes | **Drainage / Stormwater Dept**   | Open manhole (`Critical`), road flooding              |
| Garbage dumps, overflowing bins, dead animals    | **Solid Waste Management (SWM)** | Biohazard, blocking footpath/traffic                  |
| Pipeline leaks, contaminated water               | **Water Supply Department**      | Major burst pipe, active flooding                     |

---

## 📦 Sample Gemini Structured Output

To guarantee reliable UI rendering and zero hallucinated formatting, CivicLens enforces a strict JSON schema:

```json
{
  "issue_category": "Pothole / Road Damage",
  "severity": "Critical",
  "severity_reason": "Large water-filled pothole covering half the lane, posing an immediate hazard to two-wheelers.",
  "pmc_department": "Road Department (PMC)",
  "location_context": "Near Hinjewadi Phase 1 / Wakad Road, Pune",
  "ticket_english": "Subject: Urgent Repair Required – Severe Pothole Hazard. A large, water-filled pothole is obstructing traffic and creating a severe safety risk for two-wheeler commuters. Requesting immediate inspection and patching.",
  "ticket_marathi": "विषय: तातडीच्या दुरुस्तीची विनंती – रस्त्यावरील मोठा खड्डा. सदर ठिकाणी रस्त्यावर मोठा आणि पाण्याने भरलेला खड्डा पडला असून दुचाकीस्वारांच्या जीवितास धोका निर्माण झाला आहे. कृपया तात्काळ पाहणी करून दुरुस्ती करावी."
}
```

---

## 🛠️ Tech Stack

- **AI & Multimodality:** Gemini API via **Google AI Studio** (Vision + Audio + Structured JSON Output)
- **Backend:** Python (Flask / FastAPI)
- **Frontend:** Lightweight, mobile-first HTML/Tailwind CSS (optimized for low-bandwidth train connectivity)
- **Infrastructure:** Docker + **Google Cloud Run** (stateless, auto-scaling, public HTTPS endpoint)

---

<div align="center">
  <sub>Built for Pune citizens · Designed for speed, accessibility, and real-world civic impact.</sub>
</div>
