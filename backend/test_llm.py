import os
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage
from dotenv import load_dotenv

load_dotenv()
llm = ChatGroq(model='llama-3.1-8b-instant', groq_api_key=os.getenv('GROQ_API_KEY'), temperature=0.1)

prompt_str = """You are an AI QMS Copilot for pharmaceutical manufacturing (API & FDF).
Extract or update complaint details from the user's input, merging intelligently with existing data.

Existing Form Data: {}
Latest User Input: Apollo Pharmacy reported discolored capsules in Amoxicillin Capsules 500 mg. Batch number AMX240602. Manufacturing date March 2026. Expiry date February 2028. Please log this complaint.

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
{
  "extracted_data": {
    "complaint_source": "", "customer_name": "", "product_name": "",
    "product_strength_grade": "", "batch_number": "", "manufacturing_date": "",
    "expiry_date": "", "quantity_affected": "", "dosage_form": "",
    "complaint_type": "", "complaint_date": "", "detailed_complaint_description": "",
    "complaint_category": "", "complaint_description_short": ""
  },
  "missing_fields": [],
  "is_complete": true
}
"""
response = llm.invoke([HumanMessage(content=prompt_str)])
print('LLM OUTPUT:')
print(repr(response.content))
