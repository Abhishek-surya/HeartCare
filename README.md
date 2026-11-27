# HeartCare — Patient-First Two-Stage Heart Health Platform

A patient-facing cardiovascular risk assessment platform built with **FastAPI**, **React (Vite)**, **scikit-learn**, and **SQLite**. It enables patients to monitor their heart health regularly at home, get clear guidance on which clinical tests to request if anything looks suspicious, compare the 13-feature clinical ML model side-by-side with their doctor's assessment, and auto-fill biomarkers by scanning or uploading medical reports.

---

## Key Features

### 1. Stage 1 — Regular Home Check-In (`/api/home-assess`)
- Trained on **68,610 cleaned, balanced records** (~50.5% / ~49.5%) from the Kaggle Cardiovascular Disease dataset (`data/cardio_train.csv` → `data/cardio_cleaned.csv`).
- **Dual-Mode Assessment:**
  - **Basic Mode (No Lab Kits):** Uses 8 home-measurable features (`age_years`, `gender`, `height`, `weight`, `bmi`, `ap_hi`, `ap_lo`, `active`) — **72.67% accuracy, 0.7895 ROC-AUC**.
  - **Extended Mode (With Home Kits):** Includes `cholesterol` and `gluc` when the patient has a home glucometer / cholesterol kit — **73.49% accuracy, 0.8007 ROC-AUC**.
- **Domain-Knowledge Lifestyle Flags:** Collects smoking (`smoke`) and alcohol (`alco`) status as evidence-based risk warnings without introducing dataset confounding bias into the ML score.
- **Triage & Clinic Checklist:** If readings or symptoms (`cp`, `exang`, BP ≥ 140/90, or risk ≥ 40%) look suspicious, the app recommends seeing a doctor and lists the exact Stage 2 clinical tests to ask for (`restecg`, `oldpeak`, `slope`, `ca`, `thal`, plus `chol`/`fbs` if not measured at home).

### 2. Stage 2 — Clinical Verification & Doctor Comparison (`/api/clinical-compare` & `/predict`)
- Pre-fills shared demographics, blood pressure, heart rate, and symptoms from Stage 1.
- Evaluates all **13 clinical features** using the Cleveland Heart Disease ML pipeline (`models/best_model_pipeline.joblib`).
- **Model vs. Doctor Side-by-Side Comparison:** Patients can enter their doctor's assessment (`low`, `moderate`, `high`, or `unknown`) and notes to see whether the model and doctor agree (`agree`, `model_higher`, `doctor_higher`).
- Includes **Explainable AI (XAI) Feature Attribution**, a **What-If Simulator**, and a **1-page formal hospital-style print/PDF report**.

### 3. Medical Report Photo & PDF Scanner (`/api/extract-report`)
- Patients can **take a photo** or **upload an image/PDF** (JPG, PNG, WEBP, PDF) of their lab report on both Stage 1 and Stage 2.
- Uses **RapidOCR** (`rapidocr-onnxruntime`) and **pypdf** to extract biomarkers (`age`, `sex`, `BP`, `cholesterol`, `glucose/FBS`, `heart rate`, `oldpeak`, `restecg`, `slope`, `exang`, `ca`, `thal`) and auto-fill the form.

### 4. Patient Accounts, History & Persistence
- **Google OAuth Sign-In** and per-user session state.
- **Dedicated Local SQLite Database** (`heartcare_patient.db`) for storing encounters and longitudinal visit history.
- **Dark / Light Theme**, **Reference Ranges**, and **Heart Health Tips**.

---

## Project Structure

```text
HeartCare/
├── backend/
│   ├── main.py               # FastAPI app (/api/home-assess, /api/clinical-compare, /api/extract-report, /predict)
│   ├── report_extractor.py   # RapidOCR + pypdf medical report parser
│   ├── schemas.py            # Pydantic request/response schemas
│   ├── database.py           # Dedicated SQLite config (heartcare_patient.db)
│   ├── models.py, crud.py, auth.py
├── training/
│   └── train_home_models.py  # Cleans cardio_train.csv & trains Stage 1 Basic/Extended pipelines
├── models/
│   ├── home_basic_pipeline.joblib
│   ├── home_extended_pipeline.joblib
│   └── best_model_pipeline.joblib
├── data/
│   ├── cardio_train.csv
│   ├── cardio_cleaned.csv
│   └── processed.cleveland.data
├── frontend/
│   └── src/
│       ├── App.jsx
│       └── components/
│           ├── HomeAssessmentPage.jsx  # Stage 1 Home Check-In UI
│           ├── AssessmentPage.jsx      # Stage 2 Clinical & Doctor Comparison UI
│           ├── ReportScanner.jsx       # Camera / File Upload OCR scanner
│           ├── ResultsPage.jsx         # Results + Doctor Comparison + 1-Page Hospital Print Report
│           ├── HistoryPage.jsx         # Longitudinal patient visit history
│           └── ...
├── requirements.txt
└── start_backend.sh
```

---

## Local Setup & Running

### 1. Backend (FastAPI)
```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt -r backend/requirements.txt
.venv/bin/pip install python-multipart pypdf rapidocr-onnxruntime

# Optional: retrain Stage 1 models from data/cardio_train.csv
.venv/bin/python training/train_home_models.py

# Start backend server on http://127.0.0.1:8000
./start_backend.sh
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Disclaimer
HeartCare is an AI-assisted educational and second-opinion screening tool. It is **not** a medical diagnosis and should never replace evaluation by a qualified physician.
