"""Preprocess the Kaggle 70k Cardiovascular Disease dataset and train Stage 1 home models."""

from pathlib import Path
import joblib
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import accuracy_score, classification_report, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
RAW_PATH = ROOT / "data" / "cardio_train.csv"
CLEANED_PATH = ROOT / "data" / "cardio_cleaned.csv"
MODELS_DIR = ROOT / "models"

BASIC_FEATURES = [
    "age_years",
    "gender",
    "height",
    "weight",
    "bmi",
    "ap_hi",
    "ap_lo",
    "active",
]

EXTENDED_FEATURES = [
    "age_years",
    "gender",
    "height",
    "weight",
    "bmi",
    "ap_hi",
    "ap_lo",
    "cholesterol",
    "gluc",
    "active",
]


def load_and_clean(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path, sep=";")
    if "id" in df.columns:
        df = df.drop(columns=["id"])

    df["age_years"] = (df["age"] / 365.25).round(1)
    df = df.drop(columns=["age"])

    # Filter realistic medical bounds
    mask = (
        df["height"].between(120, 220)
        & df["weight"].between(30, 200)
        & df["ap_hi"].between(70, 250)
        & df["ap_lo"].between(40, 150)
        & (df["ap_hi"] > df["ap_lo"])
    )
    cleaned = df.loc[mask].copy()
    cleaned["bmi"] = (cleaned["weight"] / ((cleaned["height"] / 100.0) ** 2)).round(2)
    return cleaned


def train_and_save(df: pd.DataFrame, features: list[str], out_path: Path, label: str) -> None:
    X = df[features]
    y = df["cardio"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "clf",
                HistGradientBoostingClassifier(
                    max_iter=250,
                    learning_rate=0.05,
                    max_depth=6,
                    random_state=42,
                ),
            ),
        ]
    )
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    y_prob = pipeline.predict_proba(X_test)[:, 1]
    acc = accuracy_score(y_test, y_pred)
    auc = roc_auc_score(y_test, y_prob)

    print(f"\n=== {label} ===")
    print(f"Features ({len(features)}): {features}")
    print(f"Accuracy: {acc:.4f} | ROC-AUC: {auc:.4f}")
    print(classification_report(y_test, y_pred, digits=4))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, out_path)
    print(f"Saved model to {out_path}")


def main() -> None:
    df = load_and_clean(RAW_PATH)
    print(f"Cleaned dataset shape: {df.shape}")
    print("Class distribution:\n", df["cardio"].value_counts(normalize=True).round(4))

    df.to_csv(CLEANED_PATH, index=False)
    print(f"Saved cleaned dataset to {CLEANED_PATH}")

    train_and_save(
        df,
        BASIC_FEATURES,
        MODELS_DIR / "home_basic_pipeline.joblib",
        "Stage 1 Mode A: Home Basic (No Lab Kits)",
    )
    train_and_save(
        df,
        EXTENDED_FEATURES,
        MODELS_DIR / "home_extended_pipeline.joblib",
        "Stage 1 Mode B: Home Extended (With Glucose & Cholesterol)",
    )


if __name__ == "__main__":
    main()
