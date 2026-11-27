import os
import sys
from pathlib import Path
import joblib
import pandas as pd
from typing import Dict, Any, List, Optional
from fastapi import FastAPI, HTTPException, status, Depends, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

# Ensure repo root and backend directory are both in sys.path
_backend_dir = Path(__file__).resolve().parent
_repo_dir = _backend_dir.parent
for _p in (str(_repo_dir), str(_backend_dir)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

try:
    from backend.schemas import (
        HeartDiseaseInput,
        PredictionResponse,
        PatientSummaryResponse,
        HomeAssessmentInput,
        HomeAssessmentResponse,
        ClinicalComparisonInput,
        ClinicalComparisonResponse,
    )
    from backend.database import get_db, init_db
    from backend.crud import (
        get_or_create_patient,
        create_encounter_with_prediction,
        get_all_patients_charts,
        get_patient_roster,
        get_patient_by_id,
        delete_patient,
        delete_all_patients,
        get_clinician_by_email,
        get_or_create_clinician
    )
    from backend.auth import router as auth_router
except ModuleNotFoundError as _mnf:
    if "backend" in str(_mnf):
        from schemas import (
            HeartDiseaseInput,
            PredictionResponse,
            PatientSummaryResponse,
            HomeAssessmentInput,
            HomeAssessmentResponse,
            ClinicalComparisonInput,
            ClinicalComparisonResponse,
        )
        from database import get_db, init_db
        from crud import (
            get_or_create_patient,
            create_encounter_with_prediction,
            get_all_patients_charts,
            get_patient_roster,
            get_patient_by_id,
            delete_patient,
            delete_all_patients,
            get_clinician_by_email,
            get_or_create_clinician
        )
        from auth import router as auth_router
    else:
        raise

# 1. Initialize FastAPI application
app = FastAPI(
    title="Multi-Model Diagnosis Support Tool API",
    description="Backend API for Heart Disease Risk Prediction & Clinical SQL Persistence",
    version="1.2.0"
)

# 2. Configure CORS for local Vite frontend (and common LAN origins during host:true)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "https://multi-model-diagnosis-support-tool.vercel.app",
        "https://multi-model-diagnosis-support-tool.onrender.com",
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|.*\.vercel\.app|.*\.onrender\.com)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Authentication Router (/api/auth)
app.include_router(auth_router)

# 3. Model Loading Logic
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PATH = os.path.join(BASE_DIR, "models", "best_model_pipeline.joblib")
FALLBACK_MODEL_PATH = os.path.join(BASE_DIR, "models", "trained_model.joblib")

loaded_model = None
model_load_error = None

try:
    if os.path.exists(MODEL_PATH):
        loaded_model = joblib.load(MODEL_PATH)
    elif os.path.exists(FALLBACK_MODEL_PATH):
        loaded_model = joblib.load(FALLBACK_MODEL_PATH)
    else:
        model_load_error = f"Model file not found at {MODEL_PATH} or {FALLBACK_MODEL_PATH}"

    # Compatibility shim for sklearn 1.5.2 loading models saved in newer sklearn versions
    if loaded_model is not None and hasattr(loaded_model, "steps"):
        for _, step in loaded_model.steps:
            if "Logistic" in type(step).__name__ and not hasattr(step, "multi_class"):
                step.multi_class = "auto"
except Exception as e:
    model_load_error = f"Failed to load model pipeline: {str(e)}"

# Expected feature names in exact order
FEATURE_NAMES = [
    "age", "sex", "cp", "trestbps", "chol",
    "fbs", "restecg", "thalach", "exang",
    "oldpeak", "slope", "ca", "thal"
]

# Valid values for categorical features
VALID_CATEGORIES = {
    "sex": {0.0, 1.0},
    "cp": {1.0, 2.0, 3.0, 4.0},
    "fbs": {0.0, 1.0},
    "restecg": {0.0, 1.0, 2.0},
    "exang": {0.0, 1.0},
    "slope": {1.0, 2.0, 3.0},
    "ca": {0.0, 1.0, 2.0, 3.0},
    "thal": {3.0, 6.0, 7.0}
}


@app.on_event("startup")
def on_startup():
    """Ensure database tables exist on service startup."""
    try:
        init_db()
    except Exception as e:
        print(f"Warning: Database initialization failed: {e}")


# ==============================================================================
# Helper: resolve clinician from email query param
# ==============================================================================

def resolve_clinician_id(db: Session, clinician_email: Optional[str]) -> Optional[int]:
    """Look up clinician by email, return their DB id or None."""
    if not clinician_email:
        return None
    clinician = get_clinician_by_email(db, clinician_email)
    if clinician:
        return clinician.id
    # Auto-create for dev convenience (e.g. first sync before explicit login)
    clinician = get_or_create_clinician(db, email=clinician_email, name=clinician_email.split("@")[0].title())
    return clinician.id


# ==============================================================================
# Core endpoints
# ==============================================================================

@app.get("/")
def read_root():
    """Simple confirmation endpoint."""
    return {"message": "Multi-Model Diagnosis Support Tool Backend is running"}


@app.get("/health")
def health_check():
    """Health check endpoint reporting API and model status."""
    if loaded_model is None:
        return {
            "status": "degraded",
            "model_loaded": False,
            "error": model_load_error
        }
    return {
        "status": "healthy",
        "model_loaded": True,
        "model_name": "Logistic Regression Pipeline",
        "database": "SQLAlchemy SQLite/Relational Connected"
    }


@app.post("/predict", response_model=PredictionResponse)
def predict_heart_disease(
    patient_data: HeartDiseaseInput,
    db: Session = Depends(get_db),
    clinician_email: Optional[str] = Query(None, description="Email of the logged-in clinician")
):
    """
    Accepts 13 patient features, validates categorical encodings,
    returns model prediction with positive-class probability, and
    optionally persists encounter & prediction to the SQL database if patient_id is provided.
    """
    if loaded_model is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Model pipeline unavailable: {model_load_error}"
        )

    # Validate categorical feature options
    data_dict = patient_data.model_dump()
    for cat_feature, valid_values in VALID_CATEGORIES.items():
        val = float(data_dict[cat_feature])
        if val not in valid_values:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid value for '{cat_feature}': {val}. Allowed options: {sorted(list(valid_values))}"
            )

    # Convert to single-row pandas DataFrame with exact column names
    input_df = pd.DataFrame([[data_dict[col] for col in FEATURE_NAMES]], columns=FEATURE_NAMES)

    try:
        prediction = int(loaded_model.predict(input_df)[0])

        probability = None
        prob_percentage = None
        if hasattr(loaded_model, "predict_proba"):
            probs = loaded_model.predict_proba(input_df)[0]
            probability = float(probs[1])
            prob_percentage = round(probability * 100.0, 2)

        readable_result = (
            "Disease detected by model" if prediction == 1
            else "No disease detected by model"
        )

        risk_tier = (
            "High Risk" if (prob_percentage or 0) >= 65.0
            else ("Moderate Risk" if (prob_percentage or 0) >= 35.0 else "Low Risk")
        )

        saved_to_db = False
        encounter_id = None

        # If patient_id was supplied, automatically persist to SQL database
        if patient_data.patient_id and patient_data.patient_id.strip():
            clinician_id = resolve_clinician_id(db, clinician_email)
            if clinician_id:
                try:
                    patient = get_or_create_patient(
                        db=db,
                        patient_id=patient_data.patient_id,
                        clinician_id=clinician_id,
                        name=patient_data.patient_name
                    )
                    biomarkers = {col: float(data_dict[col]) for col in FEATURE_NAMES}
                    enc = create_encounter_with_prediction(
                        db=db,
                        patient=patient,
                        biomarkers=biomarkers,
                        prediction_result={
                            "predicted_class": prediction,
                            "readable_result": readable_result,
                            "probability": probability,
                            "probability_percentage": prob_percentage,
                            "model_name": "Logistic Regression Pipeline"
                        }
                    )
                    saved_to_db = True
                    encounter_id = enc.id
                except Exception as db_err:
                    # Log DB error without breaking prediction response
                    print(f"Warning: Failed to persist encounter to SQL DB: {db_err}")

        return PredictionResponse(
            predicted_class=prediction,
            readable_result=readable_result,
            probability=probability,
            probability_percentage=prob_percentage,
            risk_tier=risk_tier,
            saved_to_db=saved_to_db,
            encounter_id=encounter_id
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error generating prediction: {str(e)}"
        )


# ==============================================================================
# Clinical SQL Database REST Endpoints — all scoped to logged-in clinician
# ==============================================================================

@app.get("/api/patients", response_model=List[PatientSummaryResponse])
def list_patients(
    db: Session = Depends(get_db),
    clinician_email: Optional[str] = Query(None)
):
    """Fetch patient roster with latest visit summary, scoped to clinician."""
    clinician_id = resolve_clinician_id(db, clinician_email)
    if not clinician_id:
        return []
    return get_patient_roster(db, clinician_id)


@app.get("/api/patients/charts")
def get_all_charts(
    db: Session = Depends(get_db),
    clinician_email: Optional[str] = Query(None)
) -> Dict[str, Any]:
    """
    Fetch all patient charts for a clinician, formatted for frontend state hydration.
    Matches the schema: { [patientId]: { name, visits: [...] } }
    """
    clinician_id = resolve_clinician_id(db, clinician_email)
    if not clinician_id:
        return {}
    return get_all_patients_charts(db, clinician_id)


@app.get("/api/patients/{patient_id}")
def get_single_patient_chart(
    patient_id: str,
    db: Session = Depends(get_db),
    clinician_email: Optional[str] = Query(None)
):
    """Fetch full longitudinal encounter history for a specific patient."""
    clinician_id = resolve_clinician_id(db, clinician_email)
    if not clinician_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clinician not identified.")
    patient = get_patient_by_id(db, patient_id, clinician_id)
    if not patient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Patient '{patient_id}' not found in your records."
        )
    return {
        "patientId": patient.patient_id,
        "name": patient.name,
        "visits": [enc.to_dict() for enc in patient.encounters]
    }


@app.delete("/api/patients")
def remove_all_patients(
    db: Session = Depends(get_db),
    clinician_email: Optional[str] = Query(None)
):
    """Delete all patients and cascade delete all encounters for the authenticated clinician."""
    clinician_id = resolve_clinician_id(db, clinician_email)
    if not clinician_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clinician not identified.")
    deleted_count = delete_all_patients(db, clinician_id)
    return {"message": f"Successfully deleted {deleted_count} patient(s) and all associated records."}


@app.delete("/api/patients/{patient_id}")
def remove_patient(
    patient_id: str,
    db: Session = Depends(get_db),
    clinician_email: Optional[str] = Query(None)
):
    """Delete patient and cascade delete all encounters and predictions from SQL database."""
    clinician_id = resolve_clinician_id(db, clinician_email)
    if not clinician_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clinician not identified.")
    success = delete_patient(db, patient_id, clinician_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Patient '{patient_id}' not found in your records."
        )
    return {"message": f"Patient '{patient_id}' and all associated encounters deleted successfully."}


# ==============================================================================
# Stage 1 (Home Self-Assessment) & Stage 2 (Clinical + Doctor Comparison)
# ==============================================================================

HOME_BASIC_MODEL_PATH = os.path.join(BASE_DIR, "models", "home_basic_pipeline.joblib")
HOME_EXTENDED_MODEL_PATH = os.path.join(BASE_DIR, "models", "home_extended_pipeline.joblib")

home_basic_model = joblib.load(HOME_BASIC_MODEL_PATH) if os.path.exists(HOME_BASIC_MODEL_PATH) else None
home_extended_model = joblib.load(HOME_EXTENDED_MODEL_PATH) if os.path.exists(HOME_EXTENDED_MODEL_PATH) else None


@app.post("/api/home-assess", response_model=HomeAssessmentResponse)
def assess_home(payload: HomeAssessmentInput):
    """Stage 1: Patient-facing home assessment using home devices and optional lab kits."""
    if payload.ap_hi <= payload.ap_lo:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Systolic blood pressure (ap_hi) must be greater than diastolic (ap_lo).",
        )

    bmi = round(payload.weight / ((payload.height / 100.0) ** 2), 2)
    use_extended = (
        payload.has_lab_kits
        and payload.cholesterol is not None
        and payload.gluc is not None
        and home_extended_model is not None
    )

    if use_extended:
        model = home_extended_model
        mode_used = "extended"
        row = {
            "age_years": payload.age_years,
            "gender": payload.gender,
            "height": payload.height,
            "weight": payload.weight,
            "bmi": bmi,
            "ap_hi": payload.ap_hi,
            "ap_lo": payload.ap_lo,
            "cholesterol": payload.cholesterol,
            "gluc": payload.gluc,
            "active": payload.active,
        }
    else:
        if home_basic_model is None:
            raise HTTPException(status_code=503, detail="Stage 1 home model is not loaded.")
        model = home_basic_model
        mode_used = "basic"
        row = {
            "age_years": payload.age_years,
            "gender": payload.gender,
            "height": payload.height,
            "weight": payload.weight,
            "bmi": bmi,
            "ap_hi": payload.ap_hi,
            "ap_lo": payload.ap_lo,
            "active": payload.active,
        }

    df = pd.DataFrame([row])
    prob = float(model.predict_proba(df)[0][1])
    pred_class = int(prob >= 0.5)
    prob_pct = round(prob * 100.0, 2)

    if prob >= 0.65:
        risk_tier = "High"
    elif prob >= 0.40:
        risk_tier = "Moderate"
    else:
        risk_tier = "Low"

    suspicious_reasons: List[str] = []
    if prob >= 0.40:
        suspicious_reasons.append(f"Elevated home cardiovascular risk score ({prob_pct}%)")
    if payload.ap_hi >= 140 or payload.ap_lo >= 90:
        suspicious_reasons.append(f"High blood pressure reading ({int(payload.ap_hi)}/{int(payload.ap_lo)} mmHg)")
    if payload.cp in (1, 2, 3):
        suspicious_reasons.append("Reported chest pain or discomfort")
    if payload.exang == 1:
        suspicious_reasons.append("Chest pain triggered by physical activity")
    if payload.smoke == 1:
        suspicious_reasons.append("Smoking is a major cardiovascular risk factor (medical evidence)")
    if payload.alco == 1:
        suspicious_reasons.append("Regular alcohol intake increases cardiovascular risk (medical evidence)")

    needs_clinic = len(suspicious_reasons) > 0

    recommended_tests: List[Dict[str, str]] = []
    if needs_clinic:
        recommended_tests = [
            {"feature": "restecg", "name": "Resting ECG", "reason": "Checks baseline heart electrical activity"},
            {"feature": "oldpeak", "name": "Exercise Stress Test (ST Depression)", "reason": "Measures heart response under exertion"},
            {"feature": "slope", "name": "Peak Exercise ST Slope", "reason": "Evaluates exercise ECG recovery pattern"},
            {"feature": "ca", "name": "Coronary Fluoroscopy (Major Vessels)", "reason": "Checks for narrowed coronary vessels"},
            {"feature": "thal", "name": "Thallium Stress Scan", "reason": "Assesses blood flow to heart muscle"},
        ]
        if not use_extended:
            recommended_tests.extend([
                {"feature": "chol", "name": "Serum Cholesterol (mg/dL)", "reason": "Not measured at home; needed for full clinical model"},
                {"feature": "fbs", "name": "Fasting Blood Sugar", "reason": "Not measured at home; checks diabetes-related risk"},
            ])

    summary_message = (
        "Some readings look suspicious. We recommend visiting a doctor for the clinical tests below, then returning for Stage 2 verification."
        if needs_clinic
        else "Your home check-in looks reassuring! Keep tracking your vitals regularly."
    )

    return HomeAssessmentResponse(
        mode_used=mode_used,
        bmi=bmi,
        predicted_class=pred_class,
        probability=round(prob, 4),
        probability_percentage=prob_pct,
        risk_tier=risk_tier,
        needs_clinic_followup=needs_clinic,
        suspicious_reasons=suspicious_reasons,
        recommended_clinical_tests=recommended_tests,
        summary_message=summary_message,
    )


@app.post("/api/clinical-compare", response_model=ClinicalComparisonResponse)
def clinical_compare(payload: ClinicalComparisonInput):
    """Stage 2: Run 13-feature clinical model and compare with the doctor's assessment."""
    if loaded_model is None:
        raise HTTPException(status_code=503, detail=model_load_error or "Clinical model not loaded.")

    row = {feat: getattr(payload, feat) for feat in FEATURE_NAMES}
    df = pd.DataFrame([row])
    prob = float(loaded_model.predict_proba(df)[0][1])
    pred_class = int(loaded_model.predict(df)[0])
    prob_pct = round(prob * 100.0, 2)

    if prob >= 0.65:
        model_tier = "High"
    elif prob >= 0.40:
        model_tier = "Moderate"
    else:
        model_tier = "Low"

    doc = (payload.doctor_assessment or "unknown").strip().lower()
    tier_rank = {"low": 0, "moderate": 1, "high": 2}
    model_rank = tier_rank[model_tier.lower()]

    if doc not in tier_rank:
        agreement_status = "no_doctor_input"
        comparison_summary = (
            f"Our 13-feature clinical model estimates {model_tier} Risk ({prob_pct}%). "
            "Add your doctor's assessment to compare results side-by-side."
        )
    else:
        doc_rank = tier_rank[doc]
        if doc_rank == model_rank:
            agreement_status = "agree"
            comparison_summary = (
                f"Both your doctor and our 13-feature model agree on {model_tier} Risk ({prob_pct}%)."
            )
        elif model_rank > doc_rank:
            agreement_status = "model_higher"
            comparison_summary = (
                f"Our model estimates a higher risk ({model_tier}, {prob_pct}%) than your doctor's assessment ({doc.title()}). "
                "Consider sharing these detailed metrics with your doctor for a follow-up discussion."
            )
        else:
            agreement_status = "doctor_higher"
            comparison_summary = (
                f"Your doctor's assessment ({doc.title()}) is more cautious than our model ({model_tier}, {prob_pct}%). "
                "Always prioritize your doctor's clinical judgment and follow their care plan."
            )

    return ClinicalComparisonResponse(
        predicted_class=pred_class,
        readable_result="Heart Disease Detected" if pred_class == 1 else "No Heart Disease Detected",
        probability=round(prob, 4),
        probability_percentage=prob_pct,
        risk_tier=model_tier,
        saved_to_db=False,
        encounter_id=None,
        doctor_assessment=doc,
        agreement_status=agreement_status,
        comparison_summary=comparison_summary,
    )


@app.post("/api/extract-report")
async def extract_medical_report(file: UploadFile = File(...)):
    """Extract medical feature values from an uploaded report image or PDF."""
    try:
        from backend.report_extractor import extract_text_from_bytes, parse_medical_report
    except ModuleNotFoundError:
        from report_extractor import extract_text_from_bytes, parse_medical_report

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        text = extract_text_from_bytes(content, file.filename or "", file.content_type or "")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read report file: {exc}")

    if not text:
        return {
            "extracted_text": "",
            "stage1_fields": {},
            "stage2_fields": {},
            "matched_labels": [],
            "detected_count": 0,
        }

    return parse_medical_report(text)




