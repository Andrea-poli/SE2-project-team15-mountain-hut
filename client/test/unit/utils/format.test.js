import process from 'node:process';
import { describe, expect, it, vi } from 'vitest';
import { formatDate, formatDateTime, formatDateWithYear, formatTimeRange, formatWeekRange } from '../../../src/utils/format.js';

describe('formatDate', () => {
  it('writes a date as "Mon 2 Nov"', () => {
    expect(formatDate('2026-11-02')).toBe('Mon 2 Nov');
  });

  it('keeps the right day at month and year changes', () => {
    expect(formatDate('2026-10-31')).toBe('Sat 31 Oct');
    expect(formatDate('2026-12-31')).toBe('Thu 31 Dec');
    expect(formatDate('2027-01-01')).toBe('Fri 1 Jan');
  });

  it('handles the leap day and the daylight saving change', () => {
    expect(formatDate('2028-02-29')).toBe('Tue 29 Feb');
    // Clocks change in Rome on these days: the date must not move.
    expect(formatDate('2026-03-29')).toBe('Sun 29 Mar');
    expect(formatDate('2026-10-25')).toBe('Sun 25 Oct');
  });

  it('does not depend on the time zone of the browser', async () => {
    const original = process.env.TZ;
    try {
      // West of UTC the midnight of Date.UTC is still the day before: the day must not move.
      for (const tz of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
        process.env.TZ = tz;
        vi.resetModules(); // the formatter is created when the module loads, in the current zone
        const { formatDate: format } = await import('../../../src/utils/format.js');
        expect(format('2026-11-02'), tz).toBe('Mon 2 Nov');
      }
    } finally {
      process.env.TZ = original;
      vi.resetModules();
    }
  });
});

describe('formatTimeRange', () => {
  it('joins start and end with a spaced en dash', () => {
    expect(formatTimeRange('12:00', '14:00')).toBe('12:00 – 14:00');
  });
});

// MH-21 FT1: hike times, hut-local 'YYYY-MM-DDTHH:MM' as the API sends them (Active hikes).
describe('formatDateWithYear', () => {
  it('writes a date with its year as "Fri 8 Jan 2027" (no comma after the day)', () => {
    expect(formatDateWithYear('2027-01-08')).toBe('Fri 8 Jan 2027');
  });

  it('keeps the right day and year at the year change', () => {
    expect(formatDateWithYear('2026-12-31')).toBe('Thu 31 Dec 2026');
    expect(formatDateWithYear('2027-01-01')).toBe('Fri 1 Jan 2027');
  });
});

describe('formatDateTime', () => {
  it('writes a hike time with its year as "Thu 3 Dec 2026, 08:30"', () => {
    expect(formatDateTime('2026-12-03T08:30')).toBe('Thu 3 Dec 2026, 08:30');
  });

  it('keeps the time as sent, midnight included, and the day at month and year changes', () => {
    expect(formatDateTime('2026-11-02T00:05')).toBe('Mon 2 Nov 2026, 00:05');
    expect(formatDateTime('2026-12-31T23:59')).toBe('Thu 31 Dec 2026, 23:59');
    expect(formatDateTime('2027-01-01T07:00')).toBe('Fri 1 Jan 2027, 07:00');
  });

  it('never moves the time with the time zone of the browser (the value is already hut time)', async () => {
    const previous = process.env.TZ;
    try {
      for (const zone of ['UTC', 'America/New_York', 'Asia/Tokyo']) {
        process.env.TZ = zone;
        vi.resetModules();
        const { formatDateTime: format } = await import('../../../src/utils/format.js');
        expect(format('2026-11-02T23:30'), zone).toBe('Mon 2 Nov 2026, 23:30');
      }
    } finally {
      process.env.TZ = previous;
      vi.resetModules();
    }
  });
});

describe('formatWeekRange', () => {
  it('writes the month and the year once when they are the same', () => {
    expect(formatWeekRange(new Date(2026, 10, 2), new Date(2026, 10, 8))).toBe('2 – 8 Nov 2026');
  });

  it('writes both months over a change of month', () => {
    expect(formatWeekRange(new Date(2026, 10, 30), new Date(2026, 11, 6))).toBe('30 Nov – 6 Dec 2026');
  });

  it('writes both years over a change of year', () => {
    expect(formatWeekRange(new Date(2026, 11, 28), new Date(2027, 0, 3))).toBe('28 Dec 2026 – 3 Jan 2027');
  });
});
