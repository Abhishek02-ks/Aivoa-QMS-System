import os
import io
import json
import tempfile
from fastapi import FastAPI, UploadFile, File, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session

from agent_workflow import app_graph
from database import init_db, get_db, Complaint

app = FastAPI(title="AIVOA QMS Complaint Management API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup_event():
    """Initialize DB tables on startup (creates tables if they don't exist)."""
    try:
        init_db()
        print("[OK] Database initialized successfully.")
    except Exception as e:
        print(f"[WARN] DB init failed (MySQL may not be running): {e}")
        print("[INFO] Continuing without DB - save feature will be unavailable.")


def _build_state(raw_text: str, current_form: Optional[Dict], chat_history: Optional[List]) -> dict:
    return {
        "raw_text": raw_text,
        "current_form_data": current_form or {},
        "chat_history": chat_history or [],
        # All form fields default to empty string
        "complaint_source": current_form.get("complaint_source", "") if current_form else "",
        "customer_name": current_form.get("customer_name", "") if current_form else "",
        "product_name": current_form.get("product_name", "") if current_form else "",
        "product_strength_grade": current_form.get("product_strength_grade", "") if current_form else "",
        "batch_number": current_form.get("batch_number", "") if current_form else "",
        "manufacturing_date": current_form.get("manufacturing_date", "") if current_form else "",
        "expiry_date": current_form.get("expiry_date", "") if current_form else "",
        "quantity_affected": current_form.get("quantity_affected", "") if current_form else "",
        "dosage_form": current_form.get("dosage_form", "") if current_form else "",
        "complaint_type": current_form.get("complaint_type", "") if current_form else "",
        "complaint_date": current_form.get("complaint_date", "") if current_form else "",
        "detailed_complaint_description": current_form.get("detailed_complaint_description", "") if current_form else "",
        "complaint_category": current_form.get("complaint_category", "") if current_form else "",
        "complaint_description_short": current_form.get("complaint_description_short", "") if current_form else "",
        "severity": current_form.get("severity", "") if current_form else "",
        "priority": current_form.get("priority", "") if current_form else "",
        "next_action": current_form.get("next_action", "") if current_form else "",
        "initial_risk_assessment": current_form.get("initial_risk_assessment", "") if current_form else "",
        "root_cause": current_form.get("root_cause", "") if current_form else "",
        "capa": current_form.get("capa", "") if current_form else "",
        "is_duplicate": False,
        "is_complete": False,
        "missing_fields": [],
    }


class ComplaintInput(BaseModel):
    raw_text: str
    current_form_data: Optional[Dict[str, Any]] = None
    chat_history: Optional[List[Dict[str, str]]] = None


@app.post("/api/complaints/analyze")
async def analyze_complaint(payload: ComplaintInput):
    """Accepts a text prompt, runs it through the LangGraph agent pipeline,
    and returns all extracted/updated complaint fields plus risk assessment."""
    state = _build_state(payload.raw_text, payload.current_form_data, payload.chat_history)
    result = app_graph.invoke(state)
    return {"status": "success", "data": result}


def _extract_text_from_file(file_bytes: bytes, filename: str) -> str:
    """Extract plain text from PDF, DOCX, TXT, or EML files."""
    ext = filename.lower().rsplit(".", 1)[-1]

    if ext == "pdf":
        import pdfplumber
        text_parts = []
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            for page in pdf.pages:
                t = page.extract_text()
                if t:
                    text_parts.append(t)
        return "\n".join(text_parts)

    elif ext in ("docx", "doc"):
        import docx
        doc = docx.Document(io.BytesIO(file_bytes))
        return "\n".join(p.text for p in doc.paragraphs if p.text)

    elif ext in ("txt", "eml", "email"):
        return file_bytes.decode("utf-8", errors="ignore")

    else:
        # Try decoding as text
        return file_bytes.decode("utf-8", errors="ignore")


@app.post("/api/complaints/upload")
async def upload_complaint_document(
    file: UploadFile = File(...),
    current_form_data: Optional[str] = None,
):
    """Accept a PDF/DOCX/TXT/EML upload, extract text, and run through LangGraph."""
    file_bytes = await file.read()
    extracted_text = _extract_text_from_file(file_bytes, file.filename)

    if not extracted_text.strip():
        raise HTTPException(status_code=422, detail="Could not extract text from the uploaded file.")

    # Parse optional current_form_data JSON string
    current_form = {}
    if current_form_data:
        try:
            current_form = json.loads(current_form_data)
        except Exception:
            pass

    state = _build_state(
        f"Extract complaint details from this document:\n\n{extracted_text}",
        current_form,
        []
    )
    result = app_graph.invoke(state)
    return {"status": "success", "data": result, "extracted_text": extracted_text[:500]}


class ComplaintSavePayload(BaseModel):
    complaint_source: Optional[str] = None
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    product_strength_grade: Optional[str] = None
    batch_number: Optional[str] = None
    manufacturing_date: Optional[str] = None
    expiry_date: Optional[str] = None
    quantity_affected: Optional[str] = None
    complaint_type: Optional[str] = None
    complaint_date: Optional[str] = None
    dosage_form: Optional[str] = None
    complaint_category: Optional[str] = None
    detailed_complaint_description: Optional[str] = None
    complaint_description_short: Optional[str] = None
    severity: Optional[str] = None
    priority: Optional[str] = None
    next_action: Optional[str] = None
    initial_risk_assessment: Optional[str] = None
    root_cause: Optional[str] = None
    capa: Optional[str] = None
    is_duplicate: Optional[bool] = False


@app.post("/api/complaints/save")
async def save_complaint(payload: ComplaintSavePayload, db: Session = Depends(get_db)):
    """Persist analyzed complaint data to MySQL."""
    try:
        complaint = Complaint(**payload.dict())
        db.add(complaint)
        db.commit()
        db.refresh(complaint)
        return {"status": "saved", "id": complaint.id}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {e}")


@app.get("/api/complaints")
async def list_complaints(db: Session = Depends(get_db)):
    """List all saved complaints."""
    complaints = db.query(Complaint).order_by(Complaint.created_at.desc()).limit(50).all()
    return {"status": "success", "data": [
        {
            "id": c.id,
            "customer_name": c.customer_name,
            "product_name": c.product_name,
            "batch_number": c.batch_number,
            "severity": c.severity,
            "complaint_type": c.complaint_type,
            "created_at": str(c.created_at),
        }
        for c in complaints
    ]}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)