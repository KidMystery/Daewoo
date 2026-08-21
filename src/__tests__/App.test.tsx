import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

// The seed data is generated relative to "now", so pin the clock to a month
// with a known shape: August 2026 starts on a Saturday and has 31 days.
const NOW = new Date(2026, 7, 21, 9, 0, 0);

const seedIncome = 1100 + 1100;
const seedSpend = 21.12 + 134.37 + 105 + 5.5 + 8.75 + 56 + 86.42 + 48.2 + 5.5;
const OPENING = 1200;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

describe('Dayfund shell', () => {
  it('renders the brand and the five nav destinations', () => {
    render(<App />);
    expect(screen.getByText('Dayfund')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    ['Home', 'Calendar', 'Insights', 'Settings'].forEach((label) => {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument();
    });
    expect(within(nav).getByRole('button', { name: /add transaction/i })).toBeInTheDocument();
  });

  it('seeds the month with the spreadsheet-derived transactions', () => {
    render(<App />);
    expect(screen.getAllByText('Paycheck').length).toBeGreaterThan(0);
    const stored = JSON.parse(localStorage.getItem('dayfund-transactions') || '[]');
    expect(stored).toHaveLength(11);
  });
});

describe('Balance maths', () => {
  it('computes available balance as opening + income - spend', () => {
    render(<App />);
    const expected = usd(OPENING + seedIncome - seedSpend);
    expect(screen.getByRole('heading', { level: 2, name: expected })).toBeInTheDocument();
  });

  it('shows income and spend totals on the balance card', () => {
    render(<App />);
    expect(screen.getByText(usd(seedIncome))).toBeInTheDocument();
    expect(screen.getByText(usd(seedSpend))).toBeInTheDocument();
  });

  it('derives a savings rate from income and spend', () => {
    render(<App />);
    const rate = Math.max(0, Math.round(((seedIncome - seedSpend) / seedIncome) * 100));
    expect(screen.getByText(`${rate}%`)).toBeInTheDocument();
  });
});

describe('Month navigation', () => {
  it('moves forward and back a month, and empties the view', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    expect(screen.getByText('August 2026')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /next month/i }));
    expect(screen.getByText('September 2026')).toBeInTheDocument();
    // No seeded transactions outside the current month.
    expect(screen.getByText(/no transactions this month/i)).toBeInTheDocument();
    // Balance falls back to the opening balance.
    expect(screen.getByRole('heading', { level: 2, name: usd(OPENING) })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /previous month/i }));
    expect(screen.getByText('August 2026')).toBeInTheDocument();
  });
});

describe('Calendar view', () => {
  it('lays out the month with a leading blank offset and a running balance', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: 'Calendar' }));

    expect(screen.getByText('Plan every day.')).toBeInTheDocument();
    // Aug 1 2026 is a Saturday -> 6 blank leading cells, 31 day cells.
    const dayCells = document.querySelectorAll('.calendar-grid .day:not(.blank)');
    expect(dayCells).toHaveLength(31);
    expect(document.querySelectorAll('.calendar-grid .day.blank')).toHaveLength(6);

    // Month-end running balance matches the home-screen balance.
    const summary = document.querySelector('.calendar-summary') as HTMLElement;
    expect(within(summary).getByText(usd(OPENING + seedIncome - seedSpend))).toBeInTheDocument();
    expect(within(summary).getByText('11')).toBeInTheDocument(); // transaction count
  });

  it('marks today', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: 'Calendar' }));
    const today = document.querySelector('.day.today .day-number');
    expect(today).toHaveTextContent('21');
  });
});

describe('Adding a transaction', () => {
  it('adds an expense and reduces the balance', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: /add transaction/i }));

    await user.type(screen.getByPlaceholderText('0.00'), '25');
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Bodega run');
    const modal = document.querySelector('.modal') as HTMLElement;
    await user.click(within(modal).getByRole('button', { name: 'Add transaction' }));

    const expected = usd(OPENING + seedIncome - seedSpend - 25);
    expect(screen.getByRole('heading', { level: 2, name: expected })).toBeInTheDocument();
    expect(screen.getByText('Bodega run')).toBeInTheDocument();
  });

  it('adds income as a positive amount', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: /add transaction/i }));

    await user.click(screen.getByRole('button', { name: 'Income' }));
    await user.type(screen.getByPlaceholderText('0.00'), '300');
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Side gig');
    const modal = document.querySelector('.modal') as HTMLElement;
    await user.click(within(modal).getByRole('button', { name: 'Add transaction' }));

    const expected = usd(OPENING + seedIncome + 300 - seedSpend);
    expect(screen.getByRole('heading', { level: 2, name: expected })).toBeInTheDocument();
  });

  it('refuses to submit without a description or amount', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: /add transaction/i }));
    const modal = document.querySelector('.modal') as HTMLElement;
    await user.click(within(modal).getByRole('button', { name: 'Add transaction' }));
    // Modal stays open because the guard rejected the empty form.
    expect(screen.getByText('Add to your calendar')).toBeInTheDocument();
  });
});

describe('Day drawer', () => {
  it('opens for a day, shows the daily change, and deletes a transaction', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: 'Calendar' }));

    // Aug 3 holds the -134.37 car insurance line.
    const cells = Array.from(document.querySelectorAll('.calendar-grid .day:not(.blank)'));
    const third = cells[2] as HTMLElement;
    await user.click(third);

    expect(screen.getByText('August 3')).toBeInTheDocument();
    const total = document.querySelector('.day-total') as HTMLElement;
    expect(within(total).getByText(usd(-134.37))).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove car insurance/i }));
    const stored = JSON.parse(localStorage.getItem('dayfund-transactions') || '[]');
    expect(stored).toHaveLength(10);
  });
});

describe('Insights', () => {
  it('ranks spending by category, largest first', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: 'Insights' }));

    const rows = Array.from(document.querySelectorAll('.bar-row > span:not(.category-icon)')).map(
      (n) => n.textContent,
    );
    // Transport = 134.37 + 5.5 + 56 + 5.5 = 201.37 -> largest.
    expect(rows[0]).toBe('Transport');
    expect(rows).toContain('Groceries');
    const bars = document.querySelector('.bars') as HTMLElement;
    expect(within(bars).getByText(usd(201.37))).toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('persists a new opening balance and reflects it in the balance card', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    await user.click(within(nav).getByRole('button', { name: 'Settings' }));

    const input = screen.getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '2000' } });
    expect(localStorage.getItem('dayfund-opening')).toBe('2000');

    await user.click(within(nav).getByRole('button', { name: 'Home' }));
    expect(
      screen.getByRole('heading', { level: 2, name: usd(2000 + seedIncome - seedSpend) }),
    ).toBeInTheDocument();
  });
});

describe('Persistence', () => {
  it('rehydrates transactions from localStorage instead of reseeding', () => {
    localStorage.setItem(
      'dayfund-transactions',
      JSON.stringify([
        { id: 'x', title: 'Rent', amount: -900, date: '2026-08-04', category: 'Housing' },
      ]),
    );
    render(<App />);
    expect(screen.getByText('Rent')).toBeInTheDocument();
    expect(screen.queryByText('Whole Foods')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: usd(OPENING - 900) })).toBeInTheDocument();
  });

  it('falls back to seed data when storage holds junk', () => {
    localStorage.setItem('dayfund-transactions', '{not json');
    render(<App />);
    expect(screen.getAllByText('Paycheck').length).toBeGreaterThan(0);
  });
});
