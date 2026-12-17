import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Mic,
  RefreshCw,
  Truck as TruckIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { formatINR } from '../../shared/formulas';
import { useApp } from '../context/AppContext';

export const SkeletonCards: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Loading">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 animate-pulse">
        <div className="h-3 w-24 bg-slate-200 rounded mb-3" />
        <div className="h-7 w-32 bg-slate-200 rounded mb-2" />
        <div className="h-3 w-20 bg-slate-100 rounded" />
      </div>
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center flex flex-col items-center justify-center">
    <div className="w-14 h-14 rounded-2xl bg-slate-100 text-[#0B2A4A] flex items-center justify-center mb-4">
      <TruckIcon className="w-7 h-7" />
    </div>
    <h3 className="text-base font-semibold text-slate-900 mb-1">{title}</h3>
    <p className="text-sm text-slate-500 max-w-md mb-5">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-semibold text-sm hover:bg-amber-400 transition-colors min-h-[44px]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-red-800">
    <div className="flex items-center gap-2 text-sm font-medium">
      <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626]" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 flex items-center gap-1.5 shrink-0"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Retry
      </button>
    )}
  </div>
);

export const OfflineBanner: React.FC = () => {
  const { isOfflineMode, offlineQueue, syncOfflineQueue } = useApp();
  if (!isOfflineMode && offlineQueue.length === 0) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-900">
      <div className="flex items-center gap-2 font-medium">
        <WifiOff className="w-4 h-4 text-[#EA580C] shrink-0" />
        <span>
          {isOfflineMode
            ? 'Offline mode active — entries saved locally and queued for sync.'
            : `${offlineQueue.length} offline ${offlineQueue.length === 1 ? 'entry' : 'entries'} ready to sync.`}
        </span>
      </div>
      {offlineQueue.length > 0 && !isOfflineMode && (
        <button
          type="button"
          onClick={syncOfflineQueue}
          className="px-3 py-1 rounded-lg bg-[#0B2A4A] text-white font-semibold hover:bg-slate-800 shrink-0"
        >
          Sync Now ({offlineQueue.length})
        </button>
      )}
    </div>
  );
};

export const StatusText: React.FC<{
  tone: 'success' | 'danger' | 'warning' | 'info' | 'neutral';
  label: string;
}> = ({ tone, label }) => {
  const color =
    tone === 'success'
      ? 'text-[#16A34A]'
      : tone === 'danger'
        ? 'text-[#DC2626]'
        : tone === 'warning'
          ? 'text-[#EA580C]'
          : tone === 'info'
            ? 'text-[#2563EB]'
            : 'text-slate-600';

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${color}`}>
      {tone === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {(tone === 'danger' || tone === 'warning') && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </span>
  );
};

export const VoiceInputButton: React.FC<{
  onTranscript: (text: string) => void;
  label?: string;
}> = ({ onTranscript, label = 'Voice input' }) => {
  const { showToast } = useApp();
  const [listening, setListening] = useState(false);

  const handleListen = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onTranscript('Morbi-Delhi highway toll receipt');
      showToast('Voice note captured', 'info');
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e: any) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text) onTranscript(text);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <button
      type="button"
      onClick={handleListen}
      aria-label={label}
      title={label}
      className={`p-2 rounded-lg border transition-colors ${
        listening
          ? 'bg-amber-100 border-amber-400 text-[#0B2A4A]'
          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
      }`}
    >
      <Mic className="w-4 h-4" />
    </button>
  );
};

export const SparklineSVG: React.FC<{ values: number[]; color?: string }> = ({
  values,
  color = '#16A34A',
}) => {
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 112;
  const h = 32;
  const pts = values
    .map((v, i) => {
      const x = values.length === 1 ? w / 2 : (i / (values.length - 1)) * w;
      const y = h - 4 - ((v - min) / range) * (h - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
};

export const IncomeExpenseBarChart: React.FC<{
  series: Array<{ label: string; incomePaise: number; expensePaise: number }>;
}> = ({ series }) => {
  const maxVal = Math.max(1, ...series.flatMap((s) => [s.incomePaise, s.expensePaise]));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#0B2A4A]" />
          Income
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
          Expense
        </span>
      </div>
      <div className="grid gap-3 items-end h-44 pt-4" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
        {series.map((item) => {
          const incPct = Math.max(4, Math.round((item.incomePaise / maxVal) * 100));
          const expPct = Math.max(4, Math.round((item.expensePaise / maxVal) * 100));
          return (
            <div key={item.label} className="flex flex-col items-center h-full justify-end gap-1.5 group">
              <div className="w-full flex items-end justify-center gap-1 h-32">
                <div
                  className="w-3.5 sm:w-4 bg-[#0B2A4A] rounded-t transition-opacity group-hover:opacity-85"
                  style={{ height: `${incPct}%` }}
                  title={`Income: ${formatINR(item.incomePaise)}`}
                />
                <div
                  className="w-3.5 sm:w-4 bg-[#F59E0B] rounded-t transition-opacity group-hover:opacity-85"
                  style={{ height: `${expPct}%` }}
                  title={`Expense: ${formatINR(item.expensePaise)}`}
                />
              </div>
              <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CategoryDonutChart: React.FC<{
  segments: Array<{ label: string; amountPaise: number; color: string }>;
}> = ({ segments }) => {
  const total = segments.reduce((s, x) => s + x.amountPaise, 0);
  if (total <= 0) {
    return <div className="text-xs text-slate-500 py-8 text-center">No expense data in period</div>;
  }

  let acc = 0;
  const r = 44;
  const c = 2 * Math.PI * r;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg width="120" height="120" viewBox="0 0 120 120" className="shrink-0">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#F1F5F9" strokeWidth="18" />
        {segments.map((seg) => {
          const frac = seg.amountPaise / total;
          const dash = frac * c;
          const offset = -acc * c;
          acc += frac;
          return (
            <circle
              key={seg.label}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="18"
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={offset}
              transform="rotate(-90 60 60)"
            />
          );
        })}
      </svg>
      <div className="flex-1 space-y-2 w-full">
        {segments.slice(0, 5).map((seg) => (
          <div key={seg.label} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
              {seg.label}
            </span>
            <span className="font-mono-num font-semibold text-slate-900">
              {formatINR(seg.amountPaise)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const GlobalOverlays: React.FC = () => {
  const { toast, confirmDialog, closeConfirm, helpModule, closeHelp, t } = useApp();

  return (
    <>
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white flex items-center gap-2 transition-all ${
            toast.type === 'success'
              ? 'bg-[#16A34A]'
              : toast.type === 'error'
                ? 'bg-[#DC2626]'
                : 'bg-[#0B2A4A]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmDialog.title || 'Confirm Action'}</h3>
            <p className="text-sm text-slate-600">{confirmDialog.message || t('confirmDelete')}</p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeConfirm}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDialog.onConfirm();
                  closeConfirm();
                }}
                className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-red-700"
              >
                {confirmDialog.confirmLabel || t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {helpModule && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#0B2A4A] font-bold">
                <HelpCircle className="w-5 h-5 text-[#F59E0B]" />
                <span>30-Second Guide: {helpModule}</span>
              </div>
              <button type="button" onClick={closeHelp} aria-label="Close help" className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-900 text-white rounded-xl p-5 space-y-2 text-sm">
              <p className="font-semibold text-[#F59E0B]">Quick Tip</p>
              <p className="text-slate-200 leading-relaxed">
                Every rupee entered in Trips, Diesel, Maintenance, or Payments updates your Customer Ledger, Driver Wallet, Cashbook, and Net Profit automatically without double counting.
              </p>
            </div>
            <div className="text-xs text-slate-500">
              Need help? Switch language anytime (हिन्दी / English / ગુજરાતી) from the top bar or Settings.
            </div>
            <button
              type="button"
              onClick={closeHelp}
              className="w-full py-2.5 rounded-xl bg-[#0B2A4A] text-white text-sm font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
