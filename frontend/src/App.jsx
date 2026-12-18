import { useEffect, useMemo, useState } from 'react';

const serviceNames = [
  'auth-api', 'ledger', 'media-resize', 'notifications',
  'payments-api', 'reports', 'search', 'web-gateway',
];

const warningNames = {
  EXACT_DUPLICATE_REMOVED: 'Duplicate row removed',
  SERVICE_CASE_NORMALIZED: 'Service name normalized',
  NULL_P95_EXCLUDED: 'Null P95 excluded from average',
  NEGATIVE_COST_EXCLUDED: 'Negative cost excluded from spend',
  MISSING_SERVICE_DAY: 'Expected daily record missing',
  UNKNOWN_SERVICE: 'Unrecognized service name',
};

const money = (value) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 2,
}).format(value ?? 0);

const compact = (value) => new Intl.NumberFormat('en-US', {
  notation: 'compact', maximumFractionDigits: 1,
}).format(value ?? 0);

const dateLabel = (value, year = false) => new Date(`${value}T00:00:00`).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}),
});

function MetricCard({ label, value, detail, icon, accent, suffix }) {
  return (
    <article className="metric-card">
      <div className="metric-topline">
        <span className={`metric-icon ${accent}`}>{icon}</span>
        <span className="metric-detail">{detail}</span>
      </div>
      <div className="metric-value">{value}<span className="metric-suffix">{suffix}</span></div>
      <div className="metric-label">{label}</div>
    </article>
  );
}

function App() {
  const [service, setService] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState({ key: 'date', direction: 'desc' });

  useEffect(() => {
    const controller = new AbortController();
    const query = service ? `?service=${encodeURIComponent(service)}` : '';
    setLoading(true);
    setError('');
    fetch(`/api/dashboard${query}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Dashboard request failed (${response.status})`);
        return response.json();
      })
      .then(setDashboard)
      .catch((cause) => {
        if (cause.name !== 'AbortError') setError(cause.message || 'Unable to load dashboard data.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [service]);

  const sortedRows = useMemo(() => {
    const rows = [...(dashboard?.dailyTrends ?? [])];
    rows.sort((a, b) => {
      const left = a[sort.key];
      const right = b[sort.key];
      const compared = sort.key === 'date'
        ? String(left).localeCompare(String(right))
        : (Number(left ?? -1) - Number(right ?? -1));
      return sort.direction === 'asc' ? compared : -compared;
    });
    return rows;
  }, [dashboard, sort]);

  const warnings = dashboard?.dataQualityWarnings ?? [];
  const alerts = dashboard?.alerts ?? [];
  const metrics = dashboard?.metrics;
  const chartPoints = useMemo(() => {
    const rows = dashboard?.dailyTrends ?? [];
    const width = 900;
    const height = 250;
    const left = 50;
    const right = width - 46;
    const top = 18;
    const bottom = height - 28;
    const maxRequests = Math.max(1, ...rows.map((row) => row.totalRequests));
    const maxErrors = Math.max(1, ...rows.map((row) => row.totalErrors));
    return rows.map((row, index) => ({
      ...row,
      x: rows.length < 2 ? (left + right) / 2 : left + ((right - left) * index) / (rows.length - 1),
      requestY: bottom - ((bottom - top) * row.totalRequests) / maxRequests,
      errorY: bottom - ((bottom - top) * row.totalErrors) / maxErrors,
      bottom,
      index,
      last: index === rows.length - 1,
    }));
  }, [dashboard]);
  const requestPath = chartPoints.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.requestY}`).join(' ');
  const errorPath = chartPoints.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.errorY}`).join(' ');
  const chartMaxRequests = Math.max(1, ...chartPoints.map((point) => point.totalRequests));
  const chartMaxErrors = Math.max(1, ...chartPoints.map((point) => point.totalErrors));
  const requestArea = chartPoints.length
    ? `${requestPath} L${chartPoints.at(-1).x},${chartPoints.at(-1).bottom} L${chartPoints[0].x},${chartPoints[0].bottom} Z`
    : '';

  function changeSort(key) {
    setSort((current) => current.key === key
      ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: key === 'date' ? 'desc' : 'asc' });
  }

  const sortGlyph = (key) => sort.key !== key ? '↕' : sort.direction === 'asc' ? '↑' : '↓';

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="108NXT Operations home">
          <span className="brand-mark">N</span>
          <span className="brand-copy"><strong>108NXT</strong><small>OPERATIONS</small></span>
        </a>
        <div className="topbar-right">
          <span className="live-indicator"><i /> LIVE OVERVIEW</span>
          <span className="topbar-divider" />
          <span className="period-label">30 day window</span>
          <span className="avatar">OL</span>
        </div>
      </header>

      <div className="dashboard-wrap">
        <section className="page-heading">
          <div>
            <div className="eyebrow">OPERATIONS · DAILY BRIEFING</div>
            <h1>Good morning<span className="heading-period">.</span></h1>
            <p className="page-subtitle">A clear view of service health, usage and spend.</p>
          </div>
          <div className="heading-date"><span className="calendar-icon">▦</span> Oct 01 — Oct 30, 2026</div>
        </section>

        {error && <div className="error-state" role="alert"><span>!</span><div><strong>Couldn’t load the dashboard</strong><small>{error}</small></div></div>}

        {alerts.length > 0 && (
          <section className="alert-banner" aria-label="Needs attention">
            <div className="alert-symbol">!</div>
            <div className="alert-copy">
              <div className="alert-kicker"><span>NEEDS ATTENTION</span><i /> CRITICAL</div>
              <h2>{alerts[0].title}</h2>
              <p>{alerts[0].message} Review the search service before today’s traffic ramps up.</p>
            </div>
            <div className="alert-stats">
              <div><strong>{Number(alerts[0].errors).toLocaleString()}</strong><span>ERRORS</span></div>
              <div><strong>{Number(alerts[0].p95Ms).toLocaleString()}<small>ms</small></strong><span>P95 LATENCY</span></div>
            </div>
            <div className="alert-date">OCT 30 <span>→</span></div>
          </section>
        )}

        <section className="section-heading metrics-heading">
          <div><h2>At a glance</h2><span>KEY DECISION METRICS</span></div>
          <div className="service-select-wrap"><span>VIEWING</span>
            <select aria-label="Filter by service" value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">All Services</option>
              {serviceNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <b aria-hidden="true">⌄</b>
          </div>
        </section>

        <section className={`metrics-grid ${loading ? 'is-loading' : ''}`} aria-live="polite">
          <MetricCard label="Total requests" value={metrics ? compact(metrics.totalRequests) : '—'} detail="Across selected period" icon="↗" accent="blue" />
          <MetricCard label="Overall error rate" value={metrics ? Number(metrics.overallErrorRatePercent).toFixed(2) : '—'} suffix="%" detail="Errors ÷ requests" icon="⌁" accent="orange" />
          <MetricCard label="Total spend" value={metrics ? money(metrics.totalSpendUsd) : '—'} detail="Negative costs excluded" icon="$" accent="green" />
          <MetricCard label="Average P95 latency" value={metrics?.averageP95Ms != null ? Math.round(metrics.averageP95Ms).toLocaleString() : '—'} suffix="ms" detail="Null readings excluded" icon="◷" accent="purple" />
        </section>

        <section className="content-grid">
          <article className="panel trend-panel">
            <div className="panel-header">
              <div><div className="eyebrow">SERVICE PERFORMANCE</div><h2>30-day trend</h2></div>
              <div className="chart-legend"><span><i className="legend-request" /> Requests</span><span><i className="legend-errors" /> Errors</span></div>
            </div>
            <div className="chart-area">
              {loading ? <div className="chart-placeholder">Refreshing service data…</div> : (
                <svg className="trend-svg" viewBox="0 0 900 250" preserveAspectRatio="none" role="img" aria-label="Daily requests and errors over the selected 30-day period">
                  <defs><linearGradient id="requestsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5c75ee" stopOpacity=".22" /><stop offset="100%" stopColor="#5c75ee" stopOpacity=".015" /></linearGradient></defs>
                  {[0, 1, 2, 3].map((tick) => {
                    const y = 18 + ((250 - 46) * tick) / 3;
                    return <g key={tick}><line x1="50" x2="854" y1={y} y2={y} stroke="#edf0f5" strokeDasharray="4 5" /><text x="2" y={y + 4} className="axis-label">{compact(chartMaxRequests * (1 - tick / 3))}</text><text x="860" y={y + 4} className="axis-label axis-right">{compact(chartMaxErrors * (1 - tick / 3))}</text></g>;
                  })}
                  <path d={requestArea} fill="url(#requestsFill)" />
                  <path d={requestPath} fill="none" stroke="#6379eb" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                  <path d={errorPath} fill="none" stroke="#ef8b67" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                  {chartPoints.map((point) => <g key={point.date}>
                    {point.index % Math.max(1, Math.floor(chartPoints.length / 6)) === 0 || point.last ? <text x={point.x} y="244" textAnchor="middle" className="axis-label">{dateLabel(point.date)}</text> : null}
                    <circle cx={point.x} cy={point.requestY} r="3.2" fill="#6379eb"><title>{`${dateLabel(point.date, true)} · ${Number(point.totalRequests).toLocaleString()} requests`}</title></circle>
                    <circle cx={point.x} cy={point.errorY} r="3" fill="#ef8b67"><title>{`${dateLabel(point.date, true)} · ${Number(point.totalErrors).toLocaleString()} errors`}</title></circle>
                  </g>)}
                </svg>
              )}
            </div>
            <div className="chart-footnote"><span className="mini-dot" /> Daily totals <span className="footnote-separator">·</span> Dual scale for requests and errors</div>
          </article>

          <aside className="panel quality-panel">
            <div className="panel-header quality-header">
              <div><div className="eyebrow">DATA CONFIDENCE</div><h2>Quality notes</h2></div>
              <span className="quality-count">{warnings.length}</span>
            </div>
            <p className="quality-intro">We checked the source data and applied these safeguards.</p>
            <div className="quality-list">
              {warnings.length === 0 ? <div className="quality-empty"><span>✓</span><div><strong>All clear</strong><small>No data quality notes for this view.</small></div></div> : warnings.map((warning, index) => (
                <div className="quality-item" key={`${warning.code}-${warning.date}-${warning.service}-${index}`}>
                  <span className={`quality-mark ${warning.code === 'NEGATIVE_COST_EXCLUDED' ? 'mark-warn' : ''}`}>{warning.code === 'NEGATIVE_COST_EXCLUDED' ? '!' : '✓'}</span>
                  <div className="quality-text"><strong>{warningNames[warning.code] ?? warning.code}</strong><small>{warning.message}</small>
                    <span className="quality-meta">{warning.service ?? 'Dataset'}{warning.date ? ` · ${dateLabel(warning.date, true)}` : ''}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="quality-footer"><span className="shield-icon">◇</span> Warnings remain visible for a confident review</div>
          </aside>
        </section>

        <section className="panel records-panel">
          <div className="panel-header records-header">
            <div><div className="eyebrow">DAY-BY-DAY BREAKDOWN</div><h2>Daily records</h2></div>
            <span className="record-count">{dashboard?.dailyTrends?.length ?? 0} DAYS <i /> SORT BY COLUMN</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr>
                <SortHeader label="Date" sortKey="date" activeSort={sort} onSort={changeSort} glyph={sortGlyph} />
                <SortHeader label="Requests" sortKey="totalRequests" activeSort={sort} onSort={changeSort} glyph={sortGlyph} />
                <SortHeader label="Errors" sortKey="totalErrors" activeSort={sort} onSort={changeSort} glyph={sortGlyph} />
                <SortHeader label="Error rate" sortKey="errorRatePercent" activeSort={sort} onSort={changeSort} glyph={sortGlyph} />
                <SortHeader label="Spend" sortKey="spendUsd" activeSort={sort} onSort={changeSort} glyph={sortGlyph} />
                <SortHeader label="Average P95" sortKey="averageP95Ms" activeSort={sort} onSort={changeSort} glyph={sortGlyph} />
              </tr></thead>
              <tbody>
                {sortedRows.map((row) => (
                  <tr key={row.date} className={row.date === '2026-10-30' && (!service || service === 'search') ? 'highlight-row' : ''}>
                    <td className="date-cell">{dateLabel(row.date, true)}{row.date === '2026-10-30' && (!service || service === 'search') && <span className="today-tag">SPIKE</span>}</td>
                    <td className="number-cell">{Number(row.totalRequests).toLocaleString()}</td>
                    <td className="number-cell"><span className={row.totalErrors > 5000 ? 'error-number' : ''}>{Number(row.totalErrors).toLocaleString()}</span></td>
                    <td><span className={`rate-pill ${row.errorRatePercent > 1.5 ? 'rate-high' : 'rate-normal'}`}>{Number(row.errorRatePercent).toFixed(2)}%</span></td>
                    <td className="number-cell">{money(row.spendUsd)}</td>
                    <td className="number-cell">{row.averageP95Ms == null ? <span className="missing-value">—</span> : `${Math.round(row.averageP95Ms).toLocaleString()} ms`}</td>
                  </tr>
                ))}
                {!loading && sortedRows.length === 0 && <tr><td colSpan="6" className="empty-row">No daily usage records for this service.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="table-footer">Showing {sortedRows.length} daily records <span>·</span> Select any column heading to sort</div>
        </section>

        <footer className="page-footer"><span>108NXT OPERATIONS CONSOLE</span><span>Usage data · Oct 01–30, 2026 <i /> Updated from source file</span></footer>
      </div>
    </main>
  );
}

function SortHeader({ label, sortKey, activeSort, onSort, glyph }) {
  const active = activeSort.key === sortKey;
  return <th><button className={`sort-button ${active ? 'sort-active' : ''}`} onClick={() => onSort(sortKey)}>{label}<span>{glyph(sortKey)}</span></button></th>;
}

export default App;
