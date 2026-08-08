import os
from typing import Dict, Any
from langgraph.graph import StateGraph, END
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage
import json
from dotenv import load_dotenv

load_dotenv()

groq_api_key = os.getenv("GROQ_API_KEY")

# Primary: llama-3.1-8b-instant
llm = ChatGroq(model="llama-3.1-8b-instant", groq_api_key=groq_api_key, temperature=0.1, model_kwargs={"response_format": {"type": "json_object"}})

# Secondary: llama-3.3-70b-versatile for risk/RCA reasoning
llm_large = ChatGroq(model="llama-3.3-70b-versatile", groq_api_key=groq_api_key, temperature=0.2, model_kwargs={"response_format": {"type": "json_object"}})

# Plain dict avoids pydantic MemoryError on large TypedDicts under Anaconda
State = Dict[str, Any]


def _safe_parse(content: str) -> dict:
    """Strip markdown fences and parse JSON robustly."""
    cleaned = content.strip()
    for fence in ["```json", "```JSON", "```"]:
        cleaned = cleaned.replace(fence, "")
    cleaned = cleaned.strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}") + 1
    if start != -1 and end > start:
        cleaned = cleaned[start:end]
    return json.loads(cleaned)


# ─────────────────────────────────────────────
# Node 1 – Extraction & Update  (gemma2-9b-it)
# ─────────────────────────────────────────────
def extraction_and_update_node(state: State) -> State:
    existing = state.get("current_form_data") or {}
    history  = state.get("chat_history") or []

    history_text = ""
    if history:
        history_text = "\nConversation history:\n"
        for msg in history[-6:]:
            history_text += f"  [{msg.get('role','user')}]: {msg.get('content','')}\n"

    prompt = f"""You are an AI QMS Copilot for pharmaceutical manufacturing (API & FDF).
Extract or update complaint details from the user's input, merging intelligently with existing data.

{history_text}
Existing Form Data: {json.dumps(existing)}
Latest User Input: {state.get('raw_text', '')}

Extract/update ALL fields (retain existing values for fields NOT mentioned):
- complaint_source         (e.g. Apollo Pharmacy, Distributor, Hospital, Email)
- customer_name
- product_name
- product_strength_grade   (e.g. 500 mg, IP/BP)
- batch_number             (e.g. BMX24601)
- manufacturing_date
- expiry_date
- quantity_affected        (with units, e.g. 48 capsules, 50 kg 2 HDPE drums)
- dosage_form              (API or FDF)
- complaint_type           (e.g. Packaging Defect, Discoloration, Contamination)
- complaint_date           (today if not mentioned: 07 Aug 2026)
- detailed_complaint_description
- complaint_category       (e.g. Product Defect - Discoloration)
- complaint_description_short (1-2 sentence summary)

Core completeness check: customer_name, product_name, batch_number, detailed_complaint_description.

Return ONLY valid JSON with exactly these keys:
{{
  "extracted_data": {{
    "complaint_source": "", "customer_name": "", "product_name": "",
    "product_strength_grade": "", "batch_number": "", "manufacturing_date": "",
    "expiry_date": "", "quantity_affected": "", "dosage_form": "",
    "complaint_type": "", "complaint_date": "", "detailed_complaint_description": "",
    "complaint_category": "", "complaint_description_short": ""
  }},
  "missing_fields": [],
  "is_complete": true
}}

CRITICAL INSTRUCTION: Do NOT write any code or python scripts. You must output ONLY the raw JSON object and absolutely nothing else. Do not wrap it in markdown block."""

    response = llm.invoke([HumanMessage(content=prompt)])
    
    print("\n\n--- DEBUG LLM RAW RESPONSE ---")
    print(repr(response.content))
    print("------------------------------\n\n")

    try:
        result   = _safe_parse(response.content)
        extracted = result.get("extracted_data", {})
        for key, value in extracted.items():
            if value:
                state[key] = value
        state["is_complete"]    = result.get("is_complete", False)
        state["missing_fields"] = result.get("missing_fields", [])
    except Exception:
        for key, value in existing.items():
            if not state.get(key):
                state[key] = value
        state["is_complete"]    = False
        state["missing_fields"] = ["parsing_error"]
    return state


# ─────────────────────────────────────────────
# Node 2 – Duplicate Check
# ─────────────────────────────────────────────
def duplicate_check_node(state: State) -> State:
    batch = (state.get("batch_number") or "").strip().upper()
    known_duplicates = {"BMX24602", "MFH260712A_DUP"}
    state["is_duplicate"] = batch.startswith("DUP") or batch in known_duplicates
    return state


# ─────────────────────────────────────────────
# Node 3 – Risk Classification  (llama-3.3-70b)
# ─────────────────────────────────────────────
def risk_classification_node(state: State) -> State:
    summary = {
        "product_name":                   state.get("product_name"),
        "complaint_type":                 state.get("complaint_type"),
        "complaint_category":             state.get("complaint_category"),
        "quantity_affected":              state.get("quantity_affected"),
        "dosage_form":                    state.get("dosage_form"),
        "detailed_complaint_description": state.get("detailed_complaint_description"),
    }
    prompt = f"""You are a Pharmaceutical QA expert following ICH Q9 Risk Management.
Severity: Critical (patient safety/contamination), Major (quality defect), Minor (cosmetic).

Complaint: {json.dumps(summary)}

Return ONLY valid JSON:
{{
  "severity": "Major",
  "priority": "High",
  "next_action": "Route to QA Investigation & Issue Replacement",
  "initial_risk_assessment": "1-2 sentence risk rationale citing ICH Q9"
}}

CRITICAL INSTRUCTION: Do NOT write any code. You must output ONLY the raw JSON object and absolutely nothing else. Do not wrap it in a markdown block."""

    response = llm_large.invoke([HumanMessage(content=prompt)])
    try:
        result = _safe_parse(response.content)
        state["severity"]               = result.get("severity", "Major")
        state["priority"]               = result.get("priority", "High")
        state["next_action"]            = result.get("next_action", "Route to QA Investigation")
        state["initial_risk_assessment"] = result.get("initial_risk_assessment", "")
    except Exception:
        state["severity"]               = "Major"
        state["priority"]               = "High"
        state["next_action"]            = "Route to QA Investigation & Issue Replacement"
        state["initial_risk_assessment"] = "Potential product quality defect. Immediate QA review required per ICH Q9."
    return state


# ─────────────────────────────────────────────
# Node 4 – RCA & CAPA  (llama-3.3-70b)
# ─────────────────────────────────────────────
def rca_and_capa_node(state: State) -> State:
    summary = {
        "product_name":                   state.get("product_name"),
        "complaint_type":                 state.get("complaint_type"),
        "detailed_complaint_description": state.get("detailed_complaint_description"),
        "severity":                       state.get("severity"),
        "dosage_form":                    state.get("dosage_form"),
        "batch_number":                   state.get("batch_number"),
    }
    prompt = f"""You are a pharmaceutical QA expert.
Provide concise Root Cause Analysis (RCA) and CAPA recommendations.

Complaint: {json.dumps(summary)}

Return ONLY valid JSON:
{{
  "root_cause": "Probable root cause in 1-2 sentences",
  "capa": "Corrective and Preventive Actions in 2-3 sentences"
}}

CRITICAL INSTRUCTION: Do NOT write any code. You must output ONLY the raw JSON object and absolutely nothing else. Do not wrap it in a markdown block."""

    response = llm_large.invoke([HumanMessage(content=prompt)])
    try:
        result          = _safe_parse(response.content)
        state["root_cause"] = result.get("root_cause", "")
        state["capa"]       = result.get("capa", "")
    except Exception:
        state["root_cause"] = "Equipment misalignment or process deviation during manufacturing or packaging."
        state["capa"]       = "Quarantine affected batch. Conduct root cause investigation. Recalibrate equipment and update SOPs."
    return state


# ─────────────────────────────────────────────
# Build LangGraph Workflow
# ─────────────────────────────────────────────
workflow = StateGraph(State)
workflow.add_node("extraction", extraction_and_update_node)
workflow.add_node("duplicate",  duplicate_check_node)
workflow.add_node("risk",       risk_classification_node)
workflow.add_node("rca_capa",   rca_and_capa_node)

workflow.set_entry_point("extraction")
workflow.add_edge("extraction", "duplicate")
workflow.add_edge("duplicate",  "risk")
workflow.add_edge("risk",       "rca_capa")
workflow.add_edge("rca_capa",   END)

app_graph = workflow.compile()