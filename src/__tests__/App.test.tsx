import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { JANUARY_2024_BALANCES } from '../fixtures/january2024';

const NOW = new Date(2026, 7, 21, 9, 0, 0);

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

// Wide viewport by default so the desktop entry rail renders.
function setViewport(width: number) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      const matches = max ? width <= Number(max[1]) : false;
      return {
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      };
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
  localStorage.clear();
  setViewport(1280);
});

afterEach(() => vi.useRealTimers());

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const nav = () => screen.getByRole('navigation', { name: /main navigation/i });
const shownMonth = () => document.querySelector('.month-control strong')?.textContent;

async function importSample() {
  const u = user();
  await u.click(screen.getByRole('button', { name: /import from google sheets/i }));
  await u.click(screen.getByRole('button', { name: /load january 2024 sample/i }));
  return u;
}

describe('First run', () => {
  it('starts empty and invites an import instead of showing fake data', () => {
    render(<App />);
    expect(screen.getByText(/bring your spreadsheet across/i)).toBeInTheDocument();
    expect(screen.queryByText('Whole Foods')).not.toBeInTheDocument();
    expect(localStorage.getItem('dayfund-transactions')).toBe('[]');
  });

  it('opens the calendar first, not a dashboard', () => {
    render(<App />);
    const calendarTab = within(nav()).getByRole('button', { name: 'Calendar' });
    expect(calendarTab.className).toContain('active');
  });
});

describe('Importing the sample month', () => {
  it('lands on the imported month with the sheet figures', async () => {
    render(<App />);
    await importSample();

    expect(shownMonth()).toBe('January 2024');
    const summary = document.querySelector('.calendar-summary') as HTMLElement;
    expect(within(summary).getByText(usd(1200))).toBeInTheDocument();   // opening
    expect(within(summary).getByText(usd(1779.51))).toBeInTheDocument(); // month end
  });

  it('reproduces the sheet running balance on every day cell', async () => {
    render(<App />);
    await importSample();

    const cells = Array.from(document.querySelectorAll('.calendar-grid .day:not(.blank)'));
    expect(cells).toHaveLength(31);
    cells.forEach((cell, i) => {
      const day = i + 1;
      const balance = cell.querySelector('b')?.textContent;
      expect(balance).toBe(usd(JANUARY_2024_BALANCES[day]));
    });
  });

  it('keeps the labelled items from the sheet', async () => {
    render(<App />);
    await importSample();
    const rail = document.querySelector('.entry-rail') as HTMLElement;
    expect(within(rail).getByText('Car Insurance')).toBeInTheDocument();
    expect(within(rail).getByText('Paycheck')).toBeInTheDocument();
  });

  it('flags balance movements the sheet never labelled', async () => {
    render(<App />);
    await importSample();
    expect(screen.getAllByText(/unlabelled/i).length).toBeGreaterThan(0);
  });

  it('replaces that month on re-import rather than duplicating it', async () => {
    render(<App />);
    await importSample();
    const first = JSON.parse(localStorage.getItem('dayfund-transactions') || '[]').length;

    const u = user();
    await u.click(within(nav()).getByRole('button', { name: 'Settings' }));
    await u.click(screen.getByRole('button', { name: /^import$/i }));
    await u.click(screen.getByRole('button', { name: /load january 2024 sample/i }));

    const second = JSON.parse(localStorage.getItem('dayfund-transactions') || '[]').length;
    expect(second).toBe(first);
  });
});

describe('Month navigation', () => {
  it('steps months with the arrows', async () => {
    render(<App />);
    await importSample();
    const u = user();
    await u.click(screen.getByRole('button', { name: /next month/i }));
    expect(shownMonth()).toBe('February 2024');
    await u.click(screen.getByRole('button', { name: /previous month/i }));
    expect(shownMonth()).toBe('January 2024');
  });

  it('advances a month on a left swipe', async () => {
    render(<App />);
    await importSample();
    const page = document.querySelector('.page') as HTMLElement;
    fireEvent.touchStart(page, { touches: [{ clientX: 300, clientY: 200 }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: 120, clientY: 210 }] });
    expect(shownMonth()).toBe('February 2024');
  });

  it('goes back a month on a right swipe', async () => {
    render(<App />);
    await importSample();
    const page = document.querySelector('.page') as HTMLElement;
    fireEvent.touchStart(page, { touches: [{ clientX: 120, clientY: 200 }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: 320, clientY: 205 }] });
    expect(shownMonth()).toBe('December 2023');
  });

  it('ignores a vertical drag so the page can still scroll', async () => {
    render(<App />);
    await importSample();
    const page = document.querySelector('.page') as HTMLElement;
    fireEvent.touchStart(page, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: 210, clientY: 400 }] });
    expect(shownMonth()).toBe('January 2024');
  });
});

describe('Mobile layout', () => {
  it('hides the entry rail and exposes Entry as its own screen', async () => {
    setViewport(430);
    render(<App />);
    await importSample();

    // Calendar screen has no rail on mobile.
    expect(document.querySelector('.calendar-layout .entry-rail')).toBeNull();

    const u = user();
    await u.click(within(nav()).getByRole('button', { name: 'Entry' }));
    expect(document.querySelector('.entry-rail')).not.toBeNull();
    expect(screen.getByText('Opening balance')).toBeInTheDocument();
    // The calendar is not competing for space on that screen.
    expect(document.querySelector('.calendar-grid')).toBeNull();
  });

  it('keeps the rail beside the calendar on desktop', async () => {
    setViewport(1280);
    render(<App />);
    await importSample();
    expect(document.querySelector('.calendar-layout .entry-rail')).not.toBeNull();
    expect(document.querySelector('.calendar-grid')).not.toBeNull();
  });
});

describe('Editing', () => {
  it('adds an expense and moves the closing balance', async () => {
    render(<App />);
    await importSample();
    const u = user();
    await u.click(within(nav()).getByRole('button', { name: /add transaction/i }));

    await u.type(screen.getByPlaceholderText('0.00'), '25');
    await u.type(screen.getByPlaceholderText('What was it for?'), 'Bodega run');
    const modal = document.querySelector('.modal') as HTMLElement;
    await u.click(within(modal).getByRole('button', { name: 'Add transaction' }));

    const summary = document.querySelector('.calendar-summary') as HTMLElement;
    expect(within(summary).getByText(usd(1779.51 - 25))).toBeInTheDocument();
  });

  it('edits the opening balance from the entry rail and reflows the month', async () => {
    render(<App />);
    await importSample();
    const rail = document.querySelector('.entry-rail') as HTMLElement;
    const input = within(rail).getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '1500' } });

    const summary = document.querySelector('.calendar-summary') as HTMLElement;
    expect(within(summary).getByText(usd(1500 + 579.51))).toBeInTheDocument();
  });

  it('deletes a transaction from the day drawer', async () => {
    render(<App />);
    const u = await importSample();
    const cells = Array.from(document.querySelectorAll('.calendar-grid .day:not(.blank)'));
    await u.click(cells[1] as HTMLElement); // Jan 2

    expect(screen.getByText('January 2')).toBeInTheDocument();
    const total = document.querySelector('.day-total') as HTMLElement;
    expect(within(total).getByText(usd(-155.49))).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /remove car insurance/i }));
    const stored = JSON.parse(localStorage.getItem('dayfund-transactions') || '[]');
    expect(stored.some((t: { title: string }) => t.title === 'Car Insurance')).toBe(false);
  });
});

describe('Insights', () => {
  it('ranks the imported spending by category', async () => {
    render(<App />);
    const u = await importSample();
    await u.click(within(nav()).getByRole('button', { name: 'Insights' }));

    const rows = Array.from(
      document.querySelectorAll('.bar-row > span:not(.category-icon)'),
    ).map((n) => n.textContent);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows).toContain('Transport');
  });
});

describe('Persistence', () => {
  it('keeps per-month opening balances separate', async () => {
    render(<App />);
    await importSample();
    const openings = JSON.parse(localStorage.getItem('dayfund-openings') || '{}');
    expect(openings['2024-01']).toBe(1200);
    expect(openings['2024-02']).toBeUndefined();
  });

  it('rehydrates from storage on reload', async () => {
    const { unmount } = render(<App />);
    await importSample();
    unmount();

    render(<App />);
    expect(shownMonth()).toBe('January 2024');
    const summary = document.querySelector('.calendar-summary') as HTMLElement;
    expect(within(summary).getByText(usd(1779.51))).toBeInTheDocument();
  });

  it('clears everything from settings', async () => {
    render(<App />);
    const u = await importSample();
    await u.click(within(nav()).getByRole('button', { name: 'Settings' }));
    await u.click(screen.getByRole('button', { name: 'Clear' }));
    expect(JSON.parse(localStorage.getItem('dayfund-transactions') || '[]')).toHaveLength(0);
  });
});

describe('Daily View and Mandatory Bills', () => {
  it('switches to daily view and displays day balances and transactions', async () => {
    render(<App />);
    const u = await importSample();
    await u.click(within(nav()).getByRole('button', { name: 'Daily' }));

    expect(screen.getByText('January 1, 2024')).toBeInTheDocument();
    expect(document.querySelector('.day-strip-scroll')).not.toBeNull();
    expect(document.querySelector('.daily-summary-grid')).not.toBeNull();
  });

  it('navigates to Recurring Mandatory Bills view and displays mandatory schedule', async () => {
    render(<App />);
    const u = await importSample();
    await u.click(within(nav()).getByRole('button', { name: 'Insights' }));

    expect(screen.getByText(/Mandatory Bills Schedule/i)).toBeInTheDocument();
    expect(document.querySelector('.mandatory-bills-table')).not.toBeNull();
  });
});

