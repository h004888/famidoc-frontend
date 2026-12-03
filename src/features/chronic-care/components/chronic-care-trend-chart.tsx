'use client';

import { CHART_DATES } from './chronic-care.data';

interface ChartPoint {
  x: number;
  y: number;
  val: number;
}

interface ChronicCareTrendChartProps {
  profileName: string;
  timeRange: '7d' | '30d' | '90d';
  sysCoords: ChartPoint[];
  diaCoords: ChartPoint[];
  onTimeRangeChange: (range: '7d' | '30d' | '90d') => void;
}

export function ChronicCareTrendChart({
  profileName,
  timeRange,
  sysCoords,
  diaCoords,
  onTimeRangeChange,
}: ChronicCareTrendChartProps) {
  return (
    <section className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/70 shadow-xs space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-2xs">
            <span className="material-symbols-outlined text-[24px]">
              ssid_chart
            </span>
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Biểu Đồ Xu Hướng Huyết Áp: {profileName}
            </h3>
            <p className="text-xs text-slate-500">
              Theo dõi tương quan Huyết áp tâm thu (SYS) và tâm trương (DIA)
              theo ngày
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4">
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-full bg-primary" />
              <span>Tâm thu (SYS)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>Tâm trương (DIA)</span>
            </span>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-xl">
            {[
              { id: '7d', label: '7 ngày' },
              { id: '30d', label: '30 ngày' },
              { id: '90d', label: '3 tháng' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() =>
                  onTimeRangeChange(r.id as '7d' | '30d' | '90d')
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  timeRange === r.id
                    ? 'bg-white text-primary shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="w-full overflow-x-auto py-2">
        <svg viewBox="0 0 700 205" className="h-48 w-full sm:h-56">
          <line x1="40" y1="30" x2="670" y2="30" stroke="#f1f5f9" strokeWidth="1" />
          <text x="8" y="34" fontSize="10" fill="#94a3b8" fontWeight="500">
            150
          </text>
          <line x1="40" y1="75" x2="670" y2="75" stroke="#f1f5f9" strokeWidth="1" />
          <text x="8" y="79" fontSize="10" fill="#94a3b8" fontWeight="500">
            130
          </text>
          <line x1="40" y1="120" x2="670" y2="120" stroke="#f1f5f9" strokeWidth="1" />
          <text x="8" y="124" fontSize="10" fill="#94a3b8" fontWeight="500">
            90
          </text>
          <line x1="40" y1="165" x2="670" y2="165" stroke="#f1f5f9" strokeWidth="1" />
          <text x="8" y="169" fontSize="10" fill="#94a3b8" fontWeight="500">
            70
          </text>

          <line
            x1="40"
            y1="52"
            x2="670"
            y2="52"
            stroke="#fda4af"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text
            x="665"
            y="45"
            fontSize="10"
            fill="#e11d48"
            fontWeight="600"
            textAnchor="end"
          >
            Ngưỡng chú ý: 140 mmHg
          </text>

          <polyline
            fill="none"
            stroke="#0037c1"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={sysCoords.map((p) => `${p.x},${p.y}`).join(' ')}
          />
          {sysCoords.map((p, idx) => {
            const isHigh = p.val >= 135;
            return (
              <g key={idx}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHigh ? '5.5' : '4.5'}
                  fill={isHigh ? '#fa8c16' : '#0037c1'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={p.x}
                  y={p.y - 10}
                  fontSize="10"
                  fontWeight="600"
                  fill={isHigh ? '#d46b08' : '#0037c1'}
                  textAnchor="middle"
                >
                  {p.val}
                </text>
              </g>
            );
          })}

          <polyline
            fill="none"
            stroke="#10b981"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={diaCoords.map((p) => `${p.x},${p.y}`).join(' ')}
          />
          {diaCoords.map((p, idx) => (
            <g key={idx}>
              <circle
                cx={p.x}
                cy={p.y}
                r="4.5"
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={p.x}
                y={p.y + 16}
                fontSize="10"
                fontWeight="600"
                fill="#059669"
                textAnchor="middle"
              >
                {p.val}
              </text>
            </g>
          ))}

          {CHART_DATES.map((d, idx) => (
            <text
              key={idx}
              x={65 + idx * 95}
              y="195"
              fontSize="10"
              fontWeight="500"
              fill="#64748b"
              textAnchor="middle"
            >
              {d}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
}
