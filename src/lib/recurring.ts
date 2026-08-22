import { Transaction, Frequency } from '../types';

export const MANDATORY_KEYWORDS = [
  /rent/i,
  /mortgage/i,
  /insurance/i,
  /utilit/i,
  /electric/i,
  /water/i,
  /gas bill/i,
  /internet|wifi|broadband/i,
  /phone|mobile|verizon|at&t|t-mobile/i,
  /car payment|auto loan|lease/i,
  /loan|student loan|mortgage/i,
  /subscription|netflix|spotify|apple|icloud|gym/i,
  /trash|sewer|hoa|property tax/i,
  /paycheck|salary|wage/i,
];

export function isLikelyMandatory(title: string, category: string): boolean {
  if (['Housing', 'Transport'].includes(category)) return true;
  return MANDATORY_KEYWORDS.some((re) => re.test(title));
}

export function formatFrequency(freq?: Frequency): string {
  switch (freq) {
    case 'weekly':
      return 'Weekly';
    case 'biweekly':
      return 'Every 2 weeks';
    case 'monthly':
      return 'Monthly';
    case 'quarterly':
      return 'Quarterly';
    case 'yearly':
      return 'Yearly';
    default:
      return 'Monthly';
  }
}

export function computeDailyBalances(
  year: number,
  monthIndex: number, // 0-11
  opening: number,
  transactions: Transaction[],
): {
  days: number;
  balances: Record<number, number>;
  dailyNet: Record<number, number>;
  lowest: number;
  monthKey: string;
} {
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const mk = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const balances: Record<number, number> = {};
  const dailyNet: Record<number, number> = {};

  let running = opening;
  for (let day = 1; day <= days; day++) {
    const dk = `${mk}-${String(day).padStart(2, '0')}`;
    const dayTxs = transactions.filter((t) => t.date === dk);
    const sum = Math.round(dayTxs.reduce((s, t) => s + t.amount, 0) * 100) / 100;
    dailyNet[day] = sum;
    running = Math.round((running + sum) * 100) / 100;
    balances[day] = running;
  }

  const lowest = Object.values(balances).length ? Math.min(...Object.values(balances)) : opening;

  return { days, balances, dailyNet, lowest, monthKey: mk };
}
