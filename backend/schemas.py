from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class HeartDiseaseInput(BaseModel):
    """
    13 input features required for heart disease risk prediction,
    matching the Cleveland dataset schema and preprocessing pipeline.
    Optionally accepts patient_id and patient_name for automatic SQL database persistence.
    """
    # Optional patient identification for persistence in SQL DB
    patient_id: Optional[str] = Field(
        default=None,
        description="Unique patient identifier (e.g. 'PT-8801')",
        examples=["PT-8801"]
    )
    patient_name: Optional[str] = Field(
        default=None,
        description="Patient full name (e.g. 'Robert Vance')",
        examples=["Robert Vance"]
    )

    age: float = Field(
        ...,
        ge=1.0,
        le=120.0,
        description="Patient age in years (e.g., 55)",
        examples=[55.0]
    )
    sex: float = Field(
        ...,
        description="Biological sex (1 = Male, 0 = Female)",
        examples=[1.0]
    )
    cp: float = Field(
        ...,
        description="Chest pain type (1 = Typical angina, 2 = Atypical angina, 3 = Non-anginal pain, 4 = Asymptomatic)",
        examples=[4.0]
    )
    trestbps: float = Field(
        ...,
        ge=50.0,
        le=260.0,
        description="Resting blood pressure in mm Hg (e.g., 130)",
        examples=[130.0]
    )
    chol: float = Field(
        ...,
        ge=50.0,
        le=650.0,
        description="Serum cholesterol in mg/dl (e.g., 250)",
        examples=[250.0]
    )
    fbs: float = Field(
        ...,
        description="Fasting blood sugar > 120 mg/dl (1 = True, 0 = False)",
        examples=[0.0]
    )
    restecg: float = Field(
        ...,
        description="Resting electrocardiographic results (0 = Normal, 1 = ST-T wave abnormality, 2 = Left ventricular hypertrophy)",
        examples=[0.0]
    )
    thalach: float = Field(
        ...,
        ge=50.0,
        le=250.0,
        description="Maximum heart rate achieved (e.g., 150)",
        examples=[150.0]
    )
    exang: float = Field(
        ...,
        description="Exercise-induced angina (1 = Yes, 0 = No)",
        examples=[0.0]
    )
    oldpeak: float = Field(
        ...,
        ge=0.0,
        le=10.0,
        description="ST depression induced by exercise relative to rest (e.g., 1.5)",
        examples=[1.5]
    )
    slope: float = Field(
        ...,
        description="Slope of the peak exercise ST segment (1 = Upsloping, 2 = Flat, 3 = Downsloping)",
        examples=[2.0]
    )
    ca: float = Field(
        ...,
        description="Number of major vessels (0-3) colored by fluoroscopy",
        examples=[0.0]
    )
    thal: float = Field(
        ...,
        description="Thalassemia (3 = Normal, 6 = Fixed defect, 7 = Reversible defect)",
        examples=[3.0]
    )


class PredictionResponse(BaseModel):
    predicted_class: int
    readable_result: str
    probability: Optional[float] = None
    probability_percentage: Optional[float] = None
    risk_tier: Optional[str] = None
    saved_to_db: Optional[bool] = False
    encounter_id: Optional[int] = None


class PatientSummaryResponse(BaseModel):
    id: str
    name: str
    visits: int
    latestResult: Optional[Dict[str, Any]] = None


class HomeAssessmentInput(BaseModel):
    """Stage 1: Home self-assessment using home devices and optional lab kits."""
    age_years: float = Field(..., ge=10.0, le=120.0)
    gender: int = Field(..., ge=1, le=2, description="1 = Female, 2 = Male")
    height: float = Field(..., ge=120.0, le=220.0, description="Height in cm")
    weight: float = Field(..., ge=30.0, le=200.0, description="Weight in kg")
    ap_hi: float = Field(..., ge=70.0, le=250.0, description="Systolic BP (mmHg)")
    ap_lo: float = Field(..., ge=40.0, le=150.0, description="Diastolic BP (mmHg)")
    smoke: int = Field(..., ge=0, le=1)
    alco: int = Field(..., ge=0, le=1)
    active: int = Field(..., ge=0, le=1)
    has_lab_kits: bool = False
    cholesterol: Optional[int] = Field(default=None, ge=1, le=3, description="1=Normal, 2=Above, 3=Well above")
    gluc: Optional[int] = Field(default=None, ge=1, le=3, description="1=Normal, 2=Above, 3=Well above")
    # Optional home-observable symptoms from the 13-feature clinical set
    cp: Optional[int] = Field(default=4, ge=1, le=4, description="Chest pain type (1-4, 4=Asymptomatic)")
    exang: Optional[int] = Field(default=0, ge=0, le=1, description="Exercise-induced chest pain (0/1)")
    thalach: Optional[float] = Field(default=None, ge=50.0, le=250.0, description="Heart rate from smartwatch/oximeter")


class HomeAssessmentResponse(BaseModel):
    mode_used: str
    bmi: float
    predicted_class: int
    probability: float
    probability_percentage: float
    risk_tier: str
    needs_clinic_followup: bool
    suspicious_reasons: List[str]
    recommended_clinical_tests: List[Dict[str, str]]
    summary_message: str


class ClinicalComparisonInput(HeartDiseaseInput):
    """Stage 2: 13-feature clinical assessment + doctor's assessment comparison."""
    doctor_assessment: str = Field(
        default="unknown",
        description="Doctor's assessment: 'low', 'moderate', 'high', or 'unknown'",
    )
    doctor_notes: Optional[str] = None


class ClinicalComparisonResponse(PredictionResponse):
    doctor_assessment: str
    agreement_status: str
    comparison_summary: str


