import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SlotOccupancy from '../../../src/components/SlotOccupancy.jsx';

describe('SlotOccupancy', () => {
  it.each([
    ['an empty table', { bookedSeats: 0, freeSeats: 10 }, '0%', null],
    ['a table just below 80%', { bookedSeats: 79, freeSeats: 21 }, '79%', null],
    ['a table exactly at 80%', { bookedSeats: 4, freeSeats: 1 }, '80%', null],
    ['a full table', { bookedSeats: 10, freeSeats: 0 }, '100%', 'Full'],
  ])('shows the correct count, badge, and bar for %s', (_case, occupancy, width, badge) => {
    const { container } = render(<SlotOccupancy occupancy={occupancy} />);

    expect(screen.getByText(`${occupancy.bookedSeats} booked · ${occupancy.freeSeats} free`)).toBeInTheDocument();
    if (badge) expect(screen.getByText(badge)).toBeInTheDocument();
    else expect(screen.queryByText(/^(Full|Almost full)$/)).not.toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"] span')).toHaveStyle({ width });
  });

  it('shows Almost full for a whole slot at 80% occupancy', () => {
    render(<SlotOccupancy occupancy={{ bookedSeats: 4, freeSeats: 1 }} wholeSlot />);

    expect(screen.getByText('4 booked · 1 free')).toBeInTheDocument();
    expect(screen.getByText('Almost full')).toBeInTheDocument();
  });

  it('does not show Almost full for a whole slot below 80% occupancy', () => {
    render(<SlotOccupancy occupancy={{ bookedSeats: 7, freeSeats: 3 }} wholeSlot />);

    expect(screen.getByText('7 booked · 3 free')).toBeInTheDocument();
    expect(screen.queryByText('Almost full')).not.toBeInTheDocument();
  });
});
