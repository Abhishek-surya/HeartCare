import React, { useEffect, useMemo, useState } from 'react';
import { Topbar } from './components/Topbar';
import { HomePage } from './components/HomePage';
import { HomeAssessmentPage } from './components/HomeAssessmentPage';
import { AssessmentPage } from './components/AssessmentPage';
import { ResultsPage } from './components/ResultsPage';
import { HistoryPage } from './components/HistoryPage';
import { HealthOverviewPage } from './components/HealthOverviewPage';
import { TipsPage } from './components/TipsPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInPage } from './components/SignInPage';
import { GoogleOAuthProvider } from '@react-oauth/google';

import {
  emptyForm,
  numberRules,
  requiredSelects,
  SAMPLE_PROFILES
} from './constants/clinicalConstants';

import {
  loadCharts,
  loadTheme,
  normalizePatientId,
  saveCharts,
  saveTheme
} from './utils/storage';

import {
  loadClinicianUser,
  saveClinicianUser,
  clearClinicianUser
} from './utils/authStorage';

const DEFAULT_BACKEND_URL = 'https://multi-model-diagnosis-support-tool.onrender.com';
const API_BASE_URL = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1' ? DEFAULT_BACKEND_URL : '');
const INITIAL_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '185676187697-dfm3u0g7qbcvlhk80a3t3f7v5tcaesb5.apps.googleusercontent.com';

export default function App() {
  const [theme, setTheme] = useState(() => loadTheme());
  const initialUser = loadClinicianUser();
  const [user, setUser] = useState(initialUser);
  const [googleClientId, setGoogleClientId] = useState(INITIAL_CLIENT_ID);
  const [page, setPage] = useState(initialUser ? 'home' : 'signin');
  const [formData, setFormData] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [charts, setCharts] = useState(() => loadCharts());
  const [historyPatientId, setHistoryPatientId] = useState('');

  // Sync theme attribute to document body/root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  // On initial mount (after login), hydrate charts from SQL database scoped to this clinician
  useEffect(() => {
    if (!user?.email) return;
    let isMounted = true;
    const fetchDbCharts = async () => {
      try {
        const emailParam = encodeURIComponent(user.email);
        const primaryUrl = API_BASE_URL
          ? `${API_BASE_URL}/api/patients/charts?clinician_email=${emailParam}`
          : `/api/patients/charts?clinician_email=${emailParam}`;
        let res;
        try {
          res = await fetch(primaryUrl);
          if (!res.ok && !API_BASE_URL) {
            res = await fetch(`http://127.0.0.1:8000/api/patients/charts?clinician_email=${emailParam}`);
          }
        } catch {
          if (!API_BASE_URL) {
            res = await fetch(`http://127.0.0.1:8000/api/patients/charts?clinician_email=${emailParam}`);
          }
        }
        if (res && res.ok) {
          const dbCharts = await res.json();
          if (isMounted) {
            const resolved = dbCharts && typeof dbCharts === 'object' ? dbCharts : {};
            setCharts(resolved);
            saveCharts(resolved);
          }
        }
      } catch {
        // Fallback to local storage if backend is unreachable
      }
    };
    fetchDbCharts();
    return () => {
      isMounted = false;
    };
  }, [user?.email]);

  const handleLoginSuccess = (userData, token) => {
    setUser(userData);
    saveClinicianUser(userData, token);
    // Reset charts to empty — will refetch from DB scoped to new clinician
    setCharts({});
    saveCharts({});
    setPage('home');
  };

  const handleLogout = () => {
    setUser(null);
    clearClinicianUser();
    // Clear local charts so next clinician sees only their own data
    setCharts({});
    saveCharts({});
    setResult(null);
    setFormData(emptyForm);
    setPage('signin');
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const goTo = (nextPage) => {
    if (!user && nextPage !== 'signin') {
      setPage('signin');
    } else {
      setPage(nextPage);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
    setFieldErrors((prev) => ({
      ...prev,
      [name]: ''
    }));
  };

  const validateForm = () => {
    const errors = {};

    if (!formData.patientId.trim()) {
      errors.patientId = 'Enter a unique patient ID (e.g. PT-8801).';
    }
    if (!formData.patientName.trim()) {
      errors.patientName = 'Enter the patient full name.';
    }

    Object.entries(numberRules).forEach(([name, rule]) => {
      const raw = formData[name];
      if (raw === '' || raw === null || raw === undefined) {
        errors[name] = `Please enter ${rule.label.toLowerCase()}.`;
        return;
      }
      const value = Number(raw);
      if (Number.isNaN(value)) {
        errors[name] = `${rule.label} must be a valid number.`;
      } else if (value < rule.min || value > rule.max) {
        errors[name] = `${rule.label} should be between ${rule.min} and ${rule.max}.`;
      }
    });

    Object.entries(requiredSelects).forEach(([name, message]) => {
      if (formData[name] === '') {
        errors[name] = message;
      }
    });

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const persistVisit = (screeningResult) => {
    const patientId = normalizePatientId(formData.patientId);
    const visit = {
      id: `${Date.now()}`,
      recordedAt: new Date().toISOString(),
      formData: { ...formData, patientId },
      result: screeningResult
    };

    setCharts((previous) => {
      const existing = previous[patientId] || { name: formData.patientName.trim(), visits: [] };
      const next = {
        ...previous,
        [patientId]: {
          name: formData.patientName.trim() || existing.name,
          visits: [...existing.visits, visit]
        }
      };
      saveCharts(next);
      return next;
    });
    setHistoryPatientId(patientId);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);

    if (!validateForm()) {
      setError('Please complete the highlighted clinical fields from the patient chart.');
      return;
    }

    setLoading(true);

    const payload = {
      patient_id: formData.patientId?.trim() || undefined,
      patient_name: formData.patientName?.trim() || undefined,
      age: parseFloat(formData.age),
      sex: parseFloat(formData.sex),
      cp: parseFloat(formData.cp),
      trestbps: parseFloat(formData.trestbps),
      chol: parseFloat(formData.chol),
      fbs: parseFloat(formData.fbs),
      restecg: parseFloat(formData.restecg),
      thalach: parseFloat(formData.thalach),
      exang: parseFloat(formData.exang),
      oldpeak: parseFloat(formData.oldpeak),
      slope: parseFloat(formData.slope),
      ca: parseFloat(formData.ca),
      thal: parseFloat(formData.thal)
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      let response;
      const emailParam = user?.email ? `?clinician_email=${encodeURIComponent(user.email)}` : '';
      const primaryUrl = API_BASE_URL ? `${API_BASE_URL}/predict${emailParam}` : `/predict${emailParam}`;

      try {
        response = await fetch(primaryUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });

        // If relative proxy failed with 500/502/504 and API_BASE_URL wasn't overridden, try direct backend URL
        if (!response.ok && response.status >= 500 && !API_BASE_URL) {
          response = await fetch(`http://127.0.0.1:8000/predict${emailParam}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
        }
      } catch (networkErr) {
        if (networkErr.name === 'AbortError') {
          throw networkErr;
        }
        // If relative fetch failed entirely (e.g. proxy unreachable), try direct backend URL
        if (!API_BASE_URL) {
          response = await fetch(`http://127.0.0.1:8000/predict${emailParam}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
        } else {
          throw networkErr;
        }
      }

      const rawBody = await response.text();
      let data = null;
      if (rawBody) {
        try {
          data = JSON.parse(rawBody);
        } catch {
          // not valid JSON
        }
      }

      if (!response.ok) {
        const detail = data?.detail;
        let message = 'Screening could not be completed. Please check the biomarker values.';
        if (typeof detail === 'string') {
          message = detail;
        } else if (Array.isArray(detail)) {
          message = detail.map((item) => item?.msg || 'Please check a form value.').join(' ');
        } else if (response.status === 500) {
          message = 'Backend prediction error (HTTP 500). Please ensure the backend is running with a valid model.';
        }
        throw new Error(message);
      }

      // Attach doctor comparison if doctorAssessment was provided
      const docChoice = formData.doctorAssessment || 'unknown';
      if (docChoice !== 'unknown' || formData.doctorNotes) {
        try {
          const compareUrl = API_BASE_URL ? `${API_BASE_URL}/api/clinical-compare` : '/api/clinical-compare';
          let cmpRes = await fetch(compareUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...payload,
              doctor_assessment: docChoice,
              doctor_notes: formData.doctorNotes || undefined
            })
          });
          if (!cmpRes.ok && !API_BASE_URL) {
            cmpRes = await fetch('http://127.0.0.1:8000/api/clinical-compare', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...payload,
                doctor_assessment: docChoice,
                doctor_notes: formData.doctorNotes || undefined
              })
            });
          }
          if (cmpRes && cmpRes.ok) {
            const cmpData = await cmpRes.json();
            data.doctor_comparison = {
              model_tier: cmpData.risk_tier,
              doctor_assessment: cmpData.doctor_assessment,
              agreement_status: cmpData.agreement_status,
              comparison_summary: cmpData.comparison_summary
            };
          }
        } catch {
          // Non-blocking: continue with main prediction result
        }
      }

      persistVisit(data);
      setResult(data);
      goTo('results');
    } catch (err) {
      if (err.name === 'AbortError') {
        setError('Screening request timed out after 15 seconds. Please ensure the backend server is running on http://127.0.0.1:8000.');
      } else {
        const isNetworkError =
          err instanceof TypeError ||
          /Failed to fetch|NetworkError|Load failed/i.test(err.message || '');
        setError(
          isNetworkError
            ? 'Unable to reach the screening service. Please check that the FastAPI backend is running on http://127.0.0.1:8000.'
            : err.message || 'Unable to complete screening right now.'
        );
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const openPatientChart = (patientId) => {
    const record = charts[patientId];
    if (!record) return;

    const latest = record.visits[record.visits.length - 1];
    setHistoryPatientId(patientId);

    if (latest) {
      setFormData({
        ...emptyForm,
        ...latest.formData,
        patientId,
        patientName: record.name
      });
      setResult(latest.result);
    } else {
      setFormData((prev) => ({
        ...prev,
        patientId,
        patientName: record.name
      }));
    }
    goTo('history');
  };

  const viewVisitReport = (visit, patientName) => {
    setFormData({
      ...emptyForm,
      ...visit.formData,
      patientName: patientName || visit.formData.patientName
    });
    setResult(visit.result);
    goTo('results');
  };

  const saveHomeCheckIn = (homeForm, homeResult) => {
    const pid = normalizePatientId(formData.patientId || user?.email?.split('@')[0] || 'HOME-USER');
    const pname = formData.patientName || user?.name || 'Patient';
    const visit = {
      id: `${Date.now()}`,
      recordedAt: new Date().toISOString(),
      formData: {
        ...emptyForm,
        patientId: pid,
        patientName: pname,
        age: String(homeForm.age_years),
        sex: String(homeForm.gender) === '2' ? '1.0' : '0.0',
        trestbps: String(homeForm.ap_hi),
        cp: `${homeForm.cp}.0`,
        exang: `${homeForm.exang}.0`,
        thalach: String(homeForm.thalach || '150')
      },
      result: {
        predicted_class: homeResult.predicted_class,
        readable_result: homeResult.needs_clinic_followup ? 'Home Check: Follow-up Recommended' : 'Home Check: Low Risk',
        probability: homeResult.probability,
        probability_percentage: homeResult.probability_percentage,
        risk_tier: homeResult.risk_tier
      }
    };
    setCharts((previous) => {
      const existing = previous[pid] || { name: pname, visits: [] };
      const next = {
        ...previous,
        [pid]: {
          name: pname,
          visits: [...existing.visits, visit]
        }
      };
      saveCharts(next);
      return next;
    });
    setHistoryPatientId(pid);
  };

  const proceedToClinicFromHome = (homeForm) => {
    setFormData((prev) => ({
      ...prev,
      patientId: prev.patientId || user?.email?.split('@')[0]?.toUpperCase() || 'PT-HOME',
      patientName: prev.patientName || user?.name || 'Patient',
      age: String(homeForm.age_years || prev.age),
      sex: String(homeForm.gender) === '2' ? '1.0' : '0.0',
      trestbps: String(homeForm.ap_hi || prev.trestbps),
      cp: `${homeForm.cp || '4'}.0`,
      exang: `${homeForm.exang || '0'}.0`,
      thalach: String(homeForm.thalach || prev.thalach || '150')
    }));
    goTo('assessment');
  };

  const startNewAssessment = () => {
    setFormData((prev) => ({
      ...emptyForm,
      patientId: prev.patientId,
      patientName: prev.patientName,
      sex: prev.sex
    }));
    setFieldErrors({});
    setError(null);
    goTo('assessment');
  };

  const clearForm = () => {
    setFormData(emptyForm);
    setFieldErrors({});
    setError(null);
  };

  const loadSampleProfile = (key) => {
    if (SAMPLE_PROFILES[key]) {
      setFormData(SAMPLE_PROFILES[key]);
      setFieldErrors({});
      setError(null);
    }
  };

  const handleDeletePatient = async (patientId) => {
    const normalizedId = normalizePatientId(patientId);

    // 1. Immediately update local state & local storage
    setCharts((prev) => {
      const next = { ...prev };
      delete next[patientId];
      delete next[normalizedId];
      Object.keys(next).forEach((k) => {
        if (normalizePatientId(k) === normalizedId || k === patientId) {
          delete next[k];
        }
      });
      saveCharts(next);
      return next;
    });

    if (historyPatientId === patientId || normalizePatientId(historyPatientId) === normalizedId) {
      setHistoryPatientId('');
    }

    // 2. Cascade delete in SQL database
    if (user?.email) {
      const emailParam = encodeURIComponent(user.email);
      const encId = encodeURIComponent(patientId);
      const deleteUrl = API_BASE_URL
        ? `${API_BASE_URL}/api/patients/${encId}?clinician_email=${emailParam}`
        : `/api/patients/${encId}?clinician_email=${emailParam}`;
      try {
        let res = await fetch(deleteUrl, { method: 'DELETE' });
        if (!res.ok && !API_BASE_URL) {
          await fetch(`http://127.0.0.1:8000/api/patients/${encId}?clinician_email=${emailParam}`, {
            method: 'DELETE'
          });
        }
      } catch {
        if (!API_BASE_URL) {
          await fetch(`http://127.0.0.1:8000/api/patients/${encId}?clinician_email=${emailParam}`, {
            method: 'DELETE'
          }).catch(() => {});
        }
      }
    }
  };

  const handleClearAllPatients = async () => {
    // 1. Clear local state and local storage immediately
    setCharts({});
    saveCharts({});
    setHistoryPatientId('');

    // 2. Clear SQL database records for this clinician
    if (user?.email) {
      const emailParam = encodeURIComponent(user.email);
      const clearUrl = API_BASE_URL
        ? `${API_BASE_URL}/api/patients?clinician_email=${emailParam}`
        : `/api/patients?clinician_email=${emailParam}`;
      try {
        let res = await fetch(clearUrl, { method: 'DELETE' });
        if (!res.ok && !API_BASE_URL) {
          await fetch(`http://127.0.0.1:8000/api/patients?clinician_email=${emailParam}`, {
            method: 'DELETE'
          });
        }
      } catch {
        if (!API_BASE_URL) {
          await fetch(`http://127.0.0.1:8000/api/patients?clinician_email=${emailParam}`, {
            method: 'DELETE'
          }).catch(() => {});
        }
      }
    }
  };

  const patientList = useMemo(() => {
    return Object.entries(charts).map(([id, record]) => {
      const latestVisit = record.visits[record.visits.length - 1];
      return {
        id,
        name: record.name,
        visits: record.visits.length,
        latestResult: latestVisit?.result
      };
    });
  }, [charts]);

  // ── Sign-in page (no topbar, no dashboard) ──
  if (page === 'signin' || !user) {
    const signinContent = (
      <SignInPage
        googleClientId={googleClientId}
        onLoginSuccess={handleLoginSuccess}
        apiBaseUrl={API_BASE_URL}
      />
    );

    if (googleClientId) {
      return (
        <GoogleOAuthProvider clientId={googleClientId}>
          {signinContent}
        </GoogleOAuthProvider>
      );
    }
    return signinContent;
  }

  // ── Authenticated app ──
  const appContent = (
    <div className="app">
      <Topbar
        page={page}
        onNavigate={goTo}
        hasResult={Boolean(result)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        user={user}
        onLogout={handleLogout}
      />

      <ErrorBoundary onReset={() => goTo('home')}>
        <main className={`main ${page === 'overview' || page === 'tips' || page === 'home' || page === 'history' || page === 'results' ? 'wide' : ''}`}>
          {page === 'home' && (
            <HomePage
              patientList={patientList}
              onStart={() => goTo('assessment')}
              onHomeCheck={() => goTo('homeCheck')}
              onHistory={() => goTo('history')}
              onOverview={() => goTo('overview')}
              onOpenPatient={openPatientChart}
            />
          )}

          {page === 'homeCheck' && (
            <HomeAssessmentPage
              apiBaseUrl={API_BASE_URL}
              user={user}
              onSaveHomeCheckIn={saveHomeCheckIn}
              onProceedToClinic={proceedToClinicFromHome}
            />
          )}

          {page === 'assessment' && (
            <AssessmentPage
              formData={formData}
              fieldErrors={fieldErrors}
              loading={loading}
              error={error}
              lastResult={result}
              apiBaseUrl={API_BASE_URL}
              onChange={handleChange}
              onSubmit={handleSubmit}
              onLoadSample={loadSampleProfile}
              onApplyExtracted={(fields) => {
                setFormData((prev) => ({ ...prev, ...fields }));
                setFieldErrors({});
              }}
              onClear={clearForm}
              onViewLastResult={() => goTo('results')}
            />
          )}

          {page === 'history' && (
            <HistoryPage
              charts={charts}
              selectedId={historyPatientId || normalizePatientId(formData.patientId)}
              onSelect={setHistoryPatientId}
              onScreen={startNewAssessment}
              onOpenLatest={(patientId) => openPatientChart(patientId)}
              onOpenVisitReport={viewVisitReport}
              onDeletePatient={handleDeletePatient}
              onClearAllPatients={handleClearAllPatients}
            />
          )}

          {page === 'overview' && (
            <HealthOverviewPage
              formData={formData}
              result={result}
              onScreen={() => goTo('assessment')}
            />
          )}

          {page === 'tips' && <TipsPage />}

          {page === 'results' && result && (
            <ResultsPage
              result={result}
              formData={formData}
              priorVisitCount={(charts[normalizePatientId(formData.patientId)]?.visits.length || 1) - 1}
              onHistory={() => goTo('history')}
              onStartNew={startNewAssessment}
              onOverview={() => goTo('overview')}
            />
          )}
        </main>
      </ErrorBoundary>
    </div>
  );

  if (googleClientId) {
    return (
      <GoogleOAuthProvider clientId={googleClientId}>
        {appContent}
      </GoogleOAuthProvider>
    );
  }

  return appContent;
}
