import { useState, useRef } from 'react'

const API_URL = 'http://localhost:8000/api'

export default function ChallanAudit({ onClose }) {
  const [selectedFile, setSelectedFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const fileInputRef = useRef(null)

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setSelectedFile(file)
    setResult(null)
    setError(null)

    // Generate preview
    const reader = new FileReader()
    reader.onload = (ev) => setPreview(ev.target.result)
    reader.readAsDataURL(file)
  }

  const handleScan = async () => {
    if (!selectedFile) return
    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const res = await fetch(`${API_URL}/audit-challan`, {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Server error (${res.status})`)
      }

      const data = await res.json()
      setResult(data)
    } catch (err) {
      setError(err.message || 'Failed to scan challan. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setSelectedFile(null)
    setPreview(null)
    setResult(null)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const isOvercharged = result && result.is_valid === false
  const isValid = result && result.is_valid === true

  return (
    <div className="challan-overlay">
      {/* Header */}
      <div className="challan-header">
        <div className="challan-header__title">
          <span className="challan-header__icon">📸</span>
          Challan Audit
        </div>
        <p className="challan-header__subtitle">
          Upload a traffic ticket photo — we'll check if you're being overcharged
        </p>
        <button className="challan-header__close" onClick={onClose}>✕</button>
      </div>

      <div className="challan-body">
        {/* Upload Zone */}
        {!result && (
          <div className="challan-upload-zone" onClick={() => fileInputRef.current?.click()}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="challan-upload-zone__input"
              onChange={handleFileChange}
            />
            {preview ? (
              <img src={preview} alt="Challan preview" className="challan-upload-zone__preview" />
            ) : (
              <>
                <div className="challan-upload-zone__icon">📄</div>
                <div className="challan-upload-zone__label">Tap to capture / upload challan</div>
                <div className="challan-upload-zone__sub">JPG, PNG, HEIC — camera or gallery</div>
              </>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="challan-error">
            ⚠️ {error}
          </div>
        )}

        {/* Scan / Reset buttons */}
        {!result && (
          <div className="challan-actions">
            {selectedFile && !loading && (
              <button className="challan-btn challan-btn--scan" onClick={handleScan}>
                🔍 Scan & Audit
              </button>
            )}
            {selectedFile && (
              <button className="challan-btn challan-btn--ghost" onClick={handleReset}>
                Change Image
              </button>
            )}
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="challan-loading">
            <div className="challan-loading__spinner" />
            <div className="challan-loading__text">Scanning document...</div>
            <div className="challan-loading__sub">Reading challan → checking against MVA database</div>
          </div>
        )}

        {/* Result Verdict Card */}
        {result && (
          <div className="challan-result">
            {/* Verdict banner */}
            <div className={`challan-verdict ${isOvercharged ? 'challan-verdict--fraud' : isValid ? 'challan-verdict--valid' : 'challan-verdict--unknown'}`}>
              <div className="challan-verdict__icon">
                {isOvercharged ? '❌' : isValid ? '✅' : '⚠️'}
              </div>
              <div className="challan-verdict__status">
                {isOvercharged ? 'OVERCHARGED / FRAUD' : isValid ? 'CHALLAN IS VALID' : 'NEEDS VERIFICATION'}
              </div>
              <div className="challan-verdict__text">{result.verdict}</div>
            </div>

            {/* Fine comparison */}
            <div className="challan-fine-grid">
              <div className="challan-fine-card challan-fine-card--charged">
                <div className="challan-fine-card__label">CHARGED FINE</div>
                <div className="challan-fine-card__amount">{result.charged_fine}</div>
              </div>
              <div className="challan-fine-card__vs">VS</div>
              <div className="challan-fine-card challan-fine-card--legal">
                <div className="challan-fine-card__label">LEGAL MAX FINE</div>
                <div className="challan-fine-card__amount">{result.legal_data}</div>
              </div>
            </div>

            {isOvercharged && result.difference && (
              <div className="challan-overcharge-badge">
                Overcharged by {result.difference}
              </div>
            )}

            {/* Extracted details */}
            <div className="challan-details">
              <div className="challan-details__title">Extracted Info</div>
              <div className="challan-details__row">
                <span className="challan-details__key">Offence</span>
                <span className="challan-details__val">{result.extracted_data?.offence || '—'}</span>
              </div>
              {result.extracted_data?.sections?.length > 0 && (
                <div className="challan-details__row">
                  <span className="challan-details__key">Sections</span>
                  <span className="challan-details__val">{result.extracted_data.sections.join(', ')}</span>
                </div>
              )}
              {result.extracted_data?.vehicle_number && (
                <div className="challan-details__row">
                  <span className="challan-details__key">Vehicle</span>
                  <span className="challan-details__val">{result.extracted_data.vehicle_number}</span>
                </div>
              )}
              {result.extracted_data?.date && (
                <div className="challan-details__row">
                  <span className="challan-details__key">Date</span>
                  <span className="challan-details__val">{result.extracted_data.date}</span>
                </div>
              )}
            </div>

            {/* Advice */}
            {result.advice_text && (
              <div className="challan-advice">
                <div className="challan-advice__icon">💡</div>
                <div className="challan-advice__text">{result.advice_text}</div>
              </div>
            )}

            {/* Contest button */}
            {isOvercharged && (
              <div className="challan-contest">
                <div className="challan-contest__title">How to Contest This?</div>
                <div className="challan-contest__steps">
                  <div className="challan-contest__step">
                    <span className="challan-contest__num">1</span>
                    <span>Take a screenshot of this audit result</span>
                  </div>
                  <div className="challan-contest__step">
                    <span className="challan-contest__num">2</span>
                    <span>Visit your city's Lok Adalat (free) or Traffic Court</span>
                  </div>
                  <div className="challan-contest__step">
                    <span className="challan-contest__num">3</span>
                    <span>File a complaint with the Anti-Corruption Bureau</span>
                  </div>
                  <div className="challan-contest__step">
                    <span className="challan-contest__num">4</span>
                    <span>Call 100 and report the officer's badge number</span>
                  </div>
                </div>
              </div>
            )}

            {/* Scan another */}
            <button className="challan-btn challan-btn--scan" onClick={handleReset}
              style={{ marginTop: '16px', width: '100%' }}>
              📸 Scan Another Challan
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
