"""Extract cardiovascular biomarkers from uploaded medical report images or PDFs."""

import io
import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image
from pypdf import PdfReader

_ocr_engine = None


def _get_ocr():
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _ocr_engine = RapidOCR()
    return _ocr_engine


def extract_text_from_bytes(content: bytes, filename: str, content_type: str = "") -> str:
    """Extract plain text from a PDF or image file."""
    lower_name = (filename or "").lower()
    is_pdf = lower_name.endswith(".pdf") or "pdf" in (content_type or "").lower()

    if is_pdf:
        reader = PdfReader(io.BytesIO(content))
        pages_text = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages_text).strip()

    image = Image.open(io.BytesIO(content)).convert("RGB")
    img_np = np.array(image)
    ocr = _get_ocr()
    result, _ = ocr(img_np)
    if not result:
        return ""
    lines = [item[1] for item in result if len(item) >= 2 and item[1]]
    return "\n".join(lines).strip()


def _find_float(pattern: str, text: str) -> Optional[float]:
    m = re.search(pattern, text, re.IGNORECASE)
    if not m:
        return None
    try:
        return float(m.group(1))
    except (ValueError, IndexError):
        return None


def parse_medical_report(text: str) -> Dict[str, Any]:
    """Parse raw OCR/PDF text into Stage 1 (home) and Stage 2 (clinical) fields."""
    stage1: Dict[str, Any] = {}
    stage2: Dict[str, Any] = {}
    matched_labels: List[str] = []

    # Age
    age = _find_float(r"(?:age|patient\s*age)\s*[:\-]?\s*(\d{1,3})\s*(?:yrs?|years?)?", text)
    if age is None:
        age = _find_float(r"\b(\d{2})\s*(?:yrs|years\s*old|y/o)\b", text)
    if age and 10 <= age <= 120:
        stage1["age_years"] = str(int(age))
        stage2["age"] = str(int(age))
        matched_labels.append("Age")

    # Sex / Gender
    if re.search(r"\b(?:sex|gender)\s*[:\-]?\s*(?:male|m\b)", text, re.I) or re.search(r"\b\d{2}\s*(?:yrs?|y/o)?\s*/\s*male\b", text, re.I):
        stage1["gender"] = "2"
        stage2["sex"] = "1.0"
        matched_labels.append("Sex (Male)")
    elif re.search(r"\b(?:sex|gender)\s*[:\-]?\s*(?:female|f\b)", text, re.I) or re.search(r"\b\d{2}\s*(?:yrs?|y/o)?\s*/\s*female\b", text, re.I):
        stage1["gender"] = "1"
        stage2["sex"] = "0.0"
        matched_labels.append("Sex (Female)")

    # Height (cm) & Weight (kg)
    height = _find_float(r"(?:height|ht)\s*[:\-]?\s*(\d{3}(?:\.\d+)?)\s*cm", text)
    if height and 120 <= height <= 220:
        stage1["height"] = str(round(height, 1))
        matched_labels.append("Height")

    weight = _find_float(r"(?:weight|wt)\s*[:\-]?\s*(\d{2,3}(?:\.\d+)?)\s*kg", text)
    if weight and 30 <= weight <= 200:
        stage1["weight"] = str(round(weight, 1))
        matched_labels.append("Weight")

    # Blood Pressure (e.g. BP: 140/90 or 140 / 90 mmHg)
    bp_match = re.search(
        r"(?:bp|blood\s*pressure|resting\s*bp|trestbps)\s*[:\-]?\s*(\d{2,3})\s*/\s*(\d{2,3})",
        text,
        re.IGNORECASE,
    )
    if bp_match:
        sys_bp = int(bp_match.group(1))
        dia_bp = int(bp_match.group(2))
        if 70 <= sys_bp <= 250 and 40 <= dia_bp <= 150 and sys_bp > dia_bp:
            stage1["ap_hi"] = str(sys_bp)
            stage1["ap_lo"] = str(dia_bp)
            stage2["trestbps"] = str(sys_bp)
            matched_labels.append(f"Blood Pressure ({sys_bp}/{dia_bp})")

    # Cholesterol (mg/dL)
    chol = _find_float(r"(?:total\s*cholesterol|serum\s*cholesterol|cholesterol|chol)\s*[:\-]?\s*(\d{2,3}(?:\.\d+)?)", text)
    if chol and 50 <= chol <= 650:
        stage2["chol"] = str(int(round(chol)))
        stage1["has_lab_kits"] = True
        stage1["cholesterol"] = "3" if chol >= 240 else "2" if chol >= 200 else "1"
        matched_labels.append(f"Cholesterol ({int(round(chol))} mg/dL)")

    # Fasting Blood Sugar / Glucose
    fbs_val = _find_float(r"(?:fasting\s*blood\s*sugar|fasting\s*glucose|fbs|glucose|blood\s*sugar)\s*[:\-]?\s*(\d{2,3}(?:\.\d+)?)", text)
    if fbs_val and 40 <= fbs_val <= 600:
        stage2["fbs"] = "1.0" if fbs_val > 120 else "0.0"
        stage1["has_lab_kits"] = True
        stage1["gluc"] = "3" if fbs_val >= 160 else "2" if fbs_val > 120 else "1"
        matched_labels.append(f"Glucose / FBS ({int(round(fbs_val))} mg/dL)")

    # Heart Rate / Max Heart Rate (thalach)
    hr = _find_float(r"(?:max(?:imum)?\s*heart\s*rate|thalach|heart\s*rate|pulse|hr)\s*[:\-]?\s*(\d{2,3})", text)
    if hr and 50 <= hr <= 250:
        stage1["thalach"] = str(int(hr))
        stage2["thalach"] = str(int(hr))
        matched_labels.append(f"Heart Rate ({int(hr)} bpm)")

    # ST Depression (oldpeak)
    oldpeak = _find_float(r"(?:st\s*depression|oldpeak)\s*[:\-]?\s*(\d+(?:\.\d+)?)", text)
    if oldpeak is not None and 0.0 <= oldpeak <= 10.0:
        stage2["oldpeak"] = str(oldpeak)
        matched_labels.append(f"ST Depression ({oldpeak} mm)")

    # Resting ECG (restecg)
    if re.search(r"(?:left\s*ventricular\s*hypertrophy|lvh)", text, re.I):
        stage2["restecg"] = "2.0"
        matched_labels.append("Resting ECG (LVH)")
    elif re.search(r"(?:st-?t\s*(?:wave)?\s*abnormality|t\s*wave\s*inversion)", text, re.I):
        stage2["restecg"] = "1.0"
        matched_labels.append("Resting ECG (ST-T Abnormality)")
    elif re.search(r"(?:resting\s*ecg|restecg)\s*[:\-]?\s*normal", text, re.I):
        stage2["restecg"] = "0.0"
        matched_labels.append("Resting ECG (Normal)")

    # Peak ST Slope
    if re.search(r"downsloping", text, re.I):
        stage2["slope"] = "3.0"
        matched_labels.append("ST Slope (Downsloping)")
    elif re.search(r"\bflat\b", text, re.I) and re.search(r"slope|st", text, re.I):
        stage2["slope"] = "2.0"
        matched_labels.append("ST Slope (Flat)")
    elif re.search(r"upsloping", text, re.I):
        stage2["slope"] = "1.0"
        matched_labels.append("ST Slope (Upsloping)")

    # Exercise-Induced Angina (exang)
    if re.search(r"(?:exercise[\s\-]*induced\s*angina|exang)\s*[:\-]?\s*(?:yes|positive|present)", text, re.I):
        stage1["exang"] = "1"
        stage2["exang"] = "1.0"
        matched_labels.append("Exercise Angina (Yes)")
    elif re.search(r"(?:exercise[\s\-]*induced\s*angina|exang)\s*[:\-]?\s*(?:no|negative|absent)", text, re.I):
        stage1["exang"] = "0"
        stage2["exang"] = "0.0"
        matched_labels.append("Exercise Angina (No)")

    # Major vessels (ca)
    ca_val = _find_float(r"(?:major\s*vessels|fluoroscopy\s*vessels|ca)\s*[:\-]?\s*([0-3])", text)
    if ca_val is not None:
        stage2["ca"] = f"{int(ca_val)}.0"
        matched_labels.append(f"Major Vessels ({int(ca_val)})")

    # Thalassemia (thal)
    if re.search(r"reversible\s*defect", text, re.I):
        stage2["thal"] = "7.0"
        matched_labels.append("Thallium (Reversible Defect)")
    elif re.search(r"fixed\s*defect", text, re.I):
        stage2["thal"] = "6.0"
        matched_labels.append("Thallium (Fixed Defect)")

    return {
        "extracted_text": text[:2000],
        "stage1_fields": stage1,
        "stage2_fields": stage2,
        "matched_labels": matched_labels,
        "detected_count": len(matched_labels),
    }
