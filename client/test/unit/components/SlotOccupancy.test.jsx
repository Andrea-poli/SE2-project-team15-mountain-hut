import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SlotOccupancy from '../../../src/components/SlotOccupancy.jsx';

describe('SlotOccupancy', () => {
  it.each([
    ['an empty table', { bookedSeats: 0, freeSeats: 10 }, '0%', null],
    ['just below 80%', { bookedSeats: 79, freeSeats: 21 }, '79%', null],
    ['exactly 80%', { bookedSeats: 4, freeSeats: 1 }, '80%', 'Almost full'],
    ['a full table', { bookedSeats: 10, freeSeats: 0 }, '100%', 'Full'],
  ])('shows the correct count, badge, and bar for %s', (_case, occupancy, width, badge) => {
    const { container } = render(<SlotOccupancy occupancy={occupancy} />);

    expect(screen.getByText(`${occupancy.bookedSeats} booked · ${occupancy.freeSeats} free`)).toBeInTheDocument();
    if (badge) expect(screen.getByText(badge)).toBeInTheDocument();
    else expect(screen.queryByText(/^(Full|Almost full)$/)).not.toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"] span')).toHaveStyle({ width });
  });
});
