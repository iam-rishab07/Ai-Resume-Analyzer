import React, { useState, useRef } from 'react';
import './App.css';

const API_BASE = "http://localhost:8080/api/resume";
const CIRCUMFERENCE = 2 * Math.PI * 56; // r=56 -> ~ 351.86

// Helper functions
function extractJson(text) {
  if (!text) return null;
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function titleize(key) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Sub-component for rendering JSON values
function RenderValue({ value }) {
  if (Array.isArray(value)) {
    return (
      <ul>
        {value.map((item, idx) => {
          if (item && typeof item === "object") {
            return <li key={idx}>{Object.values(item).join(" ")}</li>;
          }
          return <li key={idx}>{String(item)}</li>;
        })}
      </ul>
    );
  }

  if (value && typeof value === "object") {
    return (
      <ul>
        {Object.entries(value).map(([k, v]) => (
          <li key={k}>
            <strong>{titleize(k)}:</strong> {String(v)}
          </li>
        ))}
      </ul>
    );
  }

  return <p>{String(value)}</p>;
}

function App() {
  const [selectedMode, setSelectedMode] = useState("resume");
  const [selectedFile, setSelectedFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [status, setStatus] = useState({ text: "Ready", isError: false });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [latestText, setLatestText] = useState("");
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef(null);

  // Parse result if it is JSON
  const parsedResult = extractJson(latestText);

  // Extract score
  const rawScore = parsedResult
    ? (parsedResult.atsScore ?? parsedResult.ats_score ??
       parsedResult.atsMatchScore ?? parsedResult.ats_match_score ??
       parsedResult.matchScore ?? parsedResult.match_score ??
       parsedResult.resumeQuality ?? parsedResult.resume_quality ??
       parsedResult.overallResumeQualityRating ?? parsedResult.overall_resume_quality_rating ??
       parsedResult.overall_resume_quality ?? parsedResult.score ?? parsedResult.rating)
    : null;

  // Determine display score and gauge percentage
  let displayScore = "--";
  let gaugePercentage = 0;
  let scoreCaption = "Upload a resume to begin";

  if (latestText) {
    if (rawScore !== null && rawScore !== undefined && rawScore !== "") {
      const numericScore = Number(rawScore);
      if (Number.isNaN(numericScore)) {
        displayScore = String(rawScore);
        gaugePercentage = 0;
      } else {
        const rounded = selectedMode === "ats" ? Math.round(numericScore) : numericScore;
        displayScore = String(rounded);
        gaugePercentage = Math.min(100, Math.max(0, numericScore));
      }
      scoreCaption = selectedMode === "ats" ? "ATS match score" : "Resume quality score";
    } else {
      scoreCaption = selectedMode === "ats" ? "ATS score unavailable" : "Quality score unavailable";
    }
  }

  // Calculate gauge stroke dash array
  const strokeDashfilled = (gaugePercentage / 100) * CIRCUMFERENCE;
  const strokeDashremaining = CIRCUMFERENCE - strokeDashfilled;

  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const triggerFileBrowser = () => {
    fileInputRef.current.click();
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setStatus({ text: "Choose a resume first", isError: true });
      return;
    }

    if (selectedMode === "ats" && !jobDescription.trim()) {
      setStatus({ text: "Paste a job description", isError: true });
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedFile);

    let endpoint = `${API_BASE}/analyze`;
    if (selectedMode === "ats") {
      endpoint = `${API_BASE}/ats-check`;
      formData.append("jd", jobDescription.trim());
    }

    setIsAnalyzing(true);
    setStatus({ text: "Analyzing…" });
    setLatestText("");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Request failed — status ${response.status}`);
      }

      const data = await response.json();
      const text = selectedMode === "ats" ? data.atsReport : data.analysis;
      const normalized = text == null ? "" : (typeof text === "string" ? text : JSON.stringify(text, null, 2));

      setLatestText(normalized || JSON.stringify(data, null, 2));
      setStatus({ text: "Complete", isError: false });
    } catch (error) {
      setStatus({ text: "API error", isError: true });
      setLatestText(
        `Could not reach the ResumeIQ API. Start the Spring Boot app on port 8080 and try again.\n\n${error.message}`
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClear = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setSelectedFile(null);
    setJobDescription("");
    setLatestText("");
    setStatus({ text: "Ready", isError: false });
  };

  const handleCopy = async () => {
    if (!latestText) return;
    try {
      await navigator.clipboard.writeText(latestText);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1400);
    } catch (err) {
      console.error("Failed to copy text", err);
    }
  };

  return (
    <>
      <div className="grain" aria-hidden="true"></div>

      <div className="app-layout">
        {/* ── SIDEBAR ── */}
        <aside className="sidebar" aria-label="ResumeIQ sidebar">
          <div className="sidebar-inner">
            <div className="brand">
              <div className="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect width="36" height="36" rx="10" fill="url(#bGrad)" />
                  <path
                    d="M10 12h16M10 18h11M10 24h13"
                    stroke="#fff"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="26" cy="24" r="4.5" fill="#fff" fillOpacity="0.9" />
                  <defs>
                    <linearGradient id="bGrad" x1="0" y1="0" x2="36" y2="36">
                      <stop offset="0%" stopColor="#e6a832" />
                      <stop offset="100%" stopColor="#9e6218" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <div>
                <p className="brand-name">ResumeIQ</p>
                <p className="brand-sub">Intelligence Suite</p>
              </div>
            </div>

            <div className="gauge-block">
              <div className="gauge-wrap">
                <svg className="gauge-svg" viewBox="0 0 140 140" aria-hidden="true">
                  <defs>
                    <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#f5d78e" />
                      <stop offset="100%" stopColor="#c9832a" />
                    </linearGradient>
                  </defs>
                  <circle className="gauge-track" cx="70" cy="70" r="56" />
                  <circle
                    className="gauge-fill"
                    cx="70"
                    cy="70"
                    r="56"
                    style={{
                      strokeDasharray: `${strokeDashfilled} ${strokeDashremaining}`,
                    }}
                  />
                  <text className="gauge-num" x="70" y="64" textAnchor="middle">
                    {displayScore}
                  </text>
                  <text className="gauge-sub" x="70" y="84" textAnchor="middle">
                    SCORE
                  </text>
                </svg>
              </div>
              <p className="gauge-caption">{scoreCaption}</p>
            </div>

            <div className="status-block">
              <p className="sidebar-label">System Status</p>
              <div className={`status-pill ${status.isError ? 'error' : ''}`}>
                <span className="status-dot"></span>
                <span>{status.text}</span>
              </div>
            </div>

            <div className="sidebar-stats">
              <div className="sstat">
                <span className="sstat-val">10MB</span>
                <span className="sstat-key">Max size</span>
              </div>
              <div className="sstat">
                <span className="sstat-val">2</span>
                <span className="sstat-key">Modes</span>
              </div>
              <div className="sstat">
                <span className="sstat-val">AI</span>
                <span className="sstat-key">Powered</span>
              </div>
            </div>

            <p className="sidebar-version">v2.0 · Powered by Claude</p>
          </div>
        </aside>

        {/* ── MAIN WORKSPACE ── */}
        <main className="workspace">
          <header className="page-header">
            <div className="header-copy">
              <p className="eyebrow">AI Hiring Assistant</p>
              <h1>Analyse a resume<br /><em>like a senior recruiter.</em></h1>
              <p className="header-desc">
                Upload a candidate profile, run a quality review, or compare it
                against a job description for instant ATS alignment scoring.
              </p>
            </div>
            <div className="header-kpis" aria-hidden="true">
              <div className="kpi">
                <span className="kpi-val">JSON</span>
                <span className="kpi-key">Structured output</span>
              </div>
              <div className="kpi">
                <span className="kpi-val">ATS</span>
                <span className="kpi-key">Match scoring</span>
              </div>
              <div className="kpi">
                <span className="kpi-val">∞</span>
                <span className="kpi-key">Insights</span>
              </div>
            </div>
          </header>

          <div className="work-grid">
            {/* UPLOAD */}
            <section className="panel upload-card" aria-label="Resume upload">
              <div className="panel-header">
                <span className="step-num">01</span>
                <h2>Candidate Resume</h2>
              </div>

              <div
                className={`upload-zone ${isDragging ? 'dragging' : ''}`}
                onClick={triggerFileBrowser}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.rtf"
                  hidden
                  onChange={handleFileChange}
                />
                <div className="upload-ring" aria-hidden="true"></div>
                <button
                  className="upload-btn"
                  type="button"
                  aria-label="Choose resume file"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerFileBrowser();
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M12 4.5v11M12 4.5L8 9M12 4.5l4 4.5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M4.5 18.5h15"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
                <p className="upload-title">Drop your resume here</p>
                <p
                  className="upload-hint"
                  style={{ color: selectedFile ? '#d4983a' : '' }}
                >
                  {selectedFile
                    ? `${selectedFile.name}  ·  ${formatSize(selectedFile.size)}`
                    : "or click to browse — PDF, DOCX, TXT, RTF"}
                </p>
              </div>

              <div className="format-badges">
                <span>PDF</span>
                <span>DOCX</span>
                <span>TXT</span>
                <span>RTF</span>
              </div>
            </section>

            {/* CONTROLS */}
            <section className="panel control-card" aria-label="Analysis controls">
              <div className="panel-header">
                <span className="step-num">02</span>
                <h2>Analysis Mode</h2>
              </div>

              <div className="mode-group" role="tablist" aria-label="Analysis modes">
                <button
                  className={`mode-button ${selectedMode === 'resume' ? 'active' : ''}`}
                  type="button"
                  role="tab"
                  onClick={() => setSelectedMode("resume")}
                >
                  <span className="mode-icon" aria-hidden="true">✦</span>
                  <div className="mode-copy">
                    <strong>Resume Review</strong>
                    <span>Skills, quality score &amp; improvement advice</span>
                  </div>
                  <span className="mode-check" aria-hidden="true">
                    <svg viewBox="0 0 14 14" fill="none">
                      <path
                        d="M2.5 7l3.5 3.5 5.5-6"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
                <button
                  className={`mode-button ${selectedMode === 'ats' ? 'active' : ''}`}
                  type="button"
                  role="tab"
                  onClick={() => setSelectedMode("ats")}
                >
                  <span className="mode-icon" aria-hidden="true">⊕</span>
                  <div className="mode-copy">
                    <strong>ATS Match</strong>
                    <span>Keyword match against a target job description</span>
                  </div>
                  <span className="mode-check" aria-hidden="true">
                    <svg viewBox="0 0 14 14" fill="none">
                      <path
                        d="M2.5 7l3.5 3.5 5.5-6"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
              </div>

              <div className={`field-group ${selectedMode !== 'ats' ? 'hidden' : ''}`}>
                <label htmlFor="jobDescription">Job Description</label>
                <textarea
                  id="jobDescription"
                  rows="8"
                  placeholder="Paste the target job description here…"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                ></textarea>
              </div>

              <div className="action-row">
                <button
                  className="btn-primary"
                  type="button"
                  disabled={isAnalyzing}
                  onClick={handleAnalyze}
                >
                  <span className="btn-label">
                    {selectedMode === 'ats' ? "Run ATS Check" : "Analyze Resume"}
                  </span>
                  <svg className="btn-arrow" viewBox="0 0 20 20" fill="none">
                    <path
                      d="M4 10h12M12 5l5 5-5 5"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <button className="btn-ghost" type="button" onClick={handleClear}>
                  Clear
                </button>
              </div>
            </section>

            {/* RESULTS */}
            <section className="panel results-panel" aria-label="Analysis results">
              {!isAnalyzing && !latestText && (
                <div className="result-empty">
                  <div className="empty-icon" aria-hidden="true">
                    <svg viewBox="0 0 56 56" fill="none">
                      <circle
                        cx="28"
                        cy="28"
                        r="24"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeDasharray="5 4"
                      />
                      <path
                        d="M20 28h16M28 20v16"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <h3>Report Canvas</h3>
                  <p>
                    Your structured resume intelligence report will render here
                    after analysis is complete.
                  </p>
                </div>
              )}

              {(isAnalyzing || latestText) && (
                <div className="result-content">
                  <div className="result-topbar">
                    <div className="result-topbar-left">
                      <span className="step-num">03</span>
                      <h2>
                        {selectedMode === "ats" ? "ATS Match Report" : "Resume Review"}
                      </h2>
                    </div>
                    <button
                      className="btn-copy"
                      type="button"
                      disabled={isAnalyzing || !latestText}
                      onClick={handleCopy}
                    >
                      {copied ? (
                        "Copied!"
                      ) : (
                        <>
                          <svg viewBox="0 0 16 16" fill="none">
                            <rect
                              x="5.5"
                              y="5.5"
                              width="9"
                              height="9"
                              rx="2"
                              stroke="currentColor"
                              strokeWidth="1.25"
                            />
                            <path
                              d="M3 10.5V3h7.5"
                              stroke="currentColor"
                              strokeWidth="1.25"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <div className="result-body">
                    {isAnalyzing && (
                      <div className="json-grid">
                        <article className="result-card loading-card">
                          <div className="loading-line"></div>
                          <div className="loading-line"></div>
                          <div className="loading-line"></div>
                        </article>
                        <article className="result-card loading-card">
                          <div className="loading-line"></div>
                          <div className="loading-line"></div>
                          <div className="loading-line"></div>
                        </article>
                      </div>
                    )}

                    {!isAnalyzing && latestText && (
                      <>
                        {!parsedResult ? (
                          <pre className="raw-result">{latestText}</pre>
                        ) : (
                          <div className="json-grid">
                            {Object.entries(parsedResult).map(([key, value], i) => (
                              <article
                                className="result-card"
                                key={key}
                                style={{ animationDelay: `${i * 60}ms` }}
                              >
                                <h3>{titleize(key)}</h3>
                                <RenderValue value={value} />
                              </article>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </>
  );
}

export default App;
