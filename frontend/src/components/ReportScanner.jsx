import React, { useRef, useState } from 'react';

export function ReportScanner({ apiBaseUrl, onExtracted }) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleFile = async (file) => {
    if (!file) return;
    setScanning(true);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const url = apiBaseUrl ? `${apiBaseUrl}/api/extract-report` : '/api/extract-report';
      let res;
      try {
        res = await fetch(url, { method: 'POST', body: formData });
        if (!res.ok && res.status >= 500 && !apiBaseUrl) {
          res = await fetch('http://127.0.0.1:8000/api/extract-report', { method: 'POST', body: formData });
        }
      } catch {
        if (!apiBaseUrl) {
          res = await fetch('http://127.0.0.1:8000/api/extract-report', { method: 'POST', body: formData });
        } else {
          throw new Error('Unable to reach report extraction service.');
        }
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Could not extract values from report.');
      }

      if (data.detected_count > 0) {
        setStatusMsg(`Auto-filled ${data.detected_count} field(s): ${data.matched_labels.join(', ')}`);
        onExtracted(data);
      } else {
        setErrorMsg('No recognizable cardiac measurements found in this file. Please try a clearer photo or PDF.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to scan medical report.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="demo-bar" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="demo-bar-label">Scan Medical Report</span>
          <span style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Take a photo or upload a lab report (JPG, PNG, PDF) to auto-fill values below.
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn-chip"
            disabled={scanning}
            onClick={() => cameraInputRef.current?.click()}
          >
            {scanning ? 'Scanning...' : '📷 Take Photo'}
          </button>
          <button
            type="button"
            className="btn-chip"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
          >
            {scanning ? 'Scanning...' : '📄 Upload Report'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="status-banner stable" style={{ width: '100%', marginBottom: 0, padding: '8px 12px', fontSize: '0.85rem' }}>
          ✓ {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="alert-error" style={{ width: '100%', marginBottom: 0, padding: '8px 12px', fontSize: '0.85rem' }}>
          {errorMsg}
        </div>
      )}
    </div>
  );
}
