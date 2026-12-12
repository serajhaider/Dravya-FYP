import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, MinusCircle, XCircle } from 'lucide-react';
import { useI18n } from '../context/I18nContext';

const STYLE_MAP = {
  match: { cls: 'bg-[#EAF7F4] text-[#23836B] border-[#23836B]/25', Icon: CheckCircle2 },
  confirmed: { cls: 'bg-[#EAF7F4] text-[#23836B] border-[#23836B]/25', Icon: CheckCircle2 },
  reviewed: { cls: 'bg-[#EAF7F4] text-[#23836B] border-[#23836B]/25', Icon: CheckCircle2 },
  completed: { cls: 'bg-[#EAF7F4] text-[#23836B] border-[#23836B]/25', Icon: CheckCircle2 },
  difference: { cls: 'bg-[#FEF2F2] text-[#C44848] border-[#C44848]/30', Icon: XCircle },
  failed: { cls: 'bg-[#FEF2F2] text-[#C44848] border-[#C44848]/30', Icon: XCircle },
  needs_review: { cls: 'bg-[#FFF7ED] text-[#B76A18] border-[#B76A18]/30', Icon: AlertTriangle },
  review_required: { cls: 'bg-[#FFF7ED] text-[#B76A18] border-[#B76A18]/30', Icon: AlertTriangle },
  in_review: { cls: 'bg-[#FFF7ED] text-[#B76A18] border-[#B76A18]/30', Icon: Clock },
  missing_from_offer: { cls: 'bg-[#FFF7ED] text-[#B76A18] border-[#B76A18]/30', Icon: MinusCircle },
  missing_from_contract: { cls: 'bg-[#FFF7ED] text-[#B76A18] border-[#B76A18]/30', Icon: MinusCircle },
  missing_from_both: { cls: 'bg-slate-100 text-[#64748B] border-slate-300', Icon: HelpCircle },
  insufficient_information: { cls: 'bg-slate-100 text-[#64748B] border-slate-300', Icon: HelpCircle },
};

export function StatusBadge({ status, label }) {
  const { t } = useI18n();
  const cfg = STYLE_MAP[status] || {
    cls: 'bg-slate-100 text-[#182532] border-[#E1E8ED]',
    Icon: Clock,
  };
  const Icon = cfg.Icon;
  const text = label || t.outcomes[status] || String(status || '').replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${cfg.cls}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
