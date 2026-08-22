import { Calendar as CalendarIcon, CheckCircle2, Plus, Repeat, Trash2, X } from 'lucide-react';
import { Transaction } from '../types';
import { categories } from '../App';
import { formatFrequency } from '../lib/recurring';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const round2 = (n: number) => Math.round(n * 100) / 100;

type DayDrawerProps = {
  date: string;
  transactions: Transaction[];
  onClose: () => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onTogglePaid: (id: string) => void;
  onOpenDailyView: (date: string) => void;
};

export function DayDrawer({
  date,
  transactions,
  onClose,
  onAdd,
  onDelete,
  onTogglePaid,
  onOpenDailyView,
}: DayDrawerProps) {
  const dateObj = new Date(`${date}T12:00:00`);
  const net = round2(transactions.reduce((s, t) => s + t.amount, 0));

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer">
        <div className="drawer-handle" />
        <div className="modal-head">
          <div>
            <p>{dateObj.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase()}</p>
            <h2>{dateObj.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</h2>
          </div>
          <button onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="day-total">
          <span>Daily Net Change</span>
          <strong className={net > 0 ? 'positive' : ''}>
            {net > 0 ? '+' : ''}{money.format(net)}
          </strong>
        </div>

        <button
          className="ghost-button mb-3 text-xs flex items-center justify-center gap-1.5 py-2"
          onClick={() => {
            onClose();
            onOpenDailyView(date);
          }}
        >
          <CalendarIcon size={15} /> Open Full Daily View
        </button>

        {transactions.length === 0 ? (
          <div className="empty">
            <p>No mandatory bills or income on this day.</p>
          </div>
        ) : (
          <div className="transaction-list">
            {transactions.map((t) => {
              const meta = categories[t.category] || categories.Other;
              const Icon = meta.icon;
              const isIncome = t.amount > 0;
              const isPaid = !!t.isPaid;

              return (
                <div key={t.id} className="drawer-item-card">
                  <div className="flex items-center gap-2.5 w-full">
                    {!isIncome && (
                      <button
                        className={`bill-paid-toggle-mini ${isPaid ? 'checked' : ''}`}
                        onClick={() => onTogglePaid(t.id)}
                        title={isPaid ? 'Mark as Unpaid' : 'Mark as Paid'}
                        aria-label={`Toggle paid for ${t.title}`}
                      >
                        {isPaid ? <CheckCircle2 size={18} /> : <div className="unpaid-circle-mini" />}
                      </button>
                    )}

                    <span className={`category-icon ${meta.color}`}>
                      <Icon size={17} strokeWidth={2.2} />
                    </span>

                    <div className="transaction-copy">
                      <strong>
                        {t.title}
                        {t.inferred && <em className="inferred-tag">unlabelled</em>}
                      </strong>
                      <small>
                        {t.category}
                        {t.recurring && ` · ${formatFrequency(t.frequency)}`}
                        {!isIncome && (isPaid ? ' · Paid' : ' · Due')}
                      </small>
                    </div>

                    <b className={`ml-auto text-xs ${isIncome ? 'positive' : ''}`}>
                      {isIncome ? '+' : ''}{money.format(t.amount)}
                    </b>
                  </div>

                  <button
                    className="delete-transaction"
                    onClick={() => onDelete(t.id)}
                  >
                    Remove {t.title}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <button className="submit mt-4" onClick={onAdd}>
          <Plus size={18} /> Add on this day
        </button>
      </aside>
    </div>
  );
}
