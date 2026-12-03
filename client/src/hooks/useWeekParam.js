// The week shown by a week page (staff slots MH-02, public meals MH-11), kept in the URL as ?week=<Monday>.
// A missing or wrong value shows the current week, and the URL is corrected (replace, no new history entry).
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { addDays, startOfWeek, toLocalIsoDate } from '../utils/format.js';

/** Monday of the week of a YYYY-MM-DD value, or null when the value is not a real calendar date. */
export function parseWeekStart(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return startOfWeek(date);
}

/**
 * { weekStart, weekEnd, from, to, isCurrentWeek, showWeek, moveWeek, showCurrentWeek }:
 * from / to are the Monday and Sunday as YYYY-MM-DD; showWeek(isoDate) shows the week of that date,
 * moveWeek(days) shifts the shown week, showCurrentWeek() goes back to today's week (each adds a history entry).
 */
export default function useWeekParam() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentWeek = startOfWeek(new Date());
  const requestedWeek = searchParams.get('week');
  const weekStart = parseWeekStart(requestedWeek) ?? currentWeek;
  const weekEnd = addDays(weekStart, 6);
  const from = toLocalIsoDate(weekStart);
  const to = toLocalIsoDate(weekEnd);

  // The URL always names the Monday of the week shown.
  useEffect(() => {
    if (requestedWeek !== from) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('week', from);
      setSearchParams(nextParams, { replace: true });
    }
  }, [from, requestedWeek, searchParams, setSearchParams]);

  function showWeek(isoDate) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('week', isoDate);
    setSearchParams(nextParams);
  }

  return {
    weekStart,
    weekEnd,
    from,
    to,
    isCurrentWeek: from === toLocalIsoDate(currentWeek),
    showWeek,
    moveWeek: (amount) => showWeek(toLocalIsoDate(addDays(weekStart, amount))),
    showCurrentWeek: () => showWeek(toLocalIsoDate(currentWeek)),
  };
}
