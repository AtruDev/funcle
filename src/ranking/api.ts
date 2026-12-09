import { dailyDate, weekStart } from '@shared/daily.ts';
import { supabase } from '../lib/supabase.ts';

export type Board = 'daily' | 'weekly' | 'infinite';
export const BOARDS: readonly Board[] = ['daily', 'weekly', 'infinite'];

type Base = { rank: number; username: string; is_me: boolean };
export type DailyRow = Base & { attempts: number; seconds: number };
export type WeeklyRow = Base & { points: number; finished_at: string };
export type InfiniteRow = Base & { solved: number; hints: number };

export type BoardRows =
  | { board: 'daily'; date: string; rows: DailyRow[] }
  | { board: 'weekly'; week: string; rows: WeeklyRow[] }
  | { board: 'infinite'; week: string; rows: InfiniteRow[] };

/** Ranking do dia de hoje ou da semana atual (no horário de Brasília). */
export async function loadBoard(board: Board, now = new Date()): Promise<BoardRows> {
  if (!supabase) throw new Error('offline');
  const date = dailyDate(now);
  const week = weekStart(date);
  if (board === 'daily') {
    const { data, error } = await supabase.rpc('leaderboard_daily', { p_date: date });
    if (error) throw error;
    return { board, date, rows: (data ?? []) as DailyRow[] };
  }
  const fn = board === 'weekly' ? 'leaderboard_weekly' : 'leaderboard_infinite';
  const { data, error } = await supabase.rpc(fn, { p_week: week });
  if (error) throw error;
  return board === 'weekly'
    ? { board, week, rows: (data ?? []) as WeeklyRow[] }
    : { board, week, rows: (data ?? []) as InfiniteRow[] };
}
