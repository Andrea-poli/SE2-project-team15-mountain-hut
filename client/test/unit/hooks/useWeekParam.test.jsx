import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import useWeekParam from '../../../src/hooks/useWeekParam.js';
import { startOfWeek, toLocalIsoDate } from '../../../src/utils/format.js';

const NOW = new Date(2026, 10, 3, 10, 0); // Tue 3 Nov 2026 10:00

function renderHookWithUrl(url) {
  const wrapper = ({ children }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;
  return renderHook(() => useWeekParam(), { wrapper });
}

describe('useWeekParam', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it('uses the current week (Monday) when no week param', () => {
    const { result } = renderHookWithUrl('/meals');
    expect(result.current.from).toBe(toLocalIsoDate(startOfWeek(NOW)));
    expect(result.current.isCurrentWeek).toBe(true);
  });

  it('normalizes a valid non-Monday date to its Monday', () => {
    const { result } = renderHookWithUrl('/meals?week=2026-11-10'); // Tue Nov 10
    expect(result.current.from).toBe('2026-11-09'); // Monday of that week
  });

  it('falls back to current week for a non-calendar date', () => {
    const { result } = renderHookWithUrl('/meals?week=2026-02-31');
    expect(result.current.from).toBe(toLocalIsoDate(startOfWeek(NOW)));
  });

  it('uses a valid Monday week param', () => {
    const { result } = renderHookWithUrl('/meals?week=2026-11-09');
    expect(result.current.from).toBe('2026-11-09');
    expect(result.current.isCurrentWeek).toBe(false);
  });

  it('exposes showWeek, moveWeek and showCurrentWeek functions', () => {
    const { result } = renderHookWithUrl('/meals');
    expect(typeof result.current.showWeek).toBe('function');
    expect(typeof result.current.moveWeek).toBe('function');
    expect(typeof result.current.showCurrentWeek).toBe('function');
  });
});
