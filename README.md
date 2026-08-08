# Aivoa QMS System (AI-Powered Customer Complaint Management System)

An advanced, full-stack AI-powered Customer Complaint Management System designed specifically for the pharmaceutical industry. The system provides a seamless experience for logging complaints, performing automated risk assessments, and generating CAPA (Corrective and Preventive Action) recommendations using a split-panel interface with an integrated AI Copilot.

## ✨ Features

- **Split-Panel UI**: Intuitive React/Redux frontend featuring a side-by-side complaint form and an interactive AI copilot.
- **AI-Powered Workflows**: Utilizes LangGraph and Groq's `gemma2-9b-it` model to handle conversational complaint logging, natural language editing, and data extraction from PDFs/emails.
- **Automated Risk Assessment**: Automatically evaluates the severity and risks associated with complaints.
- **CAPA Recommendations**: Generates actionable Corrective and Preventive Action plans based on the complaint context.
- **MySQL Integration**: Reliable persistence layer for saving and managing complaints, risk profiles, and historical data.

## 🛠️ Technology Stack

**Frontend:**
- React (Vite)
- Redux Toolkit (State Management)
- Tailwind CSS

**Backend:**
- FastAPI (Python)
- LangGraph (Agentic AI Workflows)
- Groq LLM API (`gemma2-9b-it`)
- MySQL (Database)

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- Python 3.9+
- MySQL Server
- A valid [Groq API Key](https://console.groq.com/keys)

### Environment Setup

1. **Database Configuration**: Ensure your local MySQL server is running and create the necessary database.
2. **Backend Environment Variables**:
   In the `backend` directory, create a `.env` file and add your Groq API key and database credentials:
   ```env
   GROQ_API_KEY=your_api_key_here
   DATABASE_URL=mysql+pymysql://root:password@localhost/aivoa_db
   ```
   *(Note: The `.env` file is ignored by Git to secure your secrets.)*

### Running the Application

**1. Start the Backend (FastAPI)**
```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

**2. Start the Frontend (React)**
```bash
cd frontend
npm install
npm run dev
```

The system will now be accessible locally, connecting the React frontend to the AI-powered FastAPI backend!

## 📄 License & Ownership
Created and documented as part of the Aivoa QMS System initiative.
