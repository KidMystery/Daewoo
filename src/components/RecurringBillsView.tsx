import { useMemo } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  Repeat,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { Transaction } from '../types';
import { categories } from '../App';
import { formatFrequency, isLikelyMandatory } from '../lib/recurring';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const round2 = (n: number) => Math.round(n * 100) / 100;
const titleMonth = (date: Date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

type RecurringBillsViewProps = {
  month: Date;
  opening: number;
  closing: number;
  income: number;
  spent: number;
  transactions: Transaction[];
  onTogglePaid: (id: string) => void;
  onAddRecurring: () => void;
  onProjectToNextMonth: () => void;
  onSelectDate: (date: string) => void;
};

export function RecurringBillsView({
  month,
  opening,
  closing,
  income,
  spent,
  transactions,
  onTogglePaid,
  onAddRecurring,
  onProjectToNextMonth,
  onSelectDate,
}: RecurringBillsViewProps) {
  const mk = useMemo(() => {
    const y = month.getFullYear();
    const m = String(month.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }, [month]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(mk)).sort((a, b) => a.date.localeCompare(b.date)),
    [transactions, mk],
  );

  // Mandatory / Recurring bills (expenses)
  const mandatoryBills = useMemo(
    () =>
      monthTransactions
        .filter((t) => t.amount < 0)
        .map((t) => ({
          ...t,
          isMandatory: t.mandatory ?? (t.recurring || isLikelyMandatory(t.title, t.category)),
        }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [monthTransactions],
  );

  const totalMandatoryDue = useMemo(
    () => round2(Math.abs(mandatoryBills.reduce((s, t) => s + t.amount, 0))),
    [mandatoryBills],
  );

  const totalMandatoryPaid = useMemo(
    () => round2(Math.abs(mandatoryBills.filter((t) => t.isPaid).reduce((s, t) => s + t.amount, 0))),
    [mandatoryBills],
  );

  const totalMandatoryPending = round2(totalMandatoryDue - totalMandatoryPaid);
  const paidPercentage = totalMandatoryDue > 0 ? Math.round((totalMandatoryPaid / totalMandatoryDue) * 100) : 100;
  const remainingCushion = round2(closing);

  // Calculate days remaining or overdue relative to today
  const todayStr = new Date().toISOString().slice(0, 10);

  // Category breakdown for test compatibility and category view
  const categoryTotals = useMemo(() => {
    return monthTransactions
      .filter((t) => t.amount < 0)
      .reduce<Record<string, number>>((acc, t) => {
        acc[t.category] = round2((acc[t.category] || 0) + Math.abs(t.amount));
        return acc;
      }, {});
  }, [monthTransactions]);

  const spending = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const maxCategory = Math.max(...spending.map(([, v]) => v), 1);

  return (
    <div className="content fade-in recurring-screen">
      {/* Title Header */}
      <section className="calendar-title">
        <div>
          <p>{titleMonth(month)}</p>
          <h1>Mandatory Bills & Recurring Schedule.</h1>
        </div>
        <button className="submit py-2 px-4 text-xs font-semibold gap-1" onClick={onAddRecurring}>
          <Plus size={16} /> Add Mandatory Bill
        </button>
      </section>

      {/* Hero Obligation Card */}
      <section className="panel mandatory-hero-card">
        <div className="mandatory-hero-content">
          <div className="mandatory-badge">
            <ShieldCheck size={18} />
            <span>MANDATORY BILL OBLIGATIONS</span>
          </div>
          <h2>
            {totalMandatoryPending === 0 && totalMandatoryDue > 0
              ? 'All mandatory bills paid for this month!'
              : `${money.format(totalMandatoryPending)} remaining in mandatory bills`}
          </h2>
          <p>
            Total mandatory commitments for {titleMonth(month)} are <strong>{money.format(totalMandatoryDue)}</strong>.
            Your projected safety cushion after all mandatory bills is <strong>{money.format(remainingCushion)}</strong>.
          </p>

          <div className="mandatory-progress-wrap">
            <div className="progress-bar-bg">
              <div
                className="progress-bar-fill"
                style={{ width: `${Math.min(100, Math.max(0, paidPercentage))}%` }}
              />
            </div>
            <div className="progress-labels">
              <span>{paidPercentage}% satisfied ({money.format(totalMandatoryPaid)} paid)</span>
              <span>{money.format(totalMandatoryPending)} pending</span>
            </div>
          </div>
        </div>
      </section>

      {/* Metrics Row */}
      <div className="mandatory-metrics-grid">
        <div className="panel metric-card">
          <div className="metric-header">
            <span className="metric-icon total"><DollarSign size={18} /></span>
            <small>TOTAL BILLS DUE</small>
          </div>
          <strong>{money.format(totalMandatoryDue)}</strong>
          <span>{mandatoryBills.length} scheduled charges</span>
        </div>

        <div className="panel metric-card">
          <div className="metric-header">
            <span className="metric-icon paid"><CheckCircle2 size={18} /></span>
            <small>PAID SO FAR</small>
          </div>
          <strong className="text-emerald-700">{money.format(totalMandatoryPaid)}</strong>
          <span>{mandatoryBills.filter((t) => t.isPaid).length} completed bills</span>
        </div>

        <div className="panel metric-card">
          <div className="metric-header">
            <span className="metric-icon pending"><Clock size={18} /></span>
            <small>PENDING OBLIGATIONS</small>
          </div>
          <strong className={totalMandatoryPending > 0 ? 'text-amber-800' : 'text-emerald-700'}>
            {money.format(totalMandatoryPending)}
          </strong>
          <span>{mandatoryBills.filter((t) => !t.isPaid).length} bills left to pay</span>
        </div>

        <div className="panel metric-card">
          <div className="metric-header">
            <span className="metric-icon cushion"><Wallet size={18} /></span>
            <small>SURPLUS / CUSHION</small>
          </div>
          <strong>{money.format(remainingCushion)}</strong>
          <span>Closing month balance</span>
        </div>
      </div>

      {/* Schedule of Recurring Mandatory Bills */}
      <section className="panel mt-6">
        <div className="section-head">
          <div>
            <h3>Mandatory Bills Schedule</h3>
            <p>Track due dates, mark charges as paid, and monitor recurring payments</p>
          </div>
          <button className="ghost-button text-xs py-1.5 px-3 w-auto mt-0" onClick={onProjectToNextMonth}>
            <Repeat size={14} /> Copy to Next Month
          </button>
        </div>

        {mandatoryBills.length === 0 ? (
          <div className="empty-day-state">
            <CalendarCheck size={32} className="mx-auto text-emerald-700 mb-2" />
            <h4>No mandatory bills scheduled yet for {titleMonth(month)}</h4>
            <p>Add your repeating bills (Rent, Utilities, Insurance, Loans) to track them automatically.</p>
            <button className="submit mt-4 max-w-xs mx-auto" onClick={onAddRecurring}>
              <Plus size={16} /> Add Mandatory Bill
            </button>
          </div>
        ) : (
          <div className="mandatory-bills-table">
            {mandatoryBills.map((bill) => {
              const meta = categories[bill.category] || categories.Other;
              const Icon = meta.icon;
              const isPaid = !!bill.isPaid;
              const billDate = new Date(`${bill.date}T12:00:00`);
              const isPastDue = !isPaid && bill.date < todayStr;
              const isDueToday = !isPaid && bill.date === todayStr;

              return (
                <div
                  key={bill.id}
                  className={`bill-schedule-row ${isPaid ? 'is-paid' : ''} ${isPastDue ? 'is-overdue' : ''}`}
                >
                  <div className="bill-status-cell">
                    <button
                      className={`bill-paid-checkbox ${isPaid ? 'checked' : ''}`}
                      onClick={() => onTogglePaid(bill.id)}
                      title={isPaid ? 'Mark as Pending' : 'Mark as Paid'}
                      aria-label={`Toggle paid status for ${bill.title}`}
                    >
                      {isPaid ? <Check size={14} strokeWidth={3} /> : null}
                    </button>
                  </div>

                  <div className="bill-date-cell" onClick={() => onSelectDate(bill.date)}>
                    <span className="due-day-num">{billDate.getDate()}</span>
                    <span className="due-month-abbr">
                      {billDate.toLocaleDateString('en-US', { month: 'short' })}
                    </span>
                  </div>

                  <div className={`category-icon ${meta.color}`}>
                    <Icon size={18} strokeWidth={2.2} />
                  </div>

                  <div className="bill-details-cell">
                    <div className="bill-name-wrap">
                      <strong>{bill.title}</strong>
                      {bill.recurring && (
                        <span className="recurring-chip">
                          <Repeat size={10} />
                          {formatFrequency(bill.frequency)}
                        </span>
                      )}
                      {bill.inferred && <span className="inferred-tag">unlabelled</span>}
                    </div>
                    <div className="bill-sub-wrap">
                      <span>{bill.category}</span>
                      {isPaid ? (
                        <span className="badge-paid">Paid</span>
                      ) : isDueToday ? (
                        <span className="badge-today">Due Today</span>
                      ) : isPastDue ? (
                        <span className="badge-overdue">Past Due</span>
                      ) : (
                        <span className="badge-upcoming">
                          Due {billDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="bill-amount-cell">
                    <b>{money.format(Math.abs(bill.amount))}</b>
                    <button
                      className={`quick-pay-btn ${isPaid ? 'is-paid-btn' : ''}`}
                      onClick={() => onTogglePaid(bill.id)}
                    >
                      {isPaid ? 'Paid' : 'Mark Paid'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Category Breakdown for Full Budget Analysis */}
      <section className="panel mt-6">
        <div className="section-head">
          <div>
            <h3>Spending by Category</h3>
            <p>Mandatory and living expenses</p>
          </div>
        </div>
        <div className="bars">
          {spending.map(([cat, val]) => (
            <div className="bar-row" key={cat}>
              <span className={`category-icon ${(categories[cat] || categories.Other).color}`}>
                {(() => {
                  const Icon = (categories[cat] || categories.Other).icon;
                  return <Icon size={18} strokeWidth={2.2} />;
                })()}
              </span>
              <span>{cat}</span>
              <div>
                <i style={{ width: `${(val / maxCategory) * 100}%` }} />
              </div>
              <b>{money.format(val)}</b>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
