/**
 * Import a "day-by-day balance" budget sheet (the Dayfund spreadsheet template)
 * into the app's transaction model.
 *
 * The sheet is a *visual* layout, not a table, so parsing is geometric:
 *
 *  - A summary calendar block holds cells like `1          1200` — the running
 *    balance at the end of each day. These are authoritative.
 *  - Header rows hold bare day numbers (1..31) at regularly spaced columns.
 *    For a day at column C, an item's label sits at C-1 and its amount at C+1,
 *    stacked down successive rows.
 *
 * Because the label geometry can drift between copies of the template, the
 * importer treats the *daily balances* as truth and reconciles labelled items
 * against them: if a day's labelled items don't sum to that day's balance
 * delta, the difference is emitted as a single unlabelled adjustment. The
 * imported month therefore always adds up to the sheet's closing balance.
 */

export type ImportedTransaction = {
  id: string;
  title: string;
  amount: number;
  date: string;
  category: string;
  recurring?: boolean;
  /** True when synthesised from a balance delta rather than read from a label. */
  inferred?: boolean;
};

export type ImportedMonth = {
  monthKey: string; // YYYY-MM
  label: string; // "January 2024"
  year: number;
  month: number; // 1-12
  opening: number;
  closing: number;
  /** Closing balance recomputed from opening + transactions. */
  computedClosing: number;
  /** closing - computedClosing; non-zero means the sheet didn't reconcile. */
  drift: number;
  dailyBalances: Record<number, number>;
  transactions: ImportedTransaction[];
  warnings: string[];
};

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

/** Keyword -> category, first match wins. */
const CATEGORY_RULES: Array<[RegExp, string]> = [
  [/paycheck|salary|wage|income|deposit|refund|bonus/i, 'Income'],
  [/rent|mortgage|insurance|utilit|electric|gas bill|water|internet|wifi/i, 'Housing'],
  [/train|bus|metro|subway|uber|lyft|taxi|fuel|petrol|car|transit|fare/i, 'Transport'],
  [/grocer|supermarket|whole foods|trader|aldi|market|food shop/i, 'Groceries'],
  [/coffee|cafe|café|starbucks|dunkin/i, 'Coffee'],
  [/restaurant|dinner|lunch|takeout|take-out|delivery|eat|pizza|bar/i, 'Food'],
];

export function categorise(title: string, amount: number): string {
  if (amount > 0) {
    const rule = CATEGORY_RULES.find(([re]) => re.test(title));
    return rule && rule[1] === 'Income' ? 'Income' : 'Income';
  }
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(title)) return category === 'Income' ? 'Other' : category;
  }
  return 'Other';
}

/** Extract the spreadsheet id from a full Google Sheets URL (or accept a bare id). */
export function extractSheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

/** Extract a gid (tab id) from a sheet URL if present. */
export function extractGid(input: string): string | null {
  const match = input.match(/[#&?]gid=([0-9]+)/);
  return match ? match[1] : null;
}

/**
 * URL used to pull a tab as CSV. Routed through our own origin (/api/sheet)
 * because Google's endpoints do not send CORS headers.
 */
export function buildProxyUrl(sheetId: string, opts: { gid?: string | null; sheet?: string | null } = {}): string {
  const params = new URLSearchParams({ id: sheetId });
  if (opts.gid) params.set('gid', opts.gid);
  if (opts.sheet) params.set('sheet', opts.sheet);
  return `/api/sheet?${params.toString()}`;
}

/** Minimal RFC4180-ish parser; auto-detects comma vs tab. */
export function parseDelimited(text: string): string[][] {
  const sample = text.slice(0, 5000);
  const delimiter = (sample.match(/\t/g) || []).length > (sample.match(/,/g) || []).length ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; }
      } else field += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === delimiter) { row.push(field); field = ''; continue; }
    if (ch === '\r') continue;
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += ch;
  }
  row.push(field);
  rows.push(row);
  return rows;
}

const clean = (value: string | undefined) => (value ?? '').trim();

/** Parse a spreadsheet number: strips currency symbols, thousands separators, handles (123) negatives. */
export function toNumber(value: string | undefined): number | null {
  const raw = clean(value);
  if (!raw) return null;
  let s = raw.replace(/[$£€\s]/g, '');
  let negative = false;
  if (/^\((.*)\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  s = s.replace(/,/g, '');
  if (!/^-?\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Find "opening balance" / "closing balance" style labels and the number to their right. */
function findLabelledNumber(grid: string[][], label: RegExp): number | null {
  for (const row of grid) {
    for (let c = 0; c < row.length; c++) {
      if (label.test(clean(row[c]))) {
        for (let k = c + 1; k < row.length; k++) {
          const n = toNumber(row[k]);
          if (n !== null) return n;
        }
      }
    }
  }
  return null;
}

function findMonthYear(grid: string[][]): { month: number; year: number } | null {
  for (const row of grid) {
    let month: number | null = null;
    let year: number | null = null;
    for (const cellRaw of row) {
      const cell = clean(cellRaw).toLowerCase();
      const mi = MONTHS.indexOf(cell);
      if (mi >= 0 && month === null) month = mi + 1;
      const n = toNumber(cellRaw);
      if (n !== null && Number.isInteger(n) && n >= 1970 && n <= 2200 && year === null) year = n;
    }
    if (month !== null && year !== null) return { month, year };
  }
  return null;
}

/**
 * Daily running balances from the summary calendar block.
 * Handles both `1          1200` in one cell and `1` / `1200` in adjacent cells.
 */
function findDailyBalances(grid: string[][], daysInMonth: number): Record<number, number> {
  const balances: Record<number, number> = {};
  const combined = /^(\d{1,2})\s{2,}(-?[\d,]*\.?\d+)$/;

  for (const row of grid) {
    for (let c = 0; c < row.length; c++) {
      const cell = clean(row[c]);
      const m = cell.match(combined);
      if (!m) continue;
      const day = Number(m[1]);
      const value = toNumber(m[2]);
      if (day >= 1 && day <= daysInMonth && value !== null && balances[day] === undefined) {
        balances[day] = value;
      }
    }
  }
  return balances;
}

/**
 * Columns that hold a bare day number, mapped to the day they represent.
 * These anchor the label/amount geometry (label at col-1, amount at col+1).
 */
function findDayColumns(grid: string[][], daysInMonth: number): Map<number, number[]> {
  const dayToColumns = new Map<number, number[]>();
  for (const row of grid) {
    // A header row has several bare day numbers at a regular stride.
    const hits: Array<{ col: number; day: number }> = [];
    for (let c = 0; c < row.length; c++) {
      const cell = clean(row[c]);
      if (!/^\d{1,2}$/.test(cell)) continue;
      const day = Number(cell);
      if (day >= 1 && day <= daysInMonth) hits.push({ col: c, day });
    }
    if (hits.length < 3) continue;
    // Require an ascending run to avoid matching random numeric noise.
    const ascending = hits.filter((h, i) => i === 0 || h.day > hits[i - 1].day);
    if (ascending.length < 3) continue;
    for (const { col, day } of ascending) {
      const list = dayToColumns.get(day) || [];
      if (!list.includes(col)) list.push(col);
      dayToColumns.set(day, list);
    }
  }
  return dayToColumns;
}

type RawItem = { day: number; title: string; amount: number };

function findLabelledItems(grid: string[][], dayColumns: Map<number, number[]>): RawItem[] {
  const items: RawItem[] = [];
  const seen = new Set<string>();

  for (const [day, columns] of dayColumns) {
    for (const col of columns) {
      for (let r = 0; r < grid.length; r++) {
        const row = grid[r];
        if (!row) continue;
        const title = clean(row[col - 1]);
        const amount = toNumber(row[col + 1]);
        if (!title || amount === null || amount === 0) continue;
        // Skip template placeholders and pure numbers used as layout helpers.
        if (/^(item|value|balance|total)$/i.test(title)) continue;
        if (toNumber(title) !== null) continue;
        const key = `${day}|${r}|${col}|${title}|${amount}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ day, title, amount: round2(amount) });
      }
    }
  }
  return items;
}

export function parseBudgetSheet(csv: string): ImportedMonth {
  const grid = parseDelimited(csv);
  const warnings: string[] = [];

  const my = findMonthYear(grid);
  if (!my) throw new Error('Could not find a month name and year in this sheet.');
  const { month, year } = my;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;

  const opening = findLabelledNumber(grid, /^opening\s+balance$/i);
  if (opening === null) throw new Error('Could not find an "opening balance" cell.');
  const closingLabelled = findLabelledNumber(grid, /^closing\s+balance$/i);

  const dailyBalances = findDailyBalances(grid, daysInMonth);
  const knownDays = Object.keys(dailyBalances).map(Number).sort((a, b) => a - b);
  if (!knownDays.length) throw new Error('Could not find any daily balance cells.');
  if (knownDays.length < daysInMonth) {
    warnings.push(`Only ${knownDays.length} of ${daysInMonth} days had a balance; missing days carry forward.`);
  }

  // Carry balances forward so every day has a value.
  const filled: Record<number, number> = {};
  let previous = opening;
  for (let day = 1; day <= daysInMonth; day++) {
    previous = dailyBalances[day] ?? previous;
    filled[day] = round2(previous);
  }

  const labelled = findLabelledItems(grid, findDayColumns(grid, daysInMonth));
  const byDay = new Map<number, RawItem[]>();
  for (const item of labelled) {
    const list = byDay.get(item.day) || [];
    list.push(item);
    byDay.set(item.day, list);
  }

  const transactions: ImportedTransaction[] = [];
  let priorBalance = opening;
  let counter = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const delta = round2(filled[day] - priorBalance);
    priorBalance = filled[day];
    const dayItems = byDay.get(day) || [];
    const labelledSum = round2(dayItems.reduce((s, i) => s + i.amount, 0));
    const date = `${monthKey}-${String(day).padStart(2, '0')}`;

    if (dayItems.length && Math.abs(labelledSum - delta) < 0.005) {
      // Labels explain the whole day.
      for (const item of dayItems) {
        transactions.push({
          id: `sheet-${monthKey}-${++counter}`,
          title: item.title,
          amount: item.amount,
          date,
          category: categorise(item.title, item.amount),
        });
      }
      continue;
    }

    if (dayItems.length) {
      // Keep the labels, then reconcile the remainder.
      for (const item of dayItems) {
        transactions.push({
          id: `sheet-${monthKey}-${++counter}`,
          title: item.title,
          amount: item.amount,
          date,
          category: categorise(item.title, item.amount),
        });
      }
      const remainder = round2(delta - labelledSum);
      if (Math.abs(remainder) >= 0.005) {
        warnings.push(`Day ${day}: labels summed to ${labelledSum} but the balance moved ${delta}.`);
        transactions.push({
          id: `sheet-${monthKey}-${++counter}`,
          title: remainder > 0 ? 'Unlabelled income' : 'Unlabelled spending',
          amount: remainder,
          date,
          category: remainder > 0 ? 'Income' : 'Other',
          inferred: true,
        });
      }
      continue;
    }

    if (Math.abs(delta) >= 0.005) {
      transactions.push({
        id: `sheet-${monthKey}-${++counter}`,
        title: delta > 0 ? 'Unlabelled income' : 'Unlabelled spending',
        amount: delta,
        date,
        category: delta > 0 ? 'Income' : 'Other',
        inferred: true,
      });
    }
  }

  const computedClosing = round2(opening + transactions.reduce((s, t) => s + t.amount, 0));
  const closing = closingLabelled ?? computedClosing;
  const drift = round2(closing - computedClosing);
  if (Math.abs(drift) >= 0.005) {
    warnings.push(`Sheet closing balance ${closing} differs from the day-by-day total ${computedClosing}.`);
  }

  return {
    monthKey,
    label: `${MONTHS[month - 1][0].toUpperCase()}${MONTHS[month - 1].slice(1)} ${year}`,
    year,
    month,
    opening: round2(opening),
    closing: round2(closing),
    computedClosing,
    drift,
    dailyBalances: filled,
    transactions,
    warnings,
  };
}

/** Fetch + parse a tab through the same-origin proxy. */
export async function importFromSheet(
  sheetUrlOrId: string,
  opts: { gid?: string | null; sheet?: string | null; fetchImpl?: typeof fetch } = {},
): Promise<ImportedMonth> {
  const id = extractSheetId(sheetUrlOrId);
  if (!id) throw new Error('That does not look like a Google Sheets link.');
  const gid = opts.gid ?? extractGid(sheetUrlOrId);
  const doFetch = opts.fetchImpl ?? fetch;
  const response = await doFetch(buildProxyUrl(id, { gid, sheet: opts.sheet }));
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? 'Sheet not found. Check the link, and make sure sharing is set to "Anyone with the link".'
        : `Could not reach the sheet (HTTP ${response.status}).`,
    );
  }
  const text = await response.text();
  if (/<html/i.test(text.slice(0, 200))) {
    throw new Error('Google returned a sign-in page. Set sharing to "Anyone with the link can view".');
  }
  return parseBudgetSheet(text);
}
