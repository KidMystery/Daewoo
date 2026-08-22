import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, BarChart3, Bell, CalendarDays, Check,
  ChevronLeft, ChevronRight, Cloud, Coffee, CreditCard, Download,
  FileSpreadsheet, Home, Loader2, MoreHorizontal, PencilLine, Plus, Settings,
  ShoppingBasket, Sparkles, TrainFront, Utensils, Wallet, X,
} from 'lucide-react';
import {
  importFromSheet, parseBudgetSheet, type ImportedMonth,
} from './lib/sheets';
import { JANUARY_2024_CSV } from './fixtures/january2024';

export type Transaction = {
  id: string;
  title: string;
  amount: number;
  date: string;
  category: string;
  recurring?: boolean;
  inferred?: boolean;
};

type View = 'calendar' | 'entry' | 'insights' | 'settings';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const dateKey = (date: Date) => `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
const titleMonth = (date: Date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const shortDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const round2 = (n: number) => Math.round(n * 100) / 100;

export const categories: Record<string, { icon: typeof Wallet; color: string }> = {
  Income: { icon: ArrowDownLeft, color: 'mint' },
  Housing: { icon: Home, color: 'purple' },
  Transport: { icon: TrainFront, color: 'blue' },
  Groceries: { icon: ShoppingBasket, color: 'orange' },
  Food: { icon: Utensils, color: 'pink' },
  Coffee: { icon: Coffee, color: 'amber' },
  Other: { icon: CreditCard, color: 'gray' },
};

const STORE = {
  transactions: 'dayfund-transactions',
  openings: 'dayfund-openings',
  sheet: 'dayfund-sheet-url',
  month: 'dayfund-month',
};

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function CategoryIcon({ category }: { category: string }) {
  const meta = categories[category] || categories.Other;
  const Icon = meta.icon;
  return <span className={`category-icon ${meta.color}`}><Icon size={18} strokeWidth={2.2} /></span>;
}

function Logo() {
  return <div className="brand"><span className="brand-mark"><Wallet size={19} /></span><span>Dayfund</span></div>;
}

function MonthControl({ month, shiftMonth }: { month: Date; shiftMonth: (n: number) => void }) {
  return (
    <div className="month-control">
      <button onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft size={19} /></button>
      <strong>{titleMonth(month)}</strong>
      <button onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight size={19} /></button>
    </div>
  );
}

function App() {
  const isMobile = useMediaQuery('(max-width: 860px)');
  const [view, setView] = useState<View>('calendar');
  const [month, setMonth] = useState(() => {
    const saved = localStorage.getItem(STORE.month);
    if (saved && /^\d{4}-\d{2}$/.test(saved)) {
      const [y, m] = saved.split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    return new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  });
  const [transactions, setTransactions] = useState<Transaction[]>(() => load<Transaction[]>(STORE.transactions, []));
  const [openings, setOpenings] = useState<Record<string, number>>(() => load<Record<string, number>>(STORE.openings, {}));
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => { localStorage.setItem(STORE.transactions, JSON.stringify(transactions)); }, [transactions]);
  useEffect(() => { localStorage.setItem(STORE.openings, JSON.stringify(openings)); }, [openings]);
  useEffect(() => { localStorage.setItem(STORE.month, monthKey(month)); }, [month]);

  const mk = monthKey(month);
  const opening = openings[mk] ?? 0;
  const setOpening = (value: number) => setOpenings((o) => ({ ...o, [mk]: value }));

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(mk)).sort((a, b) => a.date.localeCompare(b.date)),
    [transactions, mk],
  );
  const income = round2(monthTransactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0));
  const spent = round2(Math.abs(monthTransactions.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0)));
  const closing = round2(opening + income - spent);
  const today = dateKey(new Date());
  const isEmpty = transactions.length === 0;

  const shiftMonth = (delta: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3000); };

  // Horizontal swipe moves months; vertical drags are ignored so the page can scroll.
  const onTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) shiftMonth(dx < 0 ? 1 : -1);
  };

  const applyImport = (imported: ImportedMonth, source: string) => {
    setTransactions((prev) => [
      ...prev.filter((t) => !t.date.startsWith(imported.monthKey)),
      ...imported.transactions,
    ]);
    setOpenings((o) => ({ ...o, [imported.monthKey]: imported.opening }));
    setMonth(new Date(imported.year, imported.month - 1, 1));
    setView('calendar');
    setImportOpen(false);
    const inferred = imported.transactions.filter((t) => t.inferred).length;
    showToast(
      `${imported.label} imported from ${source} — ${imported.transactions.length} entries` +
        (inferred ? `, ${inferred} unlabelled` : ''),
    );
  };

  const addTransaction = (t: Transaction) => {
    setTransactions((v) => [...v, t]);
    setAddOpen(false);
    showToast('Transaction added');
  };

  const entryPanel = (
    <EntryPanel
      month={month}
      opening={opening}
      closing={closing}
      income={income}
      spent={spent}
      transactions={monthTransactions}
      onOpeningChange={setOpening}
      onAdd={() => setAddOpen(true)}
      onSelect={setSelectedDate}
      onImport={() => setImportOpen(true)}
    />
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <Logo />
        <div className="top-actions">
          <button className="sync-pill" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet size={15} /><span>Sheet</span><span className="status-dot" />
          </button>
          <button className="icon-button" aria-label="Notifications"><Bell size={19} /><i /></button>
          <button className="avatar">K</button>
        </div>
      </header>

      <main className="page" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {isEmpty && view !== 'settings' ? (
          <EmptyState onImport={() => setImportOpen(true)} />
        ) : (
          <>
            {view === 'calendar' && (
              <CalendarScreen
                month={month}
                shiftMonth={shiftMonth}
                transactions={monthTransactions}
                opening={opening}
                closing={closing}
                onSelectDate={setSelectedDate}
                rail={isMobile ? null : entryPanel}
              />
            )}
            {view === 'entry' && <div className="content fade-in">{entryPanel}</div>}
            {view === 'insights' && (
              <InsightsView income={income} spent={spent} transactions={monthTransactions} month={month} />
            )}
            {view === 'settings' && (
              <SettingsView
                opening={opening}
                monthLabel={titleMonth(month)}
                onOpeningChange={setOpening}
                onImport={() => setImportOpen(true)}
                onReset={() => { setTransactions([]); setOpenings({}); showToast('All local data cleared'); }}
                showToast={showToast}
              />
            )}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        <NavItem active={view === 'calendar'} icon={CalendarDays} label="Calendar" onClick={() => setView('calendar')} />
        <NavItem active={view === 'entry'} icon={PencilLine} label="Entry" onClick={() => setView('entry')} />
        <button className="add-main" aria-label="Add transaction" onClick={() => setAddOpen(true)}><Plus size={27} /></button>
        <NavItem active={view === 'insights'} icon={BarChart3} label="Insights" onClick={() => setView('insights')} />
        <NavItem active={view === 'settings'} icon={Settings} label="Settings" onClick={() => setView('settings')} />
      </nav>

      {addOpen && (
        <AddTransaction
          defaultDate={selectedDate || (mk === monthKey(new Date()) ? today : `${mk}-01`)}
          onClose={() => setAddOpen(false)}
          onAdd={addTransaction}
        />
      )}
      {selectedDate && (
        <DayDrawer
          date={selectedDate}
          transactions={transactions.filter((t) => t.date === selectedDate)}
          onClose={() => setSelectedDate(null)}
          onAdd={() => setAddOpen(true)}
          onDelete={(id) => setTransactions((v) => v.filter((t) => t.id !== id))}
        />
      )}
      {importOpen && <ImportSheet onClose={() => setImportOpen(false)} onImported={applyImport} />}
      {toast && <div className="toast"><Check size={17} />{toast}</div>}
    </div>
  );
}

function NavItem({ active, icon: Icon, label, onClick }: { active: boolean; icon: typeof Home; label: string; onClick: () => void }) {
  return (
    <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}>
      <Icon size={21} strokeWidth={active ? 2.5 : 2} /><span>{label}</span>
    </button>
  );
}

function EmptyState({ onImport }: { onImport: () => void }) {
  return (
    <div className="content fade-in">
      <div className="panel empty-hero">
        <span><FileSpreadsheet size={26} /></span>
        <h2>Bring your spreadsheet across</h2>
        <p>Import a month straight from your Google Sheet — opening balance, every item, and the day-by-day running balance.</p>
        <button className="submit" onClick={onImport}><Download size={17} /> Import from Google Sheets</button>
      </div>
    </div>
  );
}

/** The "left column" of the spreadsheet: balances plus entry. Its own screen on mobile. */
function EntryPanel({
  month, opening, closing, income, spent, transactions, onOpeningChange, onAdd, onSelect, onImport,
}: {
  month: Date; opening: number; closing: number; income: number; spent: number;
  transactions: Transaction[]; onOpeningChange: (n: number) => void;
  onAdd: () => void; onSelect: (d: string) => void; onImport: () => void;
}) {
  return (
    <aside className="entry-rail">
      <div className="panel balance-mini">
        <p>{titleMonth(month)}</p>
        <label className="opening-field">
          <span>Opening balance</span>
          <div><b>$</b><input type="number" step="0.01" value={opening} onChange={(e) => onOpeningChange(Number(e.target.value))} /></div>
        </label>
        <div className="mini-rows">
          <div><span className="stat-icon income"><ArrowDownLeft size={15} /></span><p>Income<strong>{money.format(income)}</strong></p></div>
          <div><span className="stat-icon expense"><ArrowUpRight size={15} /></span><p>Spent<strong>{money.format(spent)}</strong></p></div>
        </div>
        <div className="closing-row"><span>Closing balance</span><strong>{money.format(closing)}</strong></div>
        <button className="submit" onClick={onAdd}><Plus size={17} /> Add transaction</button>
        <button className="ghost-button" onClick={onImport}><FileSpreadsheet size={15} /> Import a month</button>
      </div>

      <div className="panel">
        <div className="section-head"><div><h3>This month</h3><p>{transactions.length} entries</p></div></div>
        <TransactionList transactions={[...transactions].reverse()} onSelect={onSelect} />
      </div>
    </aside>
  );
}

function CalendarScreen({
  month, shiftMonth, transactions, opening, closing, onSelectDate, rail,
}: {
  month: Date; shiftMonth: (n: number) => void; transactions: Transaction[];
  opening: number; closing: number; onSelectDate: (d: string) => void; rail: React.ReactNode;
}) {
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
  const lowest = Math.min(...Object.values(balances));

  return (
    <div className="content fade-in calendar-screen">
      <section className="calendar-title">
        <div><p>Budget calendar</p><h1>Plan every day.</h1></div>
        <MonthControl month={month} shiftMonth={shiftMonth} />
      </section>

      <div className="calendar-layout">
        <div className="calendar-main">
          <div className="calendar-summary">
            <div><small>OPENING</small><strong>{money.format(opening)}</strong></div>
            <div><small>MONTH END</small><strong>{money.format(closing)}</strong></div>
            <div><small>LOWEST</small><strong>{money.format(lowest)}</strong></div>
            <div><small>ENTRIES</small><strong>{transactions.length}</strong></div>
          </div>

          <section className="calendar-card">
            <div className="weekdays">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="calendar-grid">
              {Array.from({ length: offset }).map((_, i) => <span className="day blank" key={`b${i}`} />)}
              {Array.from({ length: days }, (_, i) => i + 1).map((day) => {
                const dk = `${monthKey(month)}-${String(day).padStart(2, '0')}`;
                const tx = transactions.filter((t) => t.date === dk);
                const net = round2(tx.reduce((s, t) => s + t.amount, 0));
                const isToday = dk === dateKey(new Date());
                return (
                  <button
                    className={`day ${isToday ? 'today' : ''} ${tx.length ? 'has-tx' : ''}`}
                    key={day}
                    onClick={() => onSelectDate(dk)}
                    aria-label={`${shortDate(dk)}, balance ${money.format(balances[day])}`}
                  >
                    <span className="day-number">{day}</span>
                    {tx.slice(0, 2).map((t) => (
                      <i key={t.id} className={t.amount > 0 ? 'in' : 'out'}>{t.title}</i>
                    ))}
                    {net !== 0 && <em className={net > 0 ? 'positive' : ''}>{net > 0 ? '+' : ''}{money.format(net)}</em>}
                    <b>{money.format(balances[day])}</b>
                  </button>
                );
              })}
            </div>
          </section>
          <p className="swipe-hint"><ChevronLeft size={14} /> Swipe to change month <ChevronRight size={14} /></p>
        </div>
        {rail}
      </div>
    </div>
  );
}

function TransactionList({ transactions, onSelect }: { transactions: Transaction[]; onSelect?: (d: string) => void }) {
  if (!transactions.length) return <div className="empty"><Wallet size={28} /><p>No transactions this month.</p></div>;
  return (
    <div className="transaction-list">
      {transactions.map((t) => (
        <button className="transaction" key={t.id} onClick={() => onSelect?.(t.date)}>
          <CategoryIcon category={t.category} />
          <span className="transaction-copy">
            <strong>{t.title}{t.inferred && <em className="inferred-tag">unlabelled</em>}</strong>
            <small>{t.category} · {shortDate(t.date)}{t.recurring ? ' · Recurring' : ''}</small>
          </span>
          <b className={t.amount > 0 ? 'positive' : ''}>{t.amount > 0 ? '+' : ''}{money.format(t.amount)}</b>
        </button>
      ))}
    </div>
  );
}

function InsightsView({ income, spent, transactions, month }: { income: number; spent: number; transactions: Transaction[]; month: Date }) {
  const totals = transactions
    .filter((t) => t.amount < 0)
    .reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = round2((acc[t.category] || 0) + Math.abs(t.amount));
      return acc;
    }, {});
  const spending = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...spending.map(([, v]) => v), 1);
  const kept = income ? Math.max(0, Math.round(((income - spent) / income) * 100)) : 0;

  return (
    <div className="content fade-in">
      <section className="calendar-title"><div><p>{titleMonth(month)}</p><h1>Spending insights.</h1></div></section>
      <div className="insight-grid">
        <section className="panel insight-hero">
          <span><Sparkles size={20} /></span>
          <div>
            <small>MONTHLY SNAPSHOT</small>
            <h2>You kept {kept}% of your income</h2>
            <p>{spent < income ? `That’s ${money.format(income - spent)} left after spending.` : 'Spending is above income this month.'}</p>
          </div>
        </section>
        <section className="panel">
          <div className="section-head"><div><h3>Spending by category</h3><p>Where your money went</p></div></div>
          <div className="bars">
            {spending.map(([cat, val]) => (
              <div className="bar-row" key={cat}>
                <CategoryIcon category={cat} /><span>{cat}</span>
                <div><i style={{ width: `${(val / max) * 100}%` }} /></div>
                <b>{money.format(val)}</b>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="section-head"><div><h3>Cash flow</h3><p>Income versus spending</p></div></div>
          <div className="donut-row">
            <div className="donut" style={{ '--percent': `${income ? Math.min(100, (spent / income) * 100) : 0}%` } as React.CSSProperties}>
              <span>{income ? Math.round((spent / income) * 100) : 0}%<small>used</small></span>
            </div>
            <div className="legend">
              <p><i className="green" />Income <b>{money.format(income)}</b></p>
              <p><i className="coral" />Spending <b>{money.format(spent)}</b></p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function SettingsView({
  opening, monthLabel, onOpeningChange, onImport, onReset, showToast,
}: {
  opening: number; monthLabel: string; onOpeningChange: (n: number) => void;
  onImport: () => void; onReset: () => void; showToast: (m: string) => void;
}) {
  return (
    <div className="content fade-in">
      <section className="calendar-title"><div><p>Preferences</p><h1>Make it yours.</h1></div></section>
      <div className="settings-stack">
        <section className="panel settings-panel">
          <div className="settings-icon sheet"><FileSpreadsheet /></div>
          <div><h3>Google Sheets import</h3><p>Pull a month from your sheet. Re-importing replaces that month only.</p></div>
          <button className="connected" onClick={onImport}><Download size={15} /> Import</button>
        </section>
        <section className="panel settings-panel">
          <div className="settings-icon"><Wallet /></div>
          <div><h3>Opening balance</h3><p>What {monthLabel} starts with.</p></div>
          <label>$<input type="number" step="0.01" value={opening} onChange={(e) => onOpeningChange(Number(e.target.value))} /></label>
        </section>
        <section className="panel settings-panel">
          <div className="settings-icon"><Download /></div>
          <div><h3>Install on Android</h3><p>Add Dayfund to your home screen for an app-like experience.</p></div>
          <button onClick={() => showToast('Open the browser menu, then choose “Install app”')}>How to install</button>
        </section>
        <section className="panel settings-panel">
          <div className="settings-icon danger"><X /></div>
          <div><h3>Clear local data</h3><p>Removes every imported and manual entry from this device.</p></div>
          <button className="danger-button" onClick={onReset}>Clear</button>
        </section>
      </div>
    </div>
  );
}

function ImportSheet({
  onClose, onImported,
}: {
  onClose: () => void;
  onImported: (month: ImportedMonth, source: string) => void;
}) {
  const [url, setUrl] = useState(() => localStorage.getItem(STORE.sheet) || '');
  const [tab, setTab] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pasteMode, setPasteMode] = useState(false);
  const [pasted, setPasted] = useState('');

  const run = async (fn: () => Promise<ImportedMonth>, source: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await fn();
      if (source === 'your sheet') localStorage.setItem(STORE.sheet, url);
      onImported(result, source);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal import-modal">
        <div className="modal-head">
          <div><p>IMPORT</p><h2>Load a month from your sheet</h2></div>
          <button type="button" onClick={onClose} aria-label="Close"><X /></button>
        </div>

        {!pasteMode ? (
          <>
            <label>
              <span>Google Sheets link</span>
              <input
                placeholder="https://docs.google.com/spreadsheets/d/…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <label>
              <span>Tab name (optional — defaults to the first tab)</span>
              <input placeholder="Month1" value={tab} onChange={(e) => setTab(e.target.value)} />
            </label>
            <p className="hint">The sheet must be shared as “Anyone with the link can view”.</p>
            <button
              className="submit"
              disabled={busy || !url.trim()}
              onClick={() => run(() => importFromSheet(url, { sheet: tab.trim() || null }), 'your sheet')}
            >
              {busy ? <Loader2 size={17} className="spin" /> : <Download size={17} />} Import month
            </button>
          </>
        ) : (
          <>
            <label>
              <span>Paste CSV or TSV exported from the sheet</span>
              <textarea rows={7} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste here…" />
            </label>
            <button
              className="submit"
              disabled={busy || !pasted.trim()}
              onClick={() => run(async () => parseBudgetSheet(pasted), 'pasted data')}
            >
              <Download size={17} /> Parse and import
            </button>
          </>
        )}

        {error && <p className="error-note">{error}</p>}

        <div className="import-alt">
          <button className="ghost-button" onClick={() => { setPasteMode((v) => !v); setError(''); }}>
            {pasteMode ? 'Use a link instead' : 'Paste data instead'}
          </button>
          <button
            className="ghost-button"
            onClick={() => run(async () => parseBudgetSheet(JANUARY_2024_CSV), 'the sample')}
          >
            Load January 2024 sample
          </button>
        </div>
      </div>
    </div>
  );
}

function AddTransaction({
  defaultDate, onClose, onAdd,
}: { defaultDate: string; onClose: () => void; onAdd: (t: Transaction) => void }) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState('Groceries');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Math.abs(Number(amount));
    if (!title || !value) return;
    onAdd({
      id: crypto.randomUUID(),
      title,
      amount: kind === 'income' ? value : -value,
      date,
      category: kind === 'income' ? 'Income' : category,
    });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div><p>NEW TRANSACTION</p><h2>Add to your calendar</h2></div>
          <button type="button" onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="type-toggle">
          <button type="button" className={kind === 'expense' ? 'active' : ''} onClick={() => setKind('expense')}>Expense</button>
          <button type="button" className={kind === 'income' ? 'active income' : ''} onClick={() => setKind('income')}>Income</button>
        </div>
        <label className="amount-input">
          <span>Amount</span>
          <div><b>$</b><input autoFocus inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        </label>
        <label><span>Description</span><input placeholder="What was it for?" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="form-row">
          <label><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          {kind === 'expense' && (
            <label>
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {Object.keys(categories).filter((x) => x !== 'Income').map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          )}
        </div>
        <button className="submit" type="submit">Add transaction</button>
      </form>
    </div>
  );
}

function DayDrawer({
  date, transactions, onClose, onAdd, onDelete,
}: {
  date: string; transactions: Transaction[]; onClose: () => void; onAdd: () => void; onDelete: (id: string) => void;
}) {
  const net = round2(transactions.reduce((s, t) => s + t.amount, 0));
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer">
        <div className="drawer-handle" />
        <div className="modal-head">
          <div>
            <p>{new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase()}</p>
            <h2>{new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</h2>
          </div>
          <button onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="day-total"><span>Daily change</span><strong className={net > 0 ? 'positive' : ''}>{net > 0 ? '+' : ''}{money.format(net)}</strong></div>
        <TransactionList transactions={transactions} />
        {transactions.map((t) => (
          <button className="delete-transaction" key={t.id} onClick={() => onDelete(t.id)}>Remove {t.title}</button>
        ))}
        <button className="submit" onClick={onAdd}><Plus size={18} /> Add on this day</button>
      </aside>
    </div>
  );
}

export default App;
