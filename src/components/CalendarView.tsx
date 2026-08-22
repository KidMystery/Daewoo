import React from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { Transaction } from '../types';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const dateKey = (date: Date) => `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
const shortDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const round2 = (n: number) => Math.round(n * 100) / 100;

type CalendarViewProps = {
  month: Date;
  shiftMonth: (n: number) => void;
  transactions: Transaction[];
  opening: number;
  closing: number;
  onSelectDate: (d: string) => void;
  onOpenDailyView: (d?: string) => void;
  rail: React.ReactNode;
};

export function CalendarView({
  month,
  shiftMonth,
  transactions,
  opening,
  closing,
  onSelectDate,
  onOpenDailyView,
  rail,
}: CalendarViewProps) {
  const year = month.getFullYear();
  const mi = month.getMonth();
  const days = new Date(year, mi + 1, 0).getDate();
  const offset = new Date(year, mi, 1).getDay();

  const balances: Record<number, number> = {};
  let running = opening;
  for (let day = 1; day <= days; day++) {
    running = round2(
      running + transactions.filter((t) => Number(t.date.slice(-2)) === day).reduce((s, t) => s + t.amount, 0),
    );
    balances[day] = running;
  }
  const lowest = Object.values(balances).length ? Math.min(...Object.values(balances)) : opening;
  const totalMandatoryBills = transactions.filter((t) => t.amount < 0).length;

  return (
    <div className="content fade-in calendar-screen">
      <section className="calendar-title">
        <div>
          <p>Mandatory Budget Calendar</p>
          <h1>Plan every day.</h1>
        </div>

        <div className="calendar-header-controls">
          {/* Option for Daily View vs Month View */}
          <div className="view-mode-pill-group">
            <button className="view-mode-pill active">
              <CalendarDays size={14} />
              <span>Month</span>
            </button>
            <button
              className="view-mode-pill"
              onClick={() => onOpenDailyView()}
              title="Switch to Daily Scrubber View"
            >
              <Clock size={14} />
              <span>Daily</span>
            </button>
          </div>

          <div className="month-control">
            <button onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <ChevronLeft size={19} />
            </button>
            <strong>
              {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </strong>
            <button onClick={() => shiftMonth(1)} aria-label="Next month">
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
      </section>

      <div className="calendar-layout">
        <div className="calendar-main">
          <div className="calendar-summary">
            <div>
              <small>OPENING</small>
              <strong>{money.format(opening)}</strong>
            </div>
            <div>
              <small>MONTH END</small>
              <strong>{money.format(closing)}</strong>
            </div>
            <div>
              <small>LOWEST</small>
              <strong>{money.format(lowest)}</strong>
            </div>
            <div>
              <small>ENTRIES</small>
              <strong>{transactions.length}</strong>
            </div>
          </div>

          <section className="calendar-card">
            <div className="weekdays">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="calendar-grid">
              {Array.from({ length: offset }).map((_, i) => (
                <span className="day blank" key={`b${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => i + 1).map((day) => {
                const dk = `${monthKey(month)}-${String(day).padStart(2, '0')}`;
                const tx = transactions.filter((t) => t.date === dk);
                const net = round2(tx.reduce((s, t) => s + t.amount, 0));
                const isToday = dk === dateKey(new Date());
                const hasPendingBills = tx.some((t) => t.amount < 0 && !t.isPaid);

                return (
                  <button
                    className={`day ${isToday ? 'today' : ''} ${tx.length ? 'has-tx' : ''} ${hasPendingBills ? 'has-pending' : ''}`}
                    key={day}
                    onClick={() => onSelectDate(dk)}
                    aria-label={`${shortDate(dk)}, balance ${money.format(balances[day])}`}
                  >
                    <div className="day-top-row">
                      <span className="day-number">{day}</span>
                      {hasPendingBills && <span className="day-pending-dot" title="Pending bills due" />}
                    </div>

                    <div className="day-tx-pills">
                      {tx.slice(0, 2).map((t) => (
                        <i
                          key={t.id}
                          className={`${t.amount > 0 ? 'in' : 'out'} ${t.isPaid ? 'paid-item' : ''}`}
                          title={`${t.title}: ${money.format(t.amount)}`}
                        >
                          {t.title}
                        </i>
                      ))}
                      {tx.length > 2 && <span className="more-tag">+{tx.length - 2}</span>}
                    </div>

                    {net !== 0 && (
                      <em className={net > 0 ? 'positive' : ''}>
                        {net > 0 ? '+' : ''}
                        {money.format(net)}
                      </em>
                    )}
                    <b>{money.format(balances[day])}</b>
                  </button>
                );
              })}
            </div>
          </section>
          <p className="swipe-hint">
            <ChevronLeft size={14} /> Swipe to change month <ChevronRight size={14} />
          </p>
        </div>
        {rail}
      </div>
    </div>
  );
}
