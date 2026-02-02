import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

interface Row {
  month: string;
  created_value: string;
  won_value: string;
  created_count?: string;
  won_count?: string;
}

interface Props {
  data: Row[];
  granularity?: 'month' | 'day';
}

const AreaLineChart: React.FC<Props> = ({ data, granularity = 'month' }) => {
  const isDaily = granularity === 'day';
  const parsed = data.map((r) => ({
    month: r.month,
    created: Number(r.created_value || '0'),
    wonAmount: Number(r.won_value || '0'),
    wonCount: Number(r.won_count || '0'),
    createdCount: Number(r.created_count || '0')
  }));

  const handleDownloadJSON = () => {
    try {
      const filename = `timeseries-${new Date().toISOString().slice(0,10)}.json`;
      const content = JSON.stringify(data, null, 2);
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      // swallow — nothing to do
      // eslint-disable-next-line no-console
      console.error('download failed', e);
    }
  };

  return (
    <div style={{ width: '100%', minHeight: 320, minWidth: 0, position: 'relative' }} className="bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700 p-4">
      {/* download button (small) */}
      <button
        onClick={handleDownloadJSON}
        title="Download timeseries as JSON"
        aria-label="Download timeseries"
        style={{
          position: 'absolute',
          right: 12,
          top: 12,
          zIndex: 10,
          background: 'transparent',
          border: 'none',
          padding: 6,
          cursor: 'pointer'
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
          <path d="M12 3v10" stroke="#374151" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7 8l5 5 5-5" stroke="#374151" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M21 21H3" stroke="#374151" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={parsed}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis yAxisId="left" tickFormatter={(v) => isDaily ? String(v) : `$${Number(v).toLocaleString()}`} />
          <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => String(v)} />
          <Tooltip formatter={(value: any, name?: string) => {
            // format currency for amount series, plain number for counts
            if (!isDaily && (name === 'Amount created' || name === 'Won amount')) return `$${Number(value).toLocaleString()}`;
            return String(value);
          }} />
          {/* disable built-in legend and render custom signature below for clearer explanations */}
          <Legend content={() => null} />
          {!isDaily && <Area yAxisId="left" type="monotone" dataKey="created" name="Amount created" fill="#60A5FA" stroke="#3B82F6" />}
          {!isDaily && <Line yAxisId="left" type="monotone" dataKey="wonAmount" name="Won amount" stroke="#F59E0B" dot={{ r: 3 }} />}
          <Line yAxisId="right" type="monotone" dataKey="wonCount" name="Won (count)" stroke="#10B981" dot={{ r: 2 }} />
          <Line yAxisId="right" type="monotone" dataKey="createdCount" name="Created (count)" stroke="#1E3A8A" dot={{ r: isDaily ? 4 : 2 }} strokeWidth={isDaily ? 2 : 1} />
        </ComposedChart>
      </ResponsiveContainer>
      {/* Custom signature / legend with explanations */}
      <div className="mt-3 flex flex-wrap gap-4 items-center justify-center text-sm text-gray-400 dark:text-gray-300">
        {!isDaily && (
          <>
            <div className="flex items-center gap-2">
              <span style={{ width: 12, height: 8, background: '#60A5FA', display: 'inline-block', borderRadius: 2 }} />
              <span>Amount created — monthly sum of created opportunities ($)</span>
            </div>
            <div className="flex items-center gap-2">
              <span style={{ width: 12, height: 2, background: '#F59E0B', display: 'inline-block', borderRadius: 2 }} />
              <span>Won amount — sum of closed won opportunities ($)</span>
            </div>
          </>
        )}
        <div className="flex items-center gap-2">
          <span style={{ width: 12, height: 2, background: '#10B981', display: 'inline-block', borderRadius: 2 }} />
          <span>Won (count) — number of opportunities closed won</span>
        </div>
        <div className="flex items-center gap-2">
          <span style={{ width: 12, height: 2, background: '#1E3A8A', display: 'inline-block', borderRadius: 2 }} />
          <span>{isDaily ? 'Created (count) — number of opportunities created per day' : 'Created (count) — number of opportunities created'}</span>
        </div>
      </div>
    </div>
  );
};

export default AreaLineChart;
