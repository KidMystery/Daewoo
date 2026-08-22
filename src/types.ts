import { LucideIcon } from 'lucide-react';

export type Frequency = 'monthly' | 'biweekly' | 'weekly' | 'quarterly' | 'yearly' | 'once';

export type Transaction = {
  id: string;
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: string;
  recurring?: boolean;
  frequency?: Frequency;
  isPaid?: boolean;
  mandatory?: boolean;
  dueDay?: number;
  inferred?: boolean;
  notes?: string;
};

export type View = 'calendar' | 'daily' | 'entry' | 'insights' | 'settings';

export type CategoryMeta = {
  icon: LucideIcon;
  color: string;
};
