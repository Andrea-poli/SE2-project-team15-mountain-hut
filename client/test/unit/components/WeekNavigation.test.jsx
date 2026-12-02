import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WeekNavigation from '../../../src/components/WeekNavigation.jsx';

import { addDays, startOfWeek } from '../../../src/utils/format.js';

const TODAY = new Date(2026, 10, 3); // Tue 3 Nov 2026
const MONDAY = startOfWeek(TODAY); // Mon 2 Nov 2026
const SUNDAY = addDays(MONDAY, 6);

function renderNav(overrides = {}) {
  return render(
    <WeekNavigation
      weekStart={MONDAY}
      weekEnd={SUNDAY}
      isCurrentWeek={false}
      onToday={vi.fn()}
      onMove={vi.fn()}
      {...overrides}
    />,
  );
}

describe('WeekNavigation', () => {
  it('renders Today, Previous week, Next week and the week range', () => {
    renderNav();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Week navigation' });
    expect(within(nav).getByRole('button', { name: 'Previous week' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Next week' })).toBeInTheDocument();
    expect(screen.getByText('2 – 8 Nov 2026')).toBeInTheDocument();
  });

  it('disables Today on the current week', () => {
    renderNav({ isCurrentWeek: true });
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();
  });

  it('calls onMove(-7) on Previous week and onMove(7) on Next week', () => {
    const onMove = vi.fn();
    renderNav({ onMove });
    const nav = screen.getByRole('navigation', { name: 'Week navigation' });
    within(nav).getByRole('button', { name: 'Previous week' }).click();
    expect(onMove).toHaveBeenCalledWith(-7);
    within(nav).getByRole('button', { name: 'Next week' }).click();
    expect(onMove).toHaveBeenCalledWith(7);
  });

  it('calls onToday on Today button', () => {
    const onToday = vi.fn();
    renderNav({ onToday });
    screen.getByRole('button', { name: 'Today' }).click();
    expect(onToday).toHaveBeenCalledTimes(1);
  });
});
