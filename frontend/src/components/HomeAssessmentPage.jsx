import React, { useState } from 'react';
import { RiskGauge } from './RiskGauge';
import { ReportScanner } from './ReportScanner';

const INITIAL_HOME = {
  age_years: '',
  gender: '',
  height: '',
  weight: '',
  ap_hi: '',
  ap_lo: '',
  smoke: '0',
  alco: '0',
  active: '1',
  has_lab_kits: false,
  cholesterol: '1',
  gluc: '1',
  cp: '4',
  exang: '0',
  thalach: ''
};

const SAMPLE_HOME = {
  healthy: {
    age_years: '35',
    gender: '2',
    height: '175',
    weight: '72',
    ap_hi: '115',
    ap_lo: '75',
    smoke: '0',
    alco: '0',
    active: '1',
    has_lab_kits: false,
    cholesterol: '1',
    gluc: '1',
    cp: '4',
    exang: '0',
    thalach: '158'
  },
  atRisk: {
    age_years: '58',
    gender: '2',
    height: '170',
    weight: '92',
    ap_hi: '148',
    ap_lo: '94',
    smoke: '1',
    alco: '1',
    active: '0',
    has_lab_kits: true,
    cholesterol: '3',
    gluc: '2',
    cp: '2',
    exang: '1',
    thalach: '122'
  }
};

export function HomeAssessmentPage({ apiBaseUrl, user, onSaveHomeCheckIn, onProceedToClinic }) {
  const [form, setForm] = useState(INITIAL_HOME);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.age_years || !form.gender || !form.height || !form.weight || !form.ap_hi || !form.ap_lo) {
      setError('Please fill in age, gender, height, weight, and blood pressure readings.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        age_years: Number(form.age_years),
        gender: Number(form.gender),
        height: Number(form.height),
        weight: Number(form.weight),
        ap_hi: Number(form.ap_hi),
        ap_lo: Number(form.ap_lo),
        smoke: Number(form.smoke),
        alco: Number(form.alco),
        active: Number(form.active),
        has_lab_kits: Boolean(form.has_lab_kits),
        cholesterol: form.has_lab_kits ? Number(form.cholesterol) : null,
        gluc: form.has_lab_kits ? Number(form.gluc) : null,
        cp: Number(form.cp),
        exang: Number(form.exang),
        thalach: form.thalach ? Number(form.thalach) : null
      };

      const url = apiBaseUrl ? `${apiBaseUrl}/api/home-assess` : '/api/home-assess';
      let res;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok && res.status >= 500 && !apiBaseUrl) {
          res = await fetch('http://127.0.0.1:8000/api/home-assess', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        }
      } catch {
        if (!apiBaseUrl) {
          res = await fetch('http://127.0.0.1:8000/api/home-assess', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        } else {
          throw new Error('Unable to reach backend server.');
        }
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Home assessment failed.');
      }

      setResult(data);
      if (onSaveHomeCheckIn) {
        onSaveHomeCheckIn(form, data);
      }
    } catch (err) {
      setError(err.message || 'Unable to complete home check-in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="results-container">
      <section className="card assessment-card">
        <p className="eyebrow">Stage 1 · Regular Home Monitoring</p>
        <h1 className="section-title">Home Heart Check-In</h1>
        <p className="section-intro">
          Check your heart health regularly using home devices (BP monitor, scale, smartwatch/oximeter).
          If anything looks suspicious, we&apos;ll tell you which clinical tests to get from a doctor.
        </p>

        {error && <div className="alert-error" role="alert">{error}</div>}

        <ReportScanner
          apiBaseUrl={apiBaseUrl}
          onExtracted={(data) => {
            if (data?.stage1_fields) {
              setForm((prev) => ({ ...prev, ...data.stage1_fields }));
            }
          }}
        />

        <div className="demo-bar">
          <span className="demo-bar-label">Quick fill:</span>
          <button type="button" className="btn-chip" onClick={() => { setForm(SAMPLE_HOME.healthy); setError(''); }}>
            Healthy Home Profile
          </button>
          <button type="button" className="btn-chip" onClick={() => { setForm(SAMPLE_HOME.atRisk); setError(''); }}>
            At-Risk Home Profile
          </button>
          <button type="button" className="btn-chip reset" onClick={() => { setForm(INITIAL_HOME); setResult(null); setError(''); }}>
            Clear Form
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <h2>Home Lab Kits (Optional)</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 600 }}>
              <input
                type="checkbox"
                name="has_lab_kits"
                checked={form.has_lab_kits}
                onChange={handleChange}
                style={{ width: 18, height: 18 }}
              />
              I have a home glucometer &amp; cholesterol test kit
            </label>
          </div>

          <div className="field-group">
            <h2>Demographics &amp; Body Measurements</h2>
            <div className="form-grid">
              <div className="form-group">
                <div className="field-header"><label htmlFor="h-age">Age (years)</label></div>
                <span className="hint">Your current age</span>
                <input id="h-age" name="age_years" type="number" min="10" max="120" placeholder="e.g. 45" value={form.age_years} onChange={handleChange} />
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-gender">Gender</label></div>
                <span className="hint">Biological sex baseline</span>
                <select id="h-gender" name="gender" value={form.gender} onChange={handleChange}>
                  <option value="">Select gender...</option>
                  <option value="1">Female</option>
                  <option value="2">Male</option>
                </select>
              </div>

              <div className="form-group">
                <div className="field-header">
                  <label htmlFor="h-height">Height (cm)</label>
                  {getBmiBadge(form.height, form.weight)}
                </div>
                <span className="hint">Measured at home</span>
                <input id="h-height" name="height" type="number" min="120" max="220" placeholder="e.g. 170" value={form.height} onChange={handleChange} />
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-weight">Weight (kg)</label></div>
                <span className="hint">Home weighing scale</span>
                <input id="h-weight" name="weight" type="number" min="30" max="200" placeholder="e.g. 75" value={form.weight} onChange={handleChange} />
              </div>
            </div>
          </div>

          <div className="field-group">
            <h2>Home Devices &amp; Vitals</h2>
            <div className="form-grid">
              <div className="form-group">
                <div className="field-header">
                  <label htmlFor="h-aphi">Systolic BP (mmHg)</label>
                  {getBpBadge(form.ap_hi, form.ap_lo)}
                </div>
                <span className="hint">Upper reading on BP monitor</span>
                <input id="h-aphi" name="ap_hi" type="number" min="70" max="250" placeholder="e.g. 120" value={form.ap_hi} onChange={handleChange} />
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-aplo">Diastolic BP (mmHg)</label></div>
                <span className="hint">Lower reading on BP monitor</span>
                <input id="h-aplo" name="ap_lo" type="number" min="40" max="150" placeholder="e.g. 80" value={form.ap_lo} onChange={handleChange} />
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-hr">Heart Rate (bpm, optional)</label></div>
                <span className="hint">Smartwatch or pulse oximeter</span>
                <input id="h-hr" name="thalach" type="number" min="50" max="250" placeholder="e.g. 75" value={form.thalach} onChange={handleChange} />
              </div>

              {form.has_lab_kits && (
                <>
                  <div className="form-group">
                    <div className="field-header"><label htmlFor="h-chol">Cholesterol Level</label></div>
                    <span className="hint">From home cholesterol kit</span>
                    <select id="h-chol" name="cholesterol" value={form.cholesterol} onChange={handleChange}>
                      <option value="1">1 — Normal</option>
                      <option value="2">2 — Above Normal</option>
                      <option value="3">3 — Well Above Normal</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <div className="field-header"><label htmlFor="h-gluc">Glucose Level</label></div>
                    <span className="hint">From home glucometer</span>
                    <select id="h-gluc" name="gluc" value={form.gluc} onChange={handleChange}>
                      <option value="1">1 — Normal</option>
                      <option value="2">2 — Above Normal</option>
                      <option value="3">3 — Well Above Normal</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="field-group">
            <h2>Symptoms &amp; Lifestyle</h2>
            <div className="form-grid">
              <div className="form-group full">
                <div className="field-header"><label htmlFor="h-cp">Chest Pain Type</label></div>
                <span className="hint">Self-reported chest discomfort</span>
                <select id="h-cp" name="cp" value={form.cp} onChange={handleChange}>
                  <option value="4">None / Asymptomatic</option>
                  <option value="1">Typical Angina (exertional chest pressure)</option>
                  <option value="2">Atypical Angina</option>
                  <option value="3">Non-anginal Pain</option>
                </select>
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-exang">Chest Pain During Exercise?</label></div>
                <select id="h-exang" name="exang" value={form.exang} onChange={handleChange}>
                  <option value="0">No</option>
                  <option value="1">Yes</option>
                </select>
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-active">Physically Active?</label></div>
                <select id="h-active" name="active" value={form.active} onChange={handleChange}>
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-smoke">Do you smoke?</label></div>
                <select id="h-smoke" name="smoke" value={form.smoke} onChange={handleChange}>
                  <option value="0">No</option>
                  <option value="1">Yes</option>
                </select>
              </div>

              <div className="form-group">
                <div className="field-header"><label htmlFor="h-alco">Regular alcohol intake?</label></div>
                <select id="h-alco" name="alco" value={form.alco} onChange={handleChange}>
                  <option value="0">No</option>
                  <option value="1">Yes</option>
                </select>
              </div>
            </div>
          </div>

          <button type="submit" className="btn-primary btn-full" disabled={loading}>
            {loading ? 'Analyzing Home Vitals...' : 'Check My Heart Health Now'}
          </button>
        </form>
      </section>

      {result && (
        <section className="card results-card">
          <div className="results-header">
            <span className={`result-target-badge ${result.predicted_class === 1 ? 'target-disease' : 'target-no-disease'}`}>
              {result.risk_tier} Risk · {result.mode_used === 'extended' ? 'Extended Mode' : 'Basic Mode'}
            </span>
            <span className="results-date">BMI: {result.bmi}</span>
          </div>

          <div className={`prediction-hero ${result.predicted_class === 1 ? 'hero-disease' : 'hero-no-disease'}`}>
            <div className="prediction-hero-text">
              <p className="prediction-eyebrow">Stage 1 Home Check-In</p>
              <h1 className="prediction-headline">
                {result.needs_clinic_followup ? 'Further Clinical Assessment Recommended' : 'Your Home Vitals Look Reassuring'}
              </h1>
              <p className="prediction-subheadline">{result.summary_message}</p>
              <p className="prediction-patient-meta">
                Patient: <strong>{user?.name || 'Patient'}</strong> · BP: {form.ap_hi}/{form.ap_lo} mmHg
              </p>
            </div>
            <div className="prediction-hero-metric">
              <span className="metric-label">Home Risk Score</span>
              <span className="metric-value">{result.probability_percentage}%</span>
              <span className={`metric-tag ${result.predicted_class === 1 ? 'tag-high' : 'tag-low'}`}>{result.risk_tier}</span>
            </div>
          </div>

          <RiskGauge probabilityPercentage={result.probability_percentage} />

          {result.suspicious_reasons.length > 0 && (
            <div className="clinical-interpretation-box">
              <h3>Flagged Findings</h3>
              <ul style={{ paddingLeft: 20 }}>
                {result.suspicious_reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {result.needs_clinic_followup && result.recommended_clinical_tests.length > 0 && (
            <div className="status-banner attention" style={{ display: 'block' }}>
              <p style={{ marginBottom: 10 }}>Recommended Clinical Tests to Request From Your Doctor:</p>
              <ul style={{ paddingLeft: 20, marginBottom: 14, fontWeight: 500 }}>
                {result.recommended_clinical_tests.map((test) => (
                  <li key={test.feature}>
                    <strong>{test.name}</strong> ({test.feature}) — {test.reason}
                  </li>
                ))}
              </ul>
              <button type="button" className="btn-primary" onClick={() => onProceedToClinic(form)}>
                I Have My Clinic Results → Proceed to Stage 2
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function getBpBadge(sys, dia) {
  const s = Number(sys);
  const d = Number(dia);
  if (!s || !d) return null;
  if (s >= 140 || d >= 90) return <span className="field-badge high">High BP</span>;
  if (s >= 120 || d >= 80) return <span className="field-badge caution">Elevated</span>;
  return <span className="field-badge healthy">Normal</span>;
}

function getBmiBadge(h, w) {
  const height = Number(h);
  const weight = Number(w);
  if (!height || !weight) return null;
  const bmi = weight / ((height / 100) ** 2);
  if (bmi >= 30) return <span className="field-badge high">Obese ({bmi.toFixed(1)})</span>;
  if (bmi >= 25) return <span className="field-badge caution">Overweight ({bmi.toFixed(1)})</span>;
  if (bmi >= 18.5) return <span className="field-badge healthy">Normal ({bmi.toFixed(1)})</span>;
  return <span className="field-badge caution">Underweight ({bmi.toFixed(1)})</span>;
}
