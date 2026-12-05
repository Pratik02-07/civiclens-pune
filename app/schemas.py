from typing import Literal
from pydantic import BaseModel, Field

class CivicAnalysisResult(BaseModel):
    is_valid_civic_issue: bool
    rejection_reason: str
    issue_category: str
    severity: Literal["Low", "Medium", "Critical"]
    severity_score: int = Field(ge=1, le=10)
    visual_evidence: str = Field(description="One concrete observation visible in the submitted image or video.")
    evidence_limits: str = Field(description="A material uncertainty affecting routing or urgency, or an empty string.")
    severity_reason: str
    pmc_department: Literal["Road Department", "Electrical Department", "Drainage / Stormwater Department", "Solid Waste Management (SWM)", "Water Supply Department", "Encroachment / Public Works"]
    location_context: str
    recommended_sla_hours: int
    detected_language: str
    voice_summary_english: str
    ticket_english: str
    ticket_marathi: str


