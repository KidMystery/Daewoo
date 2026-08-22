import { useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Repeat,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Transaction } from '../types';
import { categories } from '../App';
import { formatFrequency } from '../lib/recurring';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const round2 = (n: number) => Math.round(n * 100) / 100;

type DailyViewProps = {
  date: string; // YYYY-MM-DD
  month: Date;
  opening: number;
  transactions: Transaction[];
  onDateChange: (date: string) => void;
  onTogglePaid: (id: string) => void;
  onDeleteTransaction: (id: string) => void;
  onAddTransaction: (date: string) => void;
  onSwitchToMonth: () => void;
};

export function DailyView({
  date,
  month,
  opening,
  transactions,
  onDateChange,
  onTogglePaid,
  onDeleteTransaction,
  onAddTransaction,
  onSwitchToMonth,
}: DailyViewProps) {
  const currentDate = useMemo(() => new Date(`${date}T12:00:00`), [date]);
  const year = currentDate.getFullYear();
  const monthIndex = currentDate.getMonth();
  const dayNum = currentDate.getDate();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const mk = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  // Compute daily balances for the month to know start & end balances for this specific day
  const { startBalance, endBalance, dayTxs } = useMemo(() => {
    let running = opening;
    let startBal = opening;
    let endBal = opening;
    const currentMonthTxs = transactions.filter((t) => t.date.startsWith(mk));

    for (let d = 1; d <= daysInMonth; d++) {
      const dKey = `${mk}-${String(d).padStart(2, '0')}`;
      const thisDayTxs = currentMonthTxs.filter((t) => t.date === dKey);
      const daySum = thisDayTxs.reduce((s, t) => s + t.amount, 0);

      if (d === dayNum) {
        startBal = round2(running);
      }
      running = round2(running + daySum);
      if (d === dayNum) {
        endBal = round2(running);
      }
    }

    const dayItems = transactions
      .filter((t) => t.date === date)
      .sort((a, b) => (b.recurring ? 1 : 0) - (a.recurring ? 1 : 0));

    return { startBalance: startBal, endBalance: endBal, dayTxs: dayItems };
  }, [opening, transactions, mk, daysInMonth, dayNum, date]);

  const mandatoryBills = dayTxs.filter((t) => t.amount < 0);
  const incomeTxs = dayTxs.filter((t) => t.amount > 0);
  const totalBillsDue = round2(Math.abs(mandatoryBills.reduce((s, t) => s + t.amount, 0)));
  const totalIncome = round2(incomeTxs.reduce((s, t) => s + t.amount, 0));
  const paidBills = mandatoryBills.filter((t) => t.isPaid);
  const pendingBills = mandatoryBills.filter((t) => !t.isPaid);

  // Shift day by delta
  const shiftDay = (delta: number) => {
    const next = new Date(currentDate);
    next.setDate(currentDate.getDate() + delta);
    const y = next.getFullYear();
    const m = String(next.getMonth() + 1).padStart(2, '0');
    const d = String(next.getDate()).padStart(2, '0');
    onDateChange(`${y}-${m}-${d}`);
  };

  const setToday = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    onDateChange(`${y}-${m}-${d}`);
  };

  // Find next upcoming bill in this month if today has none
  const nextUpcoming = useMemo(() => {
    if (dayTxs.length > 0) return null;
    const futureTxs = transactions
      .filter((t) => t.date > date && t.date.startsWith(mk) && t.amount < 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return futureTxs[0] || null;
  }, [dayTxs, transactions, date, mk]);

  return (
    <div className="content fade-in daily-screen">
      {/* Daily Header & Navigation */}
      <section className="daily-header-card panel">
        <div className="daily-nav-bar">
          <div className="daily-title-group">
            <span className="daily-weekday">
              {currentDate.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase()}
            </span>
            <h2>{currentDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</h2>
          </div>

          <div className="daily-nav-actions">
            <button className="today-pill-btn" onClick={setToday}>
              Today
            </button>
            <div className="day-stepper">
              <button onClick={() => shiftDay(-1)} aria-label="Previous day">
                <ChevronLeft size={19} />
              </button>
              <button onClick={() => shiftDay(1)} aria-label="Next day">
                <ChevronRight size={19} />
              </button>
            </div>
            <button className="mode-toggle-btn" onClick={onSwitchToMonth} title="Switch to Calendar Month View">
              <CalendarIcon size={16} />
              <span>Month</span>
            </button>
          </div>
        </div>

        {/* Horizontal Day Strip Scroller for rapid switching */}
        <div className="day-strip-scroll">
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
            const thisDateKey = `${mk}-${String(d).padStart(2, '0')}`;
            const thisDayDate = new Date(`${thisDateKey}T12:00:00`);
            const isSelected = d === dayNum;
            const hasTx = transactions.some((t) => t.date === thisDateKey);
            const hasPendingBill = transactions.some((t) => t.date === thisDateKey && t.amount < 0 && !t.isPaid);
            const isToday = thisDateKey === new Date().toISOString().slice(0, 10);

            return (
              <button
                key={d}
                className={`day-strip-item ${isSelected ? 'selected' : ''} ${isToday ? 'is-today' : ''}`}
                onClick={() => onDateChange(thisDateKey)}
                aria-label={`${thisDateKey}`}
              >
                <span className="strip-weekday">
                  {thisDayDate.toLocaleDateString('en-US', { weekday: 'narrow' })}
                </span>
                <span className="strip-day-num">{d}</span>
                {hasTx && (
                  <span className={`strip-dot ${hasPendingBill ? 'pending' : 'paid'}`} />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Balance & Mandatory Bill Status Overview */}
      <section className="daily-summary-grid">
        <div className="panel daily-stat-box">
          <small>DAY START BALANCE</small>
          <strong>{money.format(startBalance)}</strong>
          <span className="subtext">Carried from previous day</span>
        </div>

        <div className="panel daily-stat-box bills-highlight">
          <small>MANDATORY BILLS DUE</small>
          <strong className={totalBillsDue > 0 ? 'text-amber-700' : ''}>
            {totalBillsDue > 0 ? `-${money.format(totalBillsDue)}` : '$0.00'}
          </strong>
          <span className="subtext">
            {mandatoryBills.length === 0
              ? 'No bills due today'
              : `${paidBills.length} of ${mandatoryBills.length} paid`}
          </span>
        </div>

        <div className="panel daily-stat-box">
          <small>DAY END BALANCE</small>
          <strong className="text-emerald-800">{money.format(endBalance)}</strong>
          <span className="subtext">
            {totalIncome > 0 ? `+${money.format(totalIncome)} income received` : 'Projected account balance'}
          </span>
        </div>
      </section>

      {/* Main Content Area: Charges on this Day */}
      <div className="daily-charges-container">
        <div className="panel">
          <div className="section-head">
            <div>
              <h3>Scheduled Charges & Mandatory Bills</h3>
              <p>
                {dayTxs.length === 0
                  ? 'Nothing scheduled for this day'
                  : `${dayTxs.length} item${dayTxs.length === 1 ? '' : 's'} on ${currentDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
              </p>
            </div>
            <button className="add-bill-btn" onClick={() => onAddTransaction(date)}>
              <Plus size={15} />
              <span>Add Charge / Bill</span>
            </button>
          </div>

          {dayTxs.length === 0 ? (
            <div className="empty-day-state">
              <div className="empty-day-icon">
                <ShieldCheck size={32} />
              </div>
              <h4>No mandatory bills scheduled for today</h4>
              <p>Your running balance remains steady at <strong>{money.format(endBalance)}</strong>.</p>

              {nextUpcoming && (
                <div className="upcoming-bill-alert" onClick={() => onDateChange(nextUpcoming.date)}>
                  <Clock size={16} />
                  <div>
                    <span>Next upcoming bill: <strong>{nextUpcoming.title}</strong> ({money.format(Math.abs(nextUpcoming.amount))})</span>
                    <small>Due on {new Date(`${nextUpcoming.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small>
                  </div>
                  <ChevronRight size={16} />
                </div>
              )}

              <button className="submit mt-4 max-w-xs mx-auto" onClick={() => onAddTransaction(date)}>
                <Plus size={16} /> Add Mandatory Charge
              </button>
            </div>
          ) : (
            <div className="daily-bill-items">
              {dayTxs.map((t) => {
                const isIncome = t.amount > 0;
                const isPaid = !!t.isPaid;
                const meta = categories[t.category] || categories.Other;
                const Icon = meta.icon;

                return (
                  <div
                    key={t.id}
                    className={`daily-bill-row ${isPaid ? 'is-paid' : 'is-pending'} ${isIncome ? 'is-income' : ''}`}
                  >
                    {!isIncome && (
                      <button
                        className={`bill-paid-toggle ${isPaid ? 'checked' : ''}`}
                        onClick={() => onTogglePaid(t.id)}
                        title={isPaid ? 'Mark as Unpaid / Pending' : 'Mark as Paid'}
                        aria-label={`Mark ${t.title} as ${isPaid ? 'unpaid' : 'paid'}`}
                      >
                        {isPaid ? <CheckCircle2 size={20} /> : <div className="unpaid-circle" />}
                      </button>
                    )}

                    <div className={`category-icon ${meta.color}`}>
                      <Icon size={18} strokeWidth={2.2} />
                    </div>

                    <div className="daily-bill-info">
                      <div className="daily-bill-title-row">
                        <strong>{t.title}</strong>
                        {t.recurring && (
                          <span className="recurring-badge">
                            <Repeat size={10} />
                            {formatFrequency(t.frequency)}
                          </span>
                        )}
                        {t.inferred && <span className="inferred-tag">unlabelled</span>}
                      </div>
                      <div className="daily-bill-meta">
                        <span>{t.category}</span>
                        {!isIncome && (
                          <span className={`status-pill ${isPaid ? 'paid' : 'due'}`}>
                            {isPaid ? 'Paid' : 'Due / Pending'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="daily-bill-amount-group">
                      <b className={isIncome ? 'positive' : 'negative'}>
                        {isIncome ? '+' : '-'}{money.format(Math.abs(t.amount))}
                      </b>
                      <button
                        className="bill-delete-btn"
                        onClick={() => onDeleteTransaction(t.id)}
                        title="Delete this charge"
                        aria-label={`Delete ${t.title}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
