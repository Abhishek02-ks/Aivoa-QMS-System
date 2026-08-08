import os
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, Boolean
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "mysql+pymysql://root:root@localhost:3306/aivoa_qms"
)

engine = create_engine(DB_URL, echo=False)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    complaint_source = Column(String(255), nullable=True)
    customer_name = Column(String(255), nullable=True)
    product_name = Column(String(255), nullable=True)
    product_strength_grade = Column(String(255), nullable=True)
    batch_number = Column(String(255), nullable=True)
    manufacturing_date = Column(String(100), nullable=True)
    expiry_date = Column(String(100), nullable=True)
    quantity_affected = Column(String(255), nullable=True)
    complaint_type = Column(String(255), nullable=True)
    complaint_date = Column(String(100), nullable=True)
    dosage_form = Column(String(100), nullable=True)
    complaint_category = Column(String(255), nullable=True)
    detailed_complaint_description = Column(Text, nullable=True)
    # Risk Assessment
    severity = Column(String(50), nullable=True)
    priority = Column(String(50), nullable=True)
    next_action = Column(Text, nullable=True)
    initial_risk_assessment = Column(Text, nullable=True)
    root_cause = Column(Text, nullable=True)
    capa = Column(Text, nullable=True)
    is_duplicate = Column(Boolean, default=False)
    # Meta
    created_at = Column(DateTime, default=datetime.utcnow)


def init_db():
    """Create all tables if they don't exist."""
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
