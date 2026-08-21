import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, BarChart3, Bell, CalendarDays, Check,
  ChevronLeft, ChevronRight, CircleDollarSign, Cloud, Coffee, CreditCard,
  Download, Home, MoreHorizontal, Plus, Search, Settings, ShoppingBasket,
  Sparkles, TrainFront, Utensils, Wallet, X,
} from 'lucide-react';

type Transaction = {
  id: string;
  title: string;
  amount: number;
  date: string;
  category: string;
  recurring?: boolean;
};

type View = 'home' | 'calendar' | 'insights' | 'settings';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const dateKey = (date: Date) => `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
const titleMonth = (date: Date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const shortDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const categories: Record<string, { icon: typeof Wallet; color: string }> = {
  Income: { icon: ArrowDownLeft, color: 'mint' },
  Housing: { icon: Home, color: 'purple' },
  Transport: { icon: TrainFront, color: 'blue' },
  Groceries: { icon: ShoppingBasket, color: 'orange' },
  Food: { icon: Utensils, color: 'pink' },
  Coffee: { icon: Coffee, color: 'amber' },
  Other: { icon: CreditCard, color: 'gray' },
};

function seedTransactions(): Transaction[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = (day: number) => `${y}-${m}-${String(day).padStart(2, '0')}`;
  return [
    { id: '1', title: 'Paycheck', amount: 1100, date: d(1), category: 'Income', recurring: true },
    { id: '2', title: 'Rent insurance', amount: -21.12, date: d(2), category: 'Housing', recurring: true },
    { id: '3', title: 'Car insurance', amount: -134.37, date: d(3), category: 'Transport', recurring: true },
    { id: '4', title: 'Groceries', amount: -105, date: d(5), category: 'Groceries' },
    { id: '5', title: 'Train', amount: -5.5, date: d(7), category: 'Transport' },
    { id: '6', title: 'Corner café', amount: -8.75, date: d(9), category: 'Coffee' },
    { id: '7', title: 'Paycheck', amount: 1100, date: d(15), category: 'Income', recurring: true },
    { id: '8', title: 'Bus', amount: -56, date: d(17), category: 'Transport' },
    { id: '9', title: 'Whole Foods', amount: -86.42, date: d(19), category: 'Groceries' },
    { id: '10', title: 'Dinner out', amount: -48.2, date: d(20), category: 'Food' },
    { id: '11', title: 'Train', amount: -5.5, date: d(23), category: 'Transport' },
  ];
}

function CategoryIcon({ category }: { category: string }) {
  const meta = categories[category] || categories.Other;
  const Icon = meta.icon;
  return <span className={`category-icon ${meta.color}`}><Icon size={18} strokeWidth={2.2} /></span>;
}

function Logo() {
  return <div className="brand"><span className="brand-mark"><Wallet size={19} /></span><span>Dayfund</span></div>;
}

function App() {
  const [view, setView] = useState<View>('home');
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    try { return JSON.parse(localStorage.getItem('dayfund-transactions') || 'null') || seedTransactions(); }
    catch { return seedTransactions(); }
  });
  const [openingBalance, setOpeningBalance] = useState(() => Number(localStorage.getItem('dayfund-opening') || 1200));
  const [addOpen, setAddOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const touchStart = useRef<number | null>(null);

  useEffect(() => { localStorage.setItem('dayfund-transactions', JSON.stringify(transactions)); }, [transactions]);
  useEffect(() => { localStorage.setItem('dayfund-opening', String(openingBalance)); }, [openingBalance]);

  const monthTransactions = useMemo(() => transactions
    .filter(t => t.date.startsWith(monthKey(month)))
    .sort((a, b) => a.date.localeCompare(b.date)), [transactions, month]);
  const income = monthTransactions.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const spent = Math.abs(monthTransactions.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0));
  const balance = openingBalance + income - spent;
  const today = dateKey(new Date());

  const shiftMonth = (delta: number) => setMonth(m => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600); };
  const swipeEnd = (x: number) => {
    if (touchStart.current !== null && Math.abs(x - touchStart.current) > 55) shiftMonth(x < touchStart.current ? 1 : -1);
    touchStart.current = null;
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <Logo />
        <div className="top-actions">
          <button className="sync-pill" onClick={() => showToast('Your budget is up to date')}><Cloud size={15} /><span>Saved</span><span className="status-dot" /></button>
          <button className="icon-button" aria-label="Notifications"><Bell size={19} /><i /></button>
          <button className="avatar">K</button>
        </div>
      </header>

      <main className="page">
        {view === 'home' && <HomeView month={month} shiftMonth={shiftMonth} income={income} spent={spent} balance={balance} opening={openingBalance} transactions={monthTransactions} setView={setView} onSelect={setSelectedDate} touchStart={touchStart} swipeEnd={swipeEnd} />}
        {view === 'calendar' && <CalendarView month={month} shiftMonth={shiftMonth} transactions={monthTransactions} opening={openingBalance} selectedDate={selectedDate} setSelectedDate={setSelectedDate} touchStart={touchStart} swipeEnd={swipeEnd} />}
        {view === 'insights' && <InsightsView income={income} spent={spent} transactions={monthTransactions} month={month} />}
        {view === 'settings' && <SettingsView opening={openingBalance} setOpening={setOpeningBalance} showToast={showToast} />}
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        <NavItem active={view === 'home'} icon={Home} label="Home" onClick={() => setView('home')} />
        <NavItem active={view === 'calendar'} icon={CalendarDays} label="Calendar" onClick={() => setView('calendar')} />
        <button className="add-main" aria-label="Add transaction" onClick={() => setAddOpen(true)}><Plus size={27} /></button>
        <NavItem active={view === 'insights'} icon={BarChart3} label="Insights" onClick={() => setView('insights')} />
        <NavItem active={view === 'settings'} icon={Settings} label="Settings" onClick={() => setView('settings')} />
      </nav>

      {addOpen && <AddTransaction defaultDate={selectedDate || today} onClose={() => setAddOpen(false)} onAdd={(t) => { setTransactions(v => [...v, t]); setAddOpen(false); showToast('Transaction added'); }} />}
      {selectedDate && <DayDrawer date={selectedDate} transactions={transactions.filter(t => t.date === selectedDate)} onClose={() => setSelectedDate(null)} onAdd={() => setAddOpen(true)} onDelete={(id) => setTransactions(v => v.filter(t => t.id !== id))} />}
      {toast && <div className="toast"><Check size={17} />{toast}</div>}
    </div>
  );
}

function NavItem({ active, icon: Icon, label, onClick }: { active: boolean; icon: typeof Home; label: string; onClick: () => void }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}><Icon size={21} strokeWidth={active ? 2.5 : 2} /><span>{label}</span></button>;
}

function MonthControl({ month, shiftMonth }: { month: Date; shiftMonth: (n: number) => void }) {
  return <div className="month-control"><button onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft size={19} /></button><strong>{titleMonth(month)}</strong><button onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight size={19} /></button></div>;
}

function HomeView({ month, shiftMonth, income, spent, balance, opening, transactions, setView, onSelect, touchStart, swipeEnd }: any) {
  const points = [42, 39, 56, 52, 69, 61, 76, 73, 87];
  return <div className="content fade-in" onTouchStart={e => touchStart.current = e.touches[0].clientX} onTouchEnd={e => swipeEnd(e.changedTouches[0].clientX)}>
    <section className="greeting"><div><p>Good morning</p><h1>Here’s your money at a glance.</h1></div><MonthControl month={month} shiftMonth={shiftMonth} /></section>
    <section className="balance-card">
      <div className="balance-head"><div><p>Available balance</p><h2>{money.format(balance)}</h2><span><Sparkles size={13} /> {balance >= opening ? `${money.format(balance - opening)} ahead this month` : `${money.format(opening - balance)} used this month`}</span></div><button><MoreHorizontal /></button></div>
      <div className="mini-chart" aria-hidden="true"><svg viewBox="0 0 700 100" preserveAspectRatio="none"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".26"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient></defs><path d={`M0,${100-points[0]} ${points.map((p: number,i: number) => `L${i*87.5},${100-p}`).join(' ')} L700,100 L0,100Z`} fill="url(#area)"/><path d={`M0,${100-points[0]} ${points.map((p: number,i: number) => `L${i*87.5},${100-p}`).join(' ')}`} fill="none" stroke="white" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/></svg></div>
      <div className="balance-stats"><div><span className="stat-icon income"><ArrowDownLeft size={16}/></span><p>Income<strong>{money.format(income)}</strong></p></div><div><span className="stat-icon expense"><ArrowUpRight size={16}/></span><p>Spent<strong>{money.format(spent)}</strong></p></div><div className="balance-divider"/><div className="savings"><p>Savings rate</p><strong>{income ? Math.max(0, Math.round((income-spent)/income*100)) : 0}%</strong></div></div>
    </section>
    <section className="desktop-grid">
      <div className="panel"><div className="section-head"><div><h3>Recent activity</h3><p>Your latest transactions</p></div><button onClick={() => setView('calendar')}>View calendar <ChevronRight size={15}/></button></div><TransactionList transactions={transactions.slice(-5).reverse()} onSelect={onSelect} /></div>
      <div className="panel upcoming"><div className="section-head"><div><h3>Coming up</h3><p>Planned and recurring</p></div></div><div className="upcoming-highlight"><span><CalendarDays size={20}/></span><div><small>NEXT PAYMENT</small><strong>Paycheck</strong><p>Recurring income</p></div><b>+{money.format(1100)}</b></div><div className="tip"><Sparkles size={18}/><p><strong>Looking good.</strong> Your balance stays above $1,700 after upcoming bills.</p></div></div>
    </section>
  </div>;
}

function TransactionList({ transactions, onSelect }: { transactions: Transaction[]; onSelect?: (d: string) => void }) {
  if (!transactions.length) return <div className="empty"><Wallet size={28}/><p>No transactions this month.</p></div>;
  return <div className="transaction-list">{transactions.map(t => <button className="transaction" key={t.id} onClick={() => onSelect?.(t.date)}><CategoryIcon category={t.category}/><span className="transaction-copy"><strong>{t.title}</strong><small>{t.category} · {shortDate(t.date)}{t.recurring ? ' · Recurring' : ''}</small></span><b className={t.amount > 0 ? 'positive' : ''}>{t.amount > 0 ? '+' : ''}{money.format(t.amount)}</b></button>)}</div>;
}

function CalendarView({ month, shiftMonth, transactions, opening, setSelectedDate, touchStart, swipeEnd }: any) {
  const year = month.getFullYear(), mi = month.getMonth();
  const days = new Date(year, mi + 1, 0).getDate();
  const offset = new Date(year, mi, 1).getDay();
  let running = opening;
  const balances: Record<number, number> = {};
  for (let day=1; day<=days; day++) { running += transactions.filter((t: Transaction) => Number(t.date.slice(-2)) === day).reduce((s: number,t: Transaction)=>s+t.amount,0); balances[day]=running; }
  return <div className="content fade-in" onTouchStart={e => touchStart.current=e.touches[0].clientX} onTouchEnd={e=>swipeEnd(e.changedTouches[0].clientX)}>
    <section className="calendar-title"><div><p>Budget calendar</p><h1>Plan every day.</h1></div><MonthControl month={month} shiftMonth={shiftMonth}/></section>
    <div className="calendar-summary"><div><small>MONTH END</small><strong>{money.format(running)}</strong></div><div><small>TRANSACTIONS</small><strong>{transactions.length}</strong></div><div><small>LOWEST BALANCE</small><strong>{money.format(Math.min(...Object.values(balances)))}</strong></div></div>
    <section className="calendar-card"><div className="weekdays">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><span key={d}>{d}</span>)}</div><div className="calendar-grid">{Array.from({length:offset}).map((_,i)=><span className="day blank" key={`b${i}`}/>)}{Array.from({length:days},(_,i)=>i+1).map(day=>{
      const dk=`${monthKey(month)}-${String(day).padStart(2,'0')}`; const tx=transactions.filter((t:Transaction)=>t.date===dk); const net=tx.reduce((s:number,t:Transaction)=>s+t.amount,0); const isToday=dk===dateKey(new Date());
      return <button className={`day ${isToday?'today':''} ${tx.length?'has-tx':''}`} key={day} onClick={()=>setSelectedDate(dk)}><span className="day-number">{day}</span>{tx.slice(0,2).map((t:Transaction)=><i key={t.id} className={t.amount>0?'in':'out'}>{t.title}</i>)}<b className={net>0?'positive':''}>{tx.length ? `${net>0?'+':''}${money.format(net)}` : money.format(balances[day])}</b></button>})}</div></section>
    <p className="swipe-hint"><ChevronLeft size={14}/> Swipe to move between months <ChevronRight size={14}/></p>
  </div>;
}

function InsightsView({ income, spent, transactions, month }: any) {
  const spending = Object.entries(transactions.filter((t:Transaction)=>t.amount<0).reduce((a:Record<string,number>,t:Transaction)=>{a[t.category]=(a[t.category]||0)+Math.abs(t.amount);return a;},{})).sort((a:any,b:any)=>b[1]-a[1]);
  const max = Math.max(...spending.map((x:any)=>x[1]),1);
  return <div className="content fade-in"><section className="calendar-title"><div><p>{titleMonth(month)}</p><h1>Spending insights.</h1></div></section><div className="insight-grid"><section className="panel insight-hero"><span><Sparkles size={20}/></span><div><small>MONTHLY SNAPSHOT</small><h2>You kept {income ? Math.max(0,Math.round((income-spent)/income*100)) : 0}% of your income</h2><p>{spent < income ? `That’s ${money.format(income-spent)} left after spending.` : 'Spending is above income this month.'}</p></div></section><section className="panel"><div className="section-head"><div><h3>Spending by category</h3><p>Where your money went</p></div></div><div className="bars">{spending.map(([cat,val]:any)=><div className="bar-row" key={cat}><CategoryIcon category={cat}/><span>{cat}</span><div><i style={{width:`${val/max*100}%`}}/></div><b>{money.format(val)}</b></div>)}</div></section><section className="panel"><div className="section-head"><div><h3>Cash flow</h3><p>Income versus spending</p></div></div><div className="donut-row"><div className="donut" style={{'--percent':`${income ? Math.min(100,spent/income*100) : 0}%`} as any}><span>{income ? Math.round(spent/income*100) : 0}%<small>used</small></span></div><div className="legend"><p><i className="green"/>Income <b>{money.format(income)}</b></p><p><i className="coral"/>Spending <b>{money.format(spent)}</b></p></div></div></section></div></div>;
}

function SettingsView({ opening, setOpening, showToast }: any) {
  return <div className="content fade-in"><section className="calendar-title"><div><p>Preferences</p><h1>Make it yours.</h1></div></section><div className="settings-stack"><section className="panel settings-panel"><div className="settings-icon"><Wallet/></div><div><h3>Opening balance</h3><p>The amount you start each month with.</p></div><label>$<input type="number" value={opening} onChange={e=>setOpening(Number(e.target.value))}/></label></section><section className="panel settings-panel"><div className="settings-icon sheet"><Cloud/></div><div><h3>Google Sheets source</h3><p>Your calendar structure is imported. Live sync can be connected next.</p></div><button className="connected" onClick={()=>showToast('Live Sheets sync needs Google authorization')}><Cloud size={15}/> Sync ready</button></section><section className="panel settings-panel"><div className="settings-icon"><Download/></div><div><h3>Install on Android</h3><p>Add Dayfund to your home screen for an app-like experience.</p></div><button onClick={()=>showToast('Open browser menu, then choose “Install app”')}>How to install</button></section></div></div>;
}

function AddTransaction({ defaultDate, onClose, onAdd }: { defaultDate: string; onClose:()=>void; onAdd:(t:Transaction)=>void }) {
  const [kind,setKind]=useState<'expense'|'income'>('expense'); const [title,setTitle]=useState(''); const [amount,setAmount]=useState(''); const [date,setDate]=useState(defaultDate); const [category,setCategory]=useState('Groceries');
  const submit=(e:React.FormEvent)=>{e.preventDefault(); const value=Math.abs(Number(amount)); if(!title||!value)return; onAdd({id:crypto.randomUUID(),title,amount:kind==='income'?value:-value,date,category:kind==='income'?'Income':category});};
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><form className="modal" onSubmit={submit}><div className="modal-head"><div><p>NEW TRANSACTION</p><h2>Add to your calendar</h2></div><button type="button" onClick={onClose}><X/></button></div><div className="type-toggle"><button type="button" className={kind==='expense'?'active':''} onClick={()=>setKind('expense')}>Expense</button><button type="button" className={kind==='income'?'active income':''} onClick={()=>setKind('income')}>Income</button></div><label className="amount-input"><span>Amount</span><div><b>$</b><input autoFocus inputMode="decimal" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></div></label><label><span>Description</span><input placeholder="What was it for?" value={title} onChange={e=>setTitle(e.target.value)}/></label><div className="form-row"><label><span>Date</span><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>{kind==='expense'&&<label><span>Category</span><select value={category} onChange={e=>setCategory(e.target.value)}>{Object.keys(categories).filter(x=>x!=='Income').map(c=><option key={c}>{c}</option>)}</select></label>}</div><button className="submit" type="submit">Add transaction</button></form></div>;
}

function DayDrawer({ date, transactions, onClose, onAdd, onDelete }: {date:string;transactions:Transaction[];onClose:()=>void;onAdd:()=>void;onDelete:(id:string)=>void}) {
  const net=transactions.reduce((s,t)=>s+t.amount,0);
  return <div className="drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><aside className="drawer"><div className="drawer-handle"/><div className="modal-head"><div><p>{new Date(`${date}T12:00:00`).toLocaleDateString('en-US',{weekday:'long'}).toUpperCase()}</p><h2>{new Date(`${date}T12:00:00`).toLocaleDateString('en-US',{month:'long',day:'numeric'})}</h2></div><button onClick={onClose}><X/></button></div><div className="day-total"><span>Daily change</span><strong className={net>0?'positive':''}>{net>0?'+':''}{money.format(net)}</strong></div><TransactionList transactions={transactions}/>{transactions.map(t=><button className="delete-transaction" key={t.id} onClick={()=>onDelete(t.id)}>Remove {t.title}</button>)}<button className="submit" onClick={onAdd}><Plus size={18}/> Add on this day</button></aside></div>;
}

export default App;
