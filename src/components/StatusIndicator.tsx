import { AlertTriangle, CheckCircle2, Clock, MinusCircle } from 'lucide-react';
import type { DoseStatus } from '../types.ts';

interface StatusIndicatorProps {
  status: DoseStatus;
}

export function StatusIndicator({ status }: StatusIndicatorProps) {
  switch (status) {
    case 'TAKEN':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>Taken</span>
        </span>
      );
    case 'PENDING':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>Pending</span>
        </span>
      );
    case 'SKIPPED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <MinusCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span>Skipped</span>
        </span>
      );
    case 'MISSED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>Missed</span>
        </span>
      );
  }
}
