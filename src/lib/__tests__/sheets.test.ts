import { describe, it, expect } from 'vitest';
import {
  parseBudgetSheet, parseDelimited, toNumber, extractSheetId, extractGid,
  buildProxyUrl, categorise, importFromSheet,
} from '../sheets';
import { JANUARY_2024_CSV, JANUARY_2024_BALANCES } from '../../fixtures/january2024';

const SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1Qb8pRzww57T93GXgdbhxA-btfdUQDo31QQ0qVQgs4fY/edit?usp=sharing';

describe('URL handling', () => {
  it('pulls the id out of a share link', () => {
    expect(extractSheetId(SHEET_URL)).toBe('1Qb8pRzww57T93GXgdbhxA-btfdUQDo31QQ0qVQgs4fY');
  });
  it('accepts a bare id', () => {
    expect(extractSheetId('1Qb8pRzww57T93GXgdbhxA-btfdUQDo31QQ0qVQgs4fY')).toBe(
      '1Qb8pRzww57T93GXgdbhxA-btfdUQDo31QQ0qVQgs4fY',
    );
  });
  it('rejects nonsense', () => {
    expect(extractSheetId('not a link')).toBeNull();
    expect(extractSheetId('')).toBeNull();
  });
  it('reads a gid when present', () => {
    expect(extractGid('https://docs.google.com/spreadsheets/d/abc/edit#gid=12345')).toBe('12345');
    expect(extractGid(SHEET_URL)).toBeNull();
  });
  it('routes through the same-origin proxy', () => {
    expect(buildProxyUrl('abc', { gid: '7' })).toBe('/api/sheet?id=abc&gid=7');
    expect(buildProxyUrl('abc', { sheet: 'Month1' })).toBe('/api/sheet?id=abc&sheet=Month1');
  });
});

describe('Number parsing', () => {
  it('handles the shapes a sheet emits', () => {
    expect(toNumber('1200')).toBe(1200);
    expect(toNumber('1,779.51')).toBe(1779.51);
    expect(toNumber('-134.37')).toBe(-134.37);
    expect(toNumber('$1,100')).toBe(1100);
    expect(toNumber('(45)')).toBe(-45);
    expect(toNumber('')).toBeNull();
    expect(toNumber('item')).toBeNull();
    expect(toNumber('45,292')).toBe(45292);
  });
});

describe('Delimited parsing', () => {
  it('handles quoted fields containing commas', () => {
    const grid = parseDelimited('a,"b,c",d\n1,2,3');
    expect(grid[0]).toEqual(['a', 'b,c', 'd']);
    expect(grid[1]).toEqual(['1', '2', '3']);
  });
  it('handles escaped quotes', () => {
    expect(parseDelimited('"say ""hi""",x')[0]).toEqual(['say "hi"', 'x']);
  });
  it('auto-detects tabs', () => {
    expect(parseDelimited('a\tb\tc\n1\t2\t3')[0]).toEqual(['a', 'b', 'c']);
  });
});

describe('Categorisation', () => {
  it('maps sheet labels onto app categories', () => {
    expect(categorise('Paycheck', 1100)).toBe('Income');
    expect(categorise('Car Insurance', -134.37)).toBe('Housing');
    expect(categorise('Train', -5.5)).toBe('Transport');
    expect(categorise('Bus', -56)).toBe('Transport');
    expect(categorise('Groceries', -105)).toBe('Groceries');
    expect(categorise('Mystery thing', -10)).toBe('Other');
  });
});

describe('Importing the January 2024 sheet', () => {
  const month = parseBudgetSheet(JANUARY_2024_CSV);

  it('identifies the month', () => {
    expect(month.monthKey).toBe('2024-01');
    expect(month.label).toBe('January 2024');
    expect(month.year).toBe(2024);
    expect(month.month).toBe(1);
  });

  it('reads the opening and closing balances', () => {
    expect(month.opening).toBe(1200);
    expect(month.closing).toBe(1779.51);
  });

  it('reconciles exactly to the sheet closing balance', () => {
    expect(month.computedClosing).toBe(1779.51);
    expect(month.drift).toBe(0);
  });

  it('reproduces every end-of-day balance', () => {
    for (let day = 1; day <= 31; day++) {
      expect(month.dailyBalances[day]).toBeCloseTo(JANUARY_2024_BALANCES[day], 2);
    }
  });

  it('recovers the labelled items with the right days and amounts', () => {
    const labelled = month.transactions.filter((t) => !t.inferred);
    const summary = labelled.map((t) => `${t.date}:${t.title}:${t.amount}`);
    expect(summary).toEqual(
      expect.arrayContaining([
        '2024-01-02:Car Insurance:-134.37',
        '2024-01-02:Rent Insurance:-21.12',
        '2024-01-04:Bus:-56',
        '2024-01-04:Train:-5.5',
        '2024-01-05:Paycheck:1100',
        '2024-01-06:Groceries:-105',
        '2024-01-06:Train:-5.5',
      ]),
    );
  });

  it('does not invent extra transactions on days the labels already explain', () => {
    const day2 = month.transactions.filter((t) => t.date === '2024-01-02');
    expect(day2).toHaveLength(2);
    expect(day2.every((t) => !t.inferred)).toBe(true);
  });

  it('fills unlabelled movements so the running balance still matches', () => {
    // Day 12 drops 1967.01 -> 1526.51 with no label in the sheet.
    const day12 = month.transactions.filter((t) => t.date === '2024-01-12');
    expect(day12).toHaveLength(1);
    expect(day12[0].inferred).toBe(true);
    expect(day12[0].amount).toBeCloseTo(-440.5, 2);
  });

  it('creates nothing on days where the balance did not move', () => {
    expect(month.transactions.filter((t) => t.date === '2024-01-03')).toHaveLength(0);
    expect(month.transactions.filter((t) => t.date === '2024-01-08')).toHaveLength(0);
  });

  it('ignores template placeholder cells', () => {
    const titles = month.transactions.map((t) => t.title.toLowerCase());
    expect(titles).not.toContain('item');
    expect(titles).not.toContain('value');
  });

  it('assigns categories', () => {
    const paycheck = month.transactions.find((t) => t.title === 'Paycheck');
    expect(paycheck?.category).toBe('Income');
    const train = month.transactions.find((t) => t.title === 'Train');
    expect(train?.category).toBe('Transport');
  });

  it('running total of transactions equals closing minus opening', () => {
    const net = month.transactions.reduce((s, t) => s + t.amount, 0);
    expect(Math.round(net * 100) / 100).toBe(579.51);
    expect(Math.round((month.opening + net) * 100) / 100).toBe(1779.51);
  });
});

describe('Failure modes', () => {
  it('rejects a sheet with no month', () => {
    expect(() => parseBudgetSheet('a,b,c\n1,2,3')).toThrow(/month name and year/i);
  });

  it('rejects a sheet with no opening balance', () => {
    expect(() => parseBudgetSheet('January,2024\nfoo,bar')).toThrow(/opening balance/i);
  });

  it('rejects a sheet with no daily balances', () => {
    const csv = 'January,2024\nopening balance,1200\nclosing balance,1300';
    expect(() => parseBudgetSheet(csv)).toThrow(/daily balance/i);
  });
});

describe('importFromSheet', () => {
  it('surfaces a helpful message when Google returns a login page', async () => {
    const fetchImpl = (async () =>
      new Response('<html><body>Sign in</body></html>', { status: 200 })) as unknown as typeof fetch;
    await expect(importFromSheet(SHEET_URL, { fetchImpl })).rejects.toThrow(/Anyone with the link/i);
  });

  it('surfaces a helpful message on 404', async () => {
    const fetchImpl = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    await expect(importFromSheet(SHEET_URL, { fetchImpl })).rejects.toThrow(/not found/i);
  });

  it('parses a good response', async () => {
    const fetchImpl = (async () =>
      new Response(JANUARY_2024_CSV, { status: 200 })) as unknown as typeof fetch;
    const month = await importFromSheet(SHEET_URL, { fetchImpl });
    expect(month.closing).toBe(1779.51);
  });

  it('rejects a bad link before making a request', async () => {
    await expect(importFromSheet('hello')).rejects.toThrow(/does not look like/i);
  });
});
