import { useState } from 'react';
import { Plus, Repeat, Sparkles, X } from 'lucide-react';
import { Frequency, Transaction } from '../types';
import { categories } from '../App';

type AddTransactionModalProps = {
  defaultDate: string;
  onClose: () => void;
  onAdd: (t: Transaction) => void;
};

const COMMON_BILL_PRESETS = [
  { title: 'Rent / Mortgage', category: 'Housing', defaultAmount: '1200' },
  { title: 'Car Insurance', category: 'Transport', defaultAmount: '135' },
  { title: 'Electric & Utility', category: 'Housing', defaultAmount: '85' },
  { title: 'Internet & Wifi', category: 'Housing', defaultAmount: '65' },
  { title: 'Mobile Phone', category: 'Housing', defaultAmount: '70' },
  { title: 'Auto Loan / Transport', category: 'Transport', defaultAmount: '250' },
  { title: 'Health Insurance', category: 'Other', defaultAmount: '180' },
  { title: 'Groceries Budget', category: 'Groceries', defaultAmount: '150' },
  { title: 'Paycheck', category: 'Income', defaultAmount: '1500', isIncome: true },
];

export function AddTransactionModal({ defaultDate, onClose, onAdd }: AddTransactionModalProps) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState('Housing');
  const [recurring, setRecurring] = useState(true); // Default to recurring since user asked for recurring charges!
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [isPaid, setIsPaid] = useState(false);

  const applyPreset = (preset: typeof COMMON_BILL_PRESETS[0]) => {
    setTitle(preset.title);
    if (preset.isIncome) {
      setKind('income');
      setCategory('Income');
    } else {
      setKind('expense');
      setCategory(preset.category);
    }
    if (!amount) {
      setAmount(preset.defaultAmount);
    }
    setRecurring(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Math.abs(Number(amount));
    if (!title.trim() || !value) return;

    onAdd({
      id: crypto.randomUUID(),
      title: title.trim(),
      amount: kind === 'income' ? value : -value,
      date,
      category: kind === 'income' ? 'Income' : category,
      recurring,
      frequency: recurring ? frequency : undefined,
      isPaid: kind === 'income' ? true : isPaid,
      mandatory: kind === 'expense' && recurring,
    });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <p>NEW CHARGE</p>
            <h2>{recurring ? 'Add Recurring Mandatory Bill' : 'Add Transaction'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Quick Presets for Mandatory Bills */}
        <div className="preset-strip">
          <span className="preset-label">
            <Sparkles size={12} /> Quick Presets:
          </span>
          <div className="preset-buttons">
            {COMMON_BILL_PRESETS.slice(0, 5).map((p) => (
              <button
                type="button"
                key={p.title}
                className="preset-btn"
                onClick={() => applyPreset(p)}
              >
                {p.title.split('/')[0].trim()}
              </button>
            ))}
          </div>
        </div>

        <div className="type-toggle">
          <button
            type="button"
            className={kind === 'expense' ? 'active' : ''}
            onClick={() => { setKind('expense'); if (category === 'Income') setCategory('Housing'); }}
          >
            Mandatory Bill / Expense
          </button>
          <button
            type="button"
            className={kind === 'income' ? 'active income' : ''}
            onClick={() => { setKind('income'); setCategory('Income'); }}
          >
            Income / Paycheck
          </button>
        </div>

        <label className="amount-input">
          <span>Amount</span>
          <div>
            <b>$</b>
            <input
              autoFocus
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </label>

        <label>
          <span>Description / Bill Name</span>
          <input
            placeholder="What was it for?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        {/* Recurring Charge Switcher */}
        <div className="recurring-control-box">
          <label className="recurring-toggle-label">
            <input
              type="checkbox"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
            />
            <div>
              <strong>
                <Repeat size={14} /> Recurring mandatory charge
              </strong>
              <small>Repeats on a scheduled interval (e.g. monthly due date)</small>
            </div>
          </label>

          {recurring && (
            <div className="frequency-selector mt-2">
              <label>
                <span>Frequency</span>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as Frequency)}
                >
                  <option value="monthly">Monthly (Every month)</option>
                  <option value="biweekly">Every 2 Weeks (Bi-weekly)</option>
                  <option value="weekly">Weekly</option>
                  <option value="quarterly">Quarterly (Every 3 months)</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
            </div>
          )}
        </div>

        <div className="form-row">
          <label>
            <span>Due Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>

          {kind === 'expense' ? (
            <label>
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {Object.keys(categories)
                  .filter((x) => x !== 'Income')
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </select>
            </label>
          ) : (
            <label>
              <span>Category</span>
              <input value="Income" disabled />
            </label>
          )}
        </div>

        {kind === 'expense' && (
          <label className="paid-toggle-row">
            <input
              type="checkbox"
              checked={isPaid}
              onChange={(e) => setIsPaid(e.target.checked)}
            />
            <span>Mark as already paid for this cycle</span>
          </label>
        )}

        <button className="submit" type="submit">
          <Plus size={16} /> Add transaction
        </button>
      </form>
    </div>
  );
}
