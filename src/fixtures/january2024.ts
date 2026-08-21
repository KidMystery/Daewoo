/**
 * A faithful reconstruction of the "Month1" tab of the Dayfund source
 * spreadsheet, used both as an offline sample and as a parser fixture.
 *
 * Geometry mirrors the real sheet:
 *   - day numbers on a header row at columns 19,24,29,34,39,44,49 (0-indexed)
 *   - for a day at column C: item label at C-1, amount at C+1
 *   - summary calendar block in columns 1..8 holding "<day>      <balance>"
 *
 * Daily balances are the real ones, so the month closes at 1779.51.
 */

const WIDTH = 60;

const DAY_COLS_0IDX = [19, 24, 29, 34, 39, 44, 49]; // Mon..Sun of week 1

type Item = { day: number; title: string; amount: number };

// The labelled items visible in the source sheet (week 1).
const WEEK1_ITEMS: Item[] = [
  { day: 2, title: 'Car Insurance', amount: -134.37 },
  { day: 2, title: 'Rent Insurance', amount: -21.12 },
  { day: 4, title: 'Bus', amount: -56 },
  { day: 4, title: 'Train', amount: -5.5 },
  { day: 5, title: 'Paycheck', amount: 1100 },
  { day: 6, title: 'Groceries', amount: -105 },
  { day: 6, title: 'Train', amount: -5.5 },
];

// Real end-of-day balances for January 2024.
export const JANUARY_2024_BALANCES: Record<number, number> = {
  1: 1200, 2: 1044.51, 3: 1044.51, 4: 983.01, 5: 2083.01, 6: 1972.51, 7: 1972.51,
  8: 1972.51, 9: 1972.51, 10: 1967.01, 11: 1967.01, 12: 1526.51, 13: 1421.51, 14: 1421.51,
  15: 1332.51, 16: 1077.01, 17: 962.01, 18: 956.51, 19: 2056.51, 20: 1946.01, 21: 1946.01,
  22: 1946.01, 23: 1901.01, 24: 1895.51, 25: 1895.51, 26: 1890.01, 27: 1785.01, 28: 1785.01,
  29: 1785.01, 30: 1779.51, 31: 1779.51,
};

function blankRow(): string[] {
  return new Array(WIDTH).fill('');
}

function toCsv(grid: string[][]): string {
  return grid
    .map((row) =>
      row
        .map((cell) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell))
        .join(','),
    )
    .join('\n');
}

export function buildJanuary2024Csv(): string {
  const grid: string[][] = [];

  grid.push(blankRow()); // spacer

  // Header: month, year, weekday labels, day numbers for week 1.
  const header = blankRow();
  header[1] = '175';
  header[5] = 'January';
  header[12] = '2024';
  header[17] = 'Mon';
  header[47] = 'Sun';
  DAY_COLS_0IDX.forEach((col, i) => { header[col] = String(i + 1); });
  grid.push(header);

  const openingRow = blankRow();
  openingRow[1] = 'opening balance';
  openingRow[12] = '1200';
  grid.push(openingRow);

  const closingRow = blankRow();
  closingRow[1] = 'closing balance';
  closingRow[12] = '1779.51';
  // Template placeholder text the parser must ignore.
  closingRow[18] = 'item';
  closingRow[20] = 'value';
  grid.push(closingRow);

  // Two item bands beneath the day header.
  for (let band = 0; band < 2; band++) {
    const row = blankRow();
    DAY_COLS_0IDX.forEach((col, i) => {
      const day = i + 1;
      const forDay = WEEK1_ITEMS.filter((it) => it.day === day);
      const item = forDay[band];
      if (item) {
        row[col - 2] = '0';
        row[col - 1] = item.title;
        row[col + 1] = String(item.amount);
      }
    });
    grid.push(row);
  }

  // Summary calendar block: six rows of seven days in columns 1..8.
  let day = 1;
  for (let week = 0; week < 5; week++) {
    const row = blankRow();
    for (let slot = 0; slot < 7 && day <= 31; slot++, day++) {
      const col = slot === 0 ? 1 : slot + 2;
      row[col] = `${day}          ${JANUARY_2024_BALANCES[day]}`;
    }
    grid.push(row);
  }

  return toCsv(grid);
}

export const JANUARY_2024_CSV = buildJanuary2024Csv();
