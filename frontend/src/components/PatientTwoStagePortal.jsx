import React, { useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const INITIAL_HOME = {
  age_years: "",
  gender: "",
  height: "",
  weight: "",
  ap_hi: "",
  ap_lo: "",
  smoke: "0",
  alco: "0",
  active: "1",
  has_lab_kits: false,
  cholesterol: "1",
  gluc: "1",
  cp: "4",
  exang: "0",
  thalach: "",
};

const INITIAL_CLINICAL = {
  age: "",
  sex: "",
  cp: "4",
  trestbps: "",
  chol: "",
  fbs: "",
  restecg: "",
  thalach: "",
  exang: "0",
  oldpeak: "",
  slope: "",
  ca: "",
  thal: "",
  doctor_assessment: "unknown",
  doctor_notes: "",
};

/* ─── Helpers ───────────────────────────────────────────────────────── */

function getBpBadge(sys, dia) {
  const s = parseFloat(sys), d = parseFloat(dia);
  if (!s || !d) return null;
  if (s >= 140 || d >= 90) return <span className="field-badge high">High BP</span>;
  if (s >= 120 || d >= 80) return <span className="field-badge caution">Elevated</span>;
  return <span className="field-badge healthy">Normal</span>;
}

function getBmiBadge(h, w) {
  const height = parseFloat(h), weight = parseFloat(w);
  if (!height || !weight) return null;
  const bmi = weight / ((height / 100) ** 2);
  if (bmi >= 30) return <span className="field-badge high">Obese ({bmi.toFixed(1)})</span>;
  if (bmi >= 25) return <span className="field-badge caution">Overweight ({bmi.toFixed(1)})</span>;
  if (bmi >= 18.5) return <span className="field-badge healthy">Normal ({bmi.toFixed(1)})</span>;
  return <span className="field-badge caution">Underweight ({bmi.toFixed(1)})</span>;
}

function getHrBadge(val) {
  if (!val) return null;
  const n = parseFloat(val);
  if (n < 60) return <span className="field-badge caution">Low</span>;
  if (n > 100) return <span className="field-badge caution">Elevated</span>;
  return <span className="field-badge healthy">Normal</span>;
}

function Field({ id, label, hint, liveBadge, error, full, children }) {
  return (
    <div className={`form-group ${full ? "full" : ""}`}>
      <div className="field-header">
        <label htmlFor={id}>{label}</label>
        {liveBadge}
      </div>
      {hint && <span className="hint">{hint}</span>}
      {children}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

/* ─── RiskGauge (reused from existing design) ───────────────────────── */

function RiskGauge({ probabilityPercentage }) {
  const pct = Math.max(0, Math.min(100, probabilityPercentage));
  return (
    <div className="risk-gauge-container">
      <div className="risk-gauge-header">
        <span>Risk Probability</span>
        <strong>{pct}%</strong>
      </div>
      <div className="risk-gauge-track">
        <div className="gauge-segment gauge-low">Low</div>
        <div className="gauge-segment gauge-med">Moderate</div>
        <div className="gauge-segment gauge-high">High</div>
        <div className="gauge-pointer" style={{ left: `${pct}%` }} />
      </div>
      <div className="risk-gauge-scale-labels">
        <span>0%</span>
        <span>35%</span>
        <span>65%</span>
        <span>100%</span>
      </div>
    </div>
  );
}

/* ─── SVG Heart Art ─────────────────────────────────────────────────── */

function HeartArt() {
  return (
    <svg viewBox="0 0 200 200" className="heart-art compact" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="hg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#99f6e4" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <path
        d="M100 180 C60 140 10 110 10 70 C10 30 50 10 70 10 C85 10 95 20 100 35 C105 20 115 10 130 10 C150 10 190 30 190 70 C190 110 140 140 100 180Z"
        fill="url(#hg)"
        opacity="0.85"
      />
      <path
        d="M30 100 L50 100 L60 80 L75 130 L90 60 L105 120 L115 90 L130 100 L170 100"
        stroke="#ffffff"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      />
    </svg>
  );
}

/* ─── SAMPLE PROFILES ──────────────────────────────────────────────── */

const SAMPLE_PROFILES = {
  healthy: {
    age_years: "35", gender: "2", height: "175", weight: "72",
    ap_hi: "115", ap_lo: "75", smoke: "0", alco: "0", active: "1",
    has_lab_kits: false, cholesterol: "1", gluc: "1",
    cp: "4", exang: "0", thalach: "160",
  },
  atRisk: {
    age_years: "58", gender: "2", height: "170", weight: "92",
    ap_hi: "148", ap_lo: "95", smoke: "1", alco: "1", active: "0",
    has_lab_kits: true, cholesterol: "3", gluc: "2",
    cp: "2", exang: "1", thalach: "120",
  },
};

/* ═══════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════════ */

export default function PatientTwoStagePortal() {
  const [stage, setStage] = useState(1);
  const [homeForm, setHomeForm] = useState(INITIAL_HOME);
  const [homeResult, setHomeResult] = useState(null);
  const [clinicalForm, setClinicalForm] = useState(INITIAL_CLINICAL);
  const [clinicalResult, setClinicalResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleHomeChange = (e) => {
    const { name, value, type, checked } = e.target;
    setHomeForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const handleClinicalChange = (e) => {
    const { name, value } = e.target;
    setClinicalForm((prev) => ({ ...prev, [name]: value }));
  };

  const loadSample = (key) => {
    if (SAMPLE_PROFILES[key]) {
      setHomeForm(SAMPLE_PROFILES[key]);
      setError("");
    }
  };

  /* ─── Stage 1: Home Assessment ──────────────────────────────────── */

  const submitHomeAssessment = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        age_years: Number(homeForm.age_years),
        gender: Number(homeForm.gender),
        height: Number(homeForm.height),
        weight: Number(homeForm.weight),
        ap_hi: Number(homeForm.ap_hi),
        ap_lo: Number(homeForm.ap_lo),
        smoke: Number(homeForm.smoke),
        alco: Number(homeForm.alco),
        active: Number(homeForm.active),
        has_lab_kits: homeForm.has_lab_kits,
        cholesterol: homeForm.has_lab_kits ? Number(homeForm.cholesterol) : null,
        gluc: homeForm.has_lab_kits ? Number(homeForm.gluc) : null,
        cp: Number(homeForm.cp),
        exang: Number(homeForm.exang),
        thalach: homeForm.thalach ? Number(homeForm.thalach) : null,
      };
      const res = await fetch(`${API_BASE}/api/home-assess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Home assessment failed");
      }
      setHomeResult(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /* ─── Bridge Stage 1 → Stage 2 ─────────────────────────────────── */

  const goToStage2 = () => {
    setClinicalForm((prev) => ({
      ...prev,
      age: homeForm.age_years,
      sex: Number(homeForm.gender) === 2 ? "1" : "0",
      trestbps: homeForm.ap_hi,
      cp: homeForm.cp,
      exang: homeForm.exang,
      thalach: homeForm.thalach || "150",
    }));
    setStage(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* ─── Stage 2: Clinical Comparison ──────────────────────────────── */

  const submitClinicalComparison = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        age: Number(clinicalForm.age),
        sex: Number(clinicalForm.sex),
        cp: Number(clinicalForm.cp),
        trestbps: Number(clinicalForm.trestbps),
        chol: Number(clinicalForm.chol),
        fbs: Number(clinicalForm.fbs),
        restecg: Number(clinicalForm.restecg),
        thalach: Number(clinicalForm.thalach),
        exang: Number(clinicalForm.exang),
        oldpeak: Number(clinicalForm.oldpeak),
        slope: Number(clinicalForm.slope),
        ca: Number(clinicalForm.ca),
        thal: Number(clinicalForm.thal),
        doctor_assessment: clinicalForm.doctor_assessment,
        doctor_notes: clinicalForm.doctor_notes,
      };
      const res = await fetch(`${API_BASE}/api/clinical-compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Clinical comparison failed");
      }
      setClinicalResult(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /* ═══════════════════════════════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════════════════════════════ */

  return (
    <div className="app">
      {/* ── Topbar ────────────────────────────────────────────────── */}
      <header className="topbar">
        <div className="topbar-main-bar">
          <button type="button" className="brand" onClick={() => { setStage(1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            <div className="brand-mark">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.42 4.58a5.4 5.4 0 00-7.65 0L12 5.36l-.77-.78a5.4 5.4 0 00-7.65 7.65l.78.77L12 20.64l7.64-7.64.78-.77a5.4 5.4 0 000-7.65z" />
              </svg>
            </div>
            <div className="brand-text-group">
              <span className="brand-name">HeartCare</span>
              <span className="brand-sub">Patient Self-Assessment</span>
            </div>
          </button>

          <div className="topbar-actions">
            <span style={{ fontSize: "0.8rem", color: "var(--text-subtle)", fontWeight: 600 }}>
              {new Date().toLocaleDateString(undefined, { dateStyle: "medium" })}
            </span>
          </div>
        </div>

        <nav className="nav">
          <button
            type="button"
            className={`nav-link ${stage === 1 ? "active" : ""}`}
            onClick={() => setStage(1)}
          >
            🏠 Home Check-In
          </button>
          <button
            type="button"
            className={`nav-link ${stage === 2 ? "active" : ""}`}
            onClick={() => setStage(2)}
          >
            🏥 Clinic &amp; Doctor Comparison
          </button>
        </nav>
      </header>

      <main className="main wide">
        {/* ── STAGE 1: Home Check-In ──────────────────────────────── */}
        {stage === 1 && (
          <>
            {/* Hero Panel */}
            <div className="hero-panel">
              <div>
                <p className="eyebrow" style={{ color: "#99f6e4" }}>Regular Heart Health Monitoring</p>
                <h1>Check Your Heart Health at Home</h1>
                <p className="lead">
                  Enter your vitals from home devices (BP monitor, scale, smartwatch) and lifestyle habits.
                  We&apos;ll assess your cardiovascular risk and guide you if you need a doctor visit.
                </p>
                <div className="hero-actions">
                  <button type="button" className="btn-primary" onClick={() => document.getElementById("home-form")?.scrollIntoView({ behavior: "smooth" })}>
                    Start Check-In
                  </button>
                  <button type="button" className="btn-secondary" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)" }} onClick={() => loadSample("healthy")}>
                    Try Healthy Sample
                  </button>
                  <button type="button" className="btn-secondary" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)" }} onClick={() => loadSample("atRisk")}>
                    Try At-Risk Sample
                  </button>
                </div>
              </div>
              <div className="hero-visual">
                <HeartArt />
              </div>
            </div>

            {/* Previous result banner */}
            {homeResult && (
              <div className={`status-banner ${homeResult.risk_tier === "Low" ? "stable" : "attention"}`}>
                <div className="banner-content">
                  <span>
                    Latest Home Assessment:{" "}
                    <strong>
                      {homeResult.risk_tier} Risk ({homeResult.probability_percentage}%)
                    </strong>
                    {" · "}Mode: {homeResult.mode_used === "extended" ? "Extended (Home Kits)" : "Basic"}
                  </span>
                  {homeResult.needs_clinic_followup && (
                    <button type="button" className="btn-chip" onClick={goToStage2}>
                      Go to Stage 2 →
                    </button>
                  )}
                </div>
              </div>
            )}

            {error && <div className="alert-error" role="alert">{error}</div>}

            {/* Home Assessment Form */}
            <section id="home-form" className="card assessment-card">
              <p className="eyebrow">Stage 1 · Home Self-Assessment</p>
              <h1 className="section-title">Home Vitals &amp; Lifestyle</h1>
              <p className="section-intro">
                Enter measurements from your home devices. Toggle the home kit option if you have a glucometer or cholesterol test kit.
              </p>

              {/* Lab Kit Toggle */}
              <div className="demo-bar">
                <span className="demo-bar-label">Home Lab Kits:</span>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, cursor: "pointer", fontSize: "0.88rem" }}>
                  <input
                    type="checkbox"
                    name="has_lab_kits"
                    checked={homeForm.has_lab_kits}
                    onChange={handleHomeChange}
                    style={{ width: 18, height: 18, accentColor: "var(--primary)" }}
                  />
                  I have a glucometer &amp; cholesterol test kit
                </label>
              </div>

              <form onSubmit={submitHomeAssessment} noValidate>
                {/* Demographics */}
                <div className="field-group">
                  <h2>Demographics &amp; Body Measurements</h2>
                  <div className="form-grid">
                    <Field id="age_years" label="Age (years)" hint="Your current age">
                      <input id="age_years" name="age_years" type="number" min="10" max="120" placeholder="e.g. 45" value={homeForm.age_years} onChange={handleHomeChange} required />
                    </Field>
                    <Field id="gender" label="Gender" hint="Biological sex for cardiovascular risk baseline">
                      <select id="gender" name="gender" value={homeForm.gender} onChange={handleHomeChange} required>
                        <option value="">Select gender...</option>
                        <option value="1">Female</option>
                        <option value="2">Male</option>
                      </select>
                    </Field>
                    <Field id="height" label="Height (cm)" hint="Measured with a tape measure" liveBadge={getBmiBadge(homeForm.height, homeForm.weight)}>
                      <input id="height" name="height" type="number" min="120" max="220" placeholder="e.g. 170" value={homeForm.height} onChange={handleHomeChange} required />
                    </Field>
                    <Field id="weight" label="Weight (kg)" hint="Measured with a home scale">
                      <input id="weight" name="weight" type="number" min="30" max="200" placeholder="e.g. 75" value={homeForm.weight} onChange={handleHomeChange} required />
                    </Field>
                  </div>
                </div>

                {/* Vitals */}
                <div className="field-group">
                  <h2>Blood Pressure &amp; Heart Rate</h2>
                  <div className="form-grid">
                    <Field id="ap_hi" label="Systolic BP (mmHg)" hint="Upper reading from BP monitor" liveBadge={getBpBadge(homeForm.ap_hi, homeForm.ap_lo)}>
                      <input id="ap_hi" name="ap_hi" type="number" min="70" max="250" placeholder="e.g. 120" value={homeForm.ap_hi} onChange={handleHomeChange} required />
                    </Field>
                    <Field id="ap_lo" label="Diastolic BP (mmHg)" hint="Lower reading from BP monitor">
                      <input id="ap_lo" name="ap_lo" type="number" min="40" max="150" placeholder="e.g. 80" value={homeForm.ap_lo} onChange={handleHomeChange} required />
                    </Field>
                    <Field id="thalach" label="Heart Rate (bpm)" hint="From smartwatch, fitness tracker, or pulse oximeter" liveBadge={getHrBadge(homeForm.thalach)}>
                      <input id="thalach" name="thalach" type="number" min="50" max="250" placeholder="e.g. 72" value={homeForm.thalach} onChange={handleHomeChange} />
                    </Field>
                  </div>
                </div>

                {/* Lab Kits (conditional) */}
                {homeForm.has_lab_kits && (
                  <div className="field-group">
                    <h2>Home Lab Kit Results</h2>
                    <div className="form-grid">
                      <Field id="cholesterol" label="Cholesterol Level" hint="From home cholesterol test strip">
                        <select id="cholesterol" name="cholesterol" value={homeForm.cholesterol} onChange={handleHomeChange}>
                          <option value="1">Normal</option>
                          <option value="2">Above Normal</option>
                          <option value="3">Well Above Normal</option>
                        </select>
                      </Field>
                      <Field id="gluc" label="Glucose Level" hint="From home glucometer reading">
                        <select id="gluc" name="gluc" value={homeForm.gluc} onChange={handleHomeChange}>
                          <option value="1">Normal</option>
                          <option value="2">Above Normal</option>
                          <option value="3">Well Above Normal</option>
                        </select>
                      </Field>
                    </div>
                  </div>
                )}

                {/* Symptoms */}
                <div className="field-group">
                  <h2>Symptoms &amp; Lifestyle</h2>
                  <div className="form-grid">
                    <Field id="cp" label="Chest Pain Type" full hint="Have you experienced any chest pain or discomfort recently?">
                      <select id="cp" name="cp" value={homeForm.cp} onChange={handleHomeChange}>
                        <option value="4">None / Asymptomatic</option>
                        <option value="1">Typical Angina (pressure during exertion)</option>
                        <option value="2">Atypical Angina (unusual location or duration)</option>
                        <option value="3">Non-anginal Pain (sharp, brief, or positional)</option>
                      </select>
                    </Field>
                    <Field id="exang" label="Chest Pain During Exercise?" hint="Do you experience chest discomfort during physical activity?">
                      <select id="exang" name="exang" value={homeForm.exang} onChange={handleHomeChange}>
                        <option value="0">No</option>
                        <option value="1">Yes</option>
                      </select>
                    </Field>
                    <Field id="smoke" label="Do you smoke?" hint="Current smoking status">
                      <select id="smoke" name="smoke" value={homeForm.smoke} onChange={handleHomeChange}>
                        <option value="0">No</option>
                        <option value="1">Yes</option>
                      </select>
                    </Field>
                    <Field id="alco" label="Regular alcohol intake?" hint="Do you consume alcohol regularly?">
                      <select id="alco" name="alco" value={homeForm.alco} onChange={handleHomeChange}>
                        <option value="0">No</option>
                        <option value="1">Yes</option>
                      </select>
                    </Field>
                    <Field id="active" label="Physically active?" hint="Regular exercise or physical activity">
                      <select id="active" name="active" value={homeForm.active} onChange={handleHomeChange}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </Field>
                  </div>
                </div>

                <button type="submit" className="btn-primary btn-full" disabled={loading}>
                  {loading ? "Analyzing Your Vitals..." : "Run Home Heart Assessment"}
                </button>
                <p className="form-submit-note">
                  Your home vitals will be analyzed by our AI model trained on 70,000+ cardiovascular records to estimate your heart health risk.
                </p>
              </form>
            </section>

            {/* ── Home Result ─────────────────────────────────────── */}
            {homeResult && (
              <section className="card results-card">
                <div className="results-header">
                  <span className={`result-target-badge ${homeResult.predicted_class === 1 ? "target-disease" : "target-no-disease"}`}>
                    {homeResult.risk_tier} Risk — {homeResult.predicted_class === 1 ? "Elevated Risk Detected" : "No Significant Risk"}
                  </span>
                  <div className="results-header-actions">
                    <span className="results-date">
                      {new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </div>
                </div>

                {/* Hero Card */}
                <div className={`prediction-hero ${homeResult.predicted_class === 1 ? "hero-disease" : "hero-no-disease"}`}>
                  <div className="prediction-hero-text">
                    <p className="prediction-eyebrow">Home Assessment Result</p>
                    <h1 className="prediction-headline">
                      {homeResult.risk_tier === "High"
                        ? "Elevated Cardiovascular Risk Detected"
                        : homeResult.risk_tier === "Moderate"
                        ? "Moderate Cardiovascular Risk"
                        : "Heart Health Looks Good"}
                    </h1>
                    <p className="prediction-subheadline">
                      Mode: <strong>{homeResult.mode_used === "extended" ? "Extended (Home Lab Kits)" : "Basic (No Lab Kits)"}</strong>
                      {" · "}BMI: <strong>{homeResult.bmi}</strong>
                    </p>
                  </div>
                  <div className="prediction-hero-metric">
                    <span className="metric-label">Risk Probability</span>
                    <span className="metric-value">{homeResult.probability_percentage}%</span>
                    <span className={`metric-tag ${homeResult.predicted_class === 1 ? "tag-high" : "tag-low"}`}>
                      {homeResult.risk_tier}
                    </span>
                  </div>
                </div>

                <RiskGauge probabilityPercentage={homeResult.probability_percentage} />

                {/* Summary Message */}
                <div className="clinical-interpretation-box">
                  <h3>Assessment Summary</h3>
                  <p>{homeResult.summary_message}</p>
                </div>

                {/* Flagged Findings */}
                {homeResult.suspicious_reasons.length > 0 && (
                  <div className="card" style={{ borderLeft: "4px solid var(--hazard)", marginBottom: 20 }}>
                    <p className="eyebrow" style={{ color: "var(--hazard)" }}>⚠ Flagged Findings</p>
                    <ul style={{ paddingLeft: 20, marginTop: 8 }}>
                      {homeResult.suspicious_reasons.map((r, i) => (
                        <li key={i} style={{ marginBottom: 6, color: "var(--text-main)", fontSize: "0.92rem" }}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Recommended Clinical Tests */}
                {homeResult.needs_clinic_followup && homeResult.recommended_clinical_tests.length > 0 && (
                  <div className="card" style={{ borderLeft: "4px solid var(--warn)", background: "var(--warn-bg)" }}>
                    <p className="eyebrow" style={{ color: "var(--warn)" }}>Recommended Clinical Tests</p>
                    <p style={{ color: "var(--text-main)", fontSize: "0.92rem", marginBottom: 12 }}>
                      Please ask your doctor about the following tests during your next visit:
                    </p>
                    <div style={{ display: "grid", gap: 8 }}>
                      {homeResult.recommended_clinical_tests.map((t) => (
                        <div
                          key={t.feature}
                          style={{
                            background: "var(--bg-card)",
                            border: "1px solid var(--warn-border)",
                            borderRadius: 10,
                            padding: "10px 14px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 6,
                          }}
                        >
                          <div>
                            <strong style={{ color: "var(--text-heading)", fontSize: "0.92rem" }}>{t.name}</strong>
                            <span style={{ color: "var(--text-subtle)", fontSize: "0.78rem", marginLeft: 8 }}>({t.feature})</span>
                          </div>
                          <span style={{ color: "var(--text-muted)", fontSize: "0.84rem" }}>{t.reason}</span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="btn-primary"
                      onClick={goToStage2}
                      style={{ marginTop: 16, width: "100%" }}
                    >
                      I Have My Clinic Results → Proceed to Stage 2
                    </button>
                  </div>
                )}

                {/* Low risk reassurance */}
                {!homeResult.needs_clinic_followup && (
                  <div className="status-banner stable">
                    ✓ Your home vitals look reassuring. Keep checking regularly to monitor trends over time.
                  </div>
                )}

                <div className="disclaimer-footer" style={{ marginTop: 20, padding: "12px 16px", background: "var(--bg-card-alt)", borderRadius: 10, fontSize: "0.82rem", color: "var(--text-subtle)" }}>
                  <strong>Disclaimer:</strong> This is an AI-assisted screening tool, not a medical diagnosis.
                  Always consult a qualified healthcare professional for medical decisions.
                </div>
              </section>
            )}
          </>
        )}

        {/* ── STAGE 2: Clinical Comparison ────────────────────────── */}
        {stage === 2 && (
          <>
            {error && <div className="alert-error" role="alert">{error}</div>}

            <section className="card assessment-card">
              <p className="eyebrow">Stage 2 · Clinical Verification</p>
              <h1 className="section-title">Clinical Results &amp; Doctor Comparison</h1>
              <p className="section-intro">
                Enter the clinical test results from your doctor visit and your doctor&apos;s assessment.
                Our 13-feature clinical model will provide a second opinion and compare with your doctor&apos;s findings.
              </p>

              <form onSubmit={submitClinicalComparison} noValidate>
                {/* Pre-filled from Stage 1 */}
                <div className="field-group">
                  <h2>Patient Demographics (from Home Check-In)</h2>
                  <div className="form-grid">
                    <Field id="c-age" label="Age (years)" hint="Carried forward from Stage 1">
                      <input id="c-age" name="age" type="number" min="1" max="120" value={clinicalForm.age} onChange={handleClinicalChange} required />
                    </Field>
                    <Field id="c-sex" label="Biological Sex" hint="0 = Female, 1 = Male">
                      <select id="c-sex" name="sex" value={clinicalForm.sex} onChange={handleClinicalChange} required>
                        <option value="">Select sex...</option>
                        <option value="0">Female (0)</option>
                        <option value="1">Male (1)</option>
                      </select>
                    </Field>
                    <Field id="c-trestbps" label="Resting Blood Pressure (mm Hg)" hint="Systolic pressure at rest">
                      <input id="c-trestbps" name="trestbps" type="number" min="50" max="260" value={clinicalForm.trestbps} onChange={handleClinicalChange} required />
                    </Field>
                    <Field id="c-thalach" label="Max Heart Rate (bpm)" hint="Peak heart rate during exercise">
                      <input id="c-thalach" name="thalach" type="number" min="50" max="250" value={clinicalForm.thalach} onChange={handleClinicalChange} required />
                    </Field>
                    <Field id="c-cp" label="Chest Pain Type (cp)" full hint="Symptoms experienced">
                      <select id="c-cp" name="cp" value={clinicalForm.cp} onChange={handleClinicalChange}>
                        <option value="4">4 — Asymptomatic</option>
                        <option value="1">1 — Typical Angina</option>
                        <option value="2">2 — Atypical Angina</option>
                        <option value="3">3 — Non-anginal Pain</option>
                      </select>
                    </Field>
                    <Field id="c-exang" label="Exercise-Induced Angina" hint="Chest pain during exertion">
                      <select id="c-exang" name="exang" value={clinicalForm.exang} onChange={handleClinicalChange}>
                        <option value="0">No (0)</option>
                        <option value="1">Yes (1)</option>
                      </select>
                    </Field>
                  </div>
                </div>

                {/* Clinical Lab Results */}
                <div className="field-group">
                  <h2>Serum Biomarkers &amp; Lab Results</h2>
                  <div className="form-grid">
                    <Field id="c-chol" label="Serum Cholesterol (mg/dL)" hint="Total serum cholesterol from lab">
                      <input id="c-chol" name="chol" type="number" min="50" max="650" placeholder="e.g. 240" value={clinicalForm.chol} onChange={handleClinicalChange} required />
                    </Field>
                    <Field id="c-fbs" label="Fasting Blood Sugar > 120 mg/dL" hint="Glycemic threshold indicator">
                      <select id="c-fbs" name="fbs" value={clinicalForm.fbs} onChange={handleClinicalChange} required>
                        <option value="">Select...</option>
                        <option value="0">No — ≤ 120 mg/dL (Normal)</option>
                        <option value="1">Yes — &gt; 120 mg/dL (Elevated)</option>
                      </select>
                    </Field>
                  </div>
                </div>

                {/* Cardiac Diagnostic Tests */}
                <div className="field-group">
                  <h2>Cardiac Diagnostic Tests</h2>
                  <div className="form-grid">
                    <Field id="c-restecg" label="Resting ECG" hint="Baseline 12-lead electrocardiogram">
                      <select id="c-restecg" name="restecg" value={clinicalForm.restecg} onChange={handleClinicalChange} required>
                        <option value="">Select resting ECG...</option>
                        <option value="0">0 — Normal</option>
                        <option value="1">1 — ST-T Wave Abnormality</option>
                        <option value="2">2 — Left Ventricular Hypertrophy</option>
                      </select>
                    </Field>
                    <Field id="c-oldpeak" label="ST Depression (oldpeak, mm)" hint="Exercise-induced ST depression">
                      <input id="c-oldpeak" name="oldpeak" type="number" step="0.1" min="0" max="10" placeholder="e.g. 1.2" value={clinicalForm.oldpeak} onChange={handleClinicalChange} required />
                    </Field>
                    <Field id="c-slope" label="Peak Exercise ST Slope" hint="ST segment slope at peak stress">
                      <select id="c-slope" name="slope" value={clinicalForm.slope} onChange={handleClinicalChange} required>
                        <option value="">Select ST slope...</option>
                        <option value="1">1 — Upsloping (normal)</option>
                        <option value="2">2 — Flat (equivocal)</option>
                        <option value="3">3 — Downsloping (ischemia)</option>
                      </select>
                    </Field>
                    <Field id="c-ca" label="Major Vessels (ca, 0-3)" hint="Coronary vessels colored by fluoroscopy">
                      <select id="c-ca" name="ca" value={clinicalForm.ca} onChange={handleClinicalChange} required>
                        <option value="">Select vessels...</option>
                        <option value="0">0 — No vessel stenosis</option>
                        <option value="1">1 — 1 vessel colored</option>
                        <option value="2">2 — 2 vessels colored</option>
                        <option value="3">3 — 3 vessels colored</option>
                      </select>
                    </Field>
                    <Field id="c-thal" label="Thallium Stress Scan" full hint="Myocardial nuclear perfusion result">
                      <select id="c-thal" name="thal" value={clinicalForm.thal} onChange={handleClinicalChange} required>
                        <option value="">Select thallium result...</option>
                        <option value="3">3 — Normal blood flow</option>
                        <option value="6">6 — Fixed defect (prior infarct scar)</option>
                        <option value="7">7 — Reversible defect (stress ischemia)</option>
                      </select>
                    </Field>
                  </div>
                </div>

                {/* Doctor's Assessment */}
                <div className="field-group">
                  <h2>Doctor&apos;s Assessment</h2>
                  <div className="form-grid">
                    <Field id="c-doctor" label="Doctor's Risk Assessment" hint="Your doctor's overall evaluation">
                      <select id="c-doctor" name="doctor_assessment" value={clinicalForm.doctor_assessment} onChange={handleClinicalChange}>
                        <option value="unknown">Not Assessed Yet</option>
                        <option value="low">Low Risk / Healthy</option>
                        <option value="moderate">Moderate Risk / Needs Monitoring</option>
                        <option value="high">High Risk / Heart Disease Suspected</option>
                      </select>
                    </Field>
                    <Field id="c-notes" label="Doctor's Notes (optional)" hint="Any additional notes from your doctor">
                      <input id="c-notes" name="doctor_notes" type="text" placeholder="e.g. Recommended follow-up in 3 months" value={clinicalForm.doctor_notes} onChange={handleClinicalChange} />
                    </Field>
                  </div>
                </div>

                <button type="submit" className="btn-primary btn-full" disabled={loading}>
                  {loading ? "Running 13-Feature Clinical Model..." : "Run Final Assessment & Compare with Doctor"}
                </button>
                <p className="form-submit-note">
                  All 13 clinical features are evaluated by our ML pipeline trained on the Cleveland Heart Disease dataset to compare with your doctor&apos;s assessment.
                </p>
              </form>
            </section>

            {/* ── Clinical Result ──────────────────────────────────── */}
            {clinicalResult && (
              <section className="card results-card">
                <div className="results-header">
                  <span className={`result-target-badge ${clinicalResult.predicted_class === 1 ? "target-disease" : "target-no-disease"}`}>
                    {clinicalResult.predicted_class === 1
                      ? "Positive — Risk of Heart Disease Detected"
                      : "Negative — Low Risk"}
                  </span>
                  <span className="results-date">
                    {new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </div>

                {/* Hero Card */}
                <div className={`prediction-hero ${clinicalResult.predicted_class === 1 ? "hero-disease" : "hero-no-disease"}`}>
                  <div className="prediction-hero-text">
                    <p className="prediction-eyebrow">Full Clinical Model Result</p>
                    <h1 className="prediction-headline">
                      {clinicalResult.predicted_class === 1
                        ? "Risk of Heart Disease Detected"
                        : "Low Risk of Heart Disease"}
                    </h1>
                    <p className="prediction-subheadline">
                      Model Decision: <strong>{clinicalResult.readable_result}</strong>
                    </p>
                  </div>
                  <div className="prediction-hero-metric">
                    <span className="metric-label">Risk Probability</span>
                    <span className="metric-value">{clinicalResult.probability_percentage}%</span>
                    <span className={`metric-tag ${clinicalResult.predicted_class === 1 ? "tag-high" : "tag-low"}`}>
                      {clinicalResult.risk_tier}
                    </span>
                  </div>
                </div>

                <RiskGauge probabilityPercentage={clinicalResult.probability_percentage} />

                {/* Doctor Comparison */}
                <div
                  className="card"
                  style={{
                    borderLeft: `4px solid ${
                      clinicalResult.agreement_status === "agree"
                        ? "var(--safe)"
                        : clinicalResult.agreement_status === "no_doctor_input"
                        ? "var(--text-subtle)"
                        : "var(--warn)"
                    }`,
                    marginBottom: 20,
                  }}
                >
                  <p className="eyebrow" style={{ color: clinicalResult.agreement_status === "agree" ? "var(--safe)" : "var(--warn)" }}>
                    {clinicalResult.agreement_status === "agree"
                      ? "✓ Model & Doctor Agree"
                      : clinicalResult.agreement_status === "no_doctor_input"
                      ? "Doctor's Assessment Not Provided"
                      : clinicalResult.agreement_status === "model_higher"
                      ? "⚠ Model Estimates Higher Risk"
                      : "Doctor is More Cautious"}
                  </p>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, margin: "16px 0" }}>
                    <div style={{ textAlign: "center", padding: 16, background: "var(--bg-card-alt)", borderRadius: 12, border: "1px solid var(--border-color)" }}>
                      <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", marginBottom: 4 }}>Our Model</span>
                      <strong style={{ display: "block", fontSize: "1.5rem", color: "var(--text-heading)" }}>{clinicalResult.risk_tier}</strong>
                      <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>{clinicalResult.probability_percentage}%</span>
                    </div>
                    <div style={{ textAlign: "center", padding: 16, background: "var(--bg-card-alt)", borderRadius: 12, border: "1px solid var(--border-color)" }}>
                      <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", marginBottom: 4 }}>Doctor&apos;s Assessment</span>
                      <strong style={{ display: "block", fontSize: "1.5rem", color: "var(--text-heading)" }}>
                        {clinicalResult.doctor_assessment === "unknown" ? "—" : clinicalResult.doctor_assessment.charAt(0).toUpperCase() + clinicalResult.doctor_assessment.slice(1)}
                      </strong>
                      <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                        {clinicalResult.doctor_assessment === "unknown" ? "Not provided" : "Provided"}
                      </span>
                    </div>
                  </div>

                  <div className="clinical-interpretation-box" style={{ marginBottom: 0 }}>
                    <h3>Comparison Summary</h3>
                    <p>{clinicalResult.comparison_summary}</p>
                  </div>
                </div>

                <div className="results-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button type="button" className="btn-primary" onClick={() => { setStage(1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    ← Back to Home Check-In
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => window.print()}>
                    Print Report
                  </button>
                </div>

                <div className="disclaimer-footer" style={{ marginTop: 20, padding: "12px 16px", background: "var(--bg-card-alt)", borderRadius: 10, fontSize: "0.82rem", color: "var(--text-subtle)" }}>
                  <strong>Disclaimer:</strong> This clinical model provides a second opinion based on the Cleveland Heart Disease dataset.
                  Always follow your doctor&apos;s clinical judgment and care plan.
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
