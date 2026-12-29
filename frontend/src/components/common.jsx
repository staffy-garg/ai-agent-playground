import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react';

export const PageHeader = ({ title, children }) => (
  <header className="mb-6">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {children && <p className="mt-1 text-sm text-slate-500">{children}</p>}
  </header>
);

export const Spinner = ({ label = 'Loading…' }) => (
  <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
    <Loader2 size={16} className="animate-spin" /> {label}
  </p>
);

export const ErrorBox = ({ children }) => (
  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
    <AlertTriangle size={16} className="mt-0.5 shrink-0" /> <span>{children}</span>
  </div>
);

export const StatusIcon = ({ ok }) =>
  ok ? <CheckCircle2 size={16} className="shrink-0 text-emerald-600" aria-label="succeeded" />
     : <XCircle size={16} className="shrink-0 text-red-600" aria-label="failed" />;

export const Json = ({ value }) => (
  <pre className="max-h-96 overflow-auto rounded-lg bg-slate-900 p-3 text-xs whitespace-pre-wrap break-words text-slate-100">
    {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
  </pre>
);
