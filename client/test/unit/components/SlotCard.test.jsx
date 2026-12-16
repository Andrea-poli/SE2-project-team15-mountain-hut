// The card of one slot in the week view (MH-02 FE1), on its own: summary, "Past", tables when open.
// MH-10 FE1: "Menu set" / "No menu" on the closed card; "View menu" / "Add menu" on the open one.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import SlotCard from '../../../src/components/SlotCard.jsx';

function renderWithRouter(ui) {
  return render(ui, { wrapper: MemoryRouter });
}

const slot = (over = {}) => ({
  id: 3,
  date: '2026-11-05',
  startTime: '19:00',
  endTime: '20:30',
  label: 'Dinner',
  status: 'open',
  past: false,
  bookedSeats: 0,
  freeSeats: 10,
  tables: [
    { id: 1, name: 'T1', seats: 4, bookedSeats: 0, freeSeats: 4 },
    { id: 2, name: 'T2', seats: 6, bookedSeats: 0, freeSeats: 6 },
  ],
  ...over,
});

describe('SlotCard', () => {
  it('sums up label, time, tables and seats, in the plural', () => {
    renderWithRouter(<SlotCard slot={slot()} isPastDay={false} expanded={false} onSelect={() => {}} />);
    const button = screen.getByRole('button', { name: /Dinner/ });
    expect(button).toHaveTextContent('19:00 – 20:30');
    expect(button).toHaveTextContent('2 tables');
    expect(button).toHaveTextContent('10 seats');
    expect(button).not.toHaveTextContent('Past');
  });

  it('uses the singular for one table and one seat', () => {
    const bar = { id: 1, name: 'Bar', seats: 1, bookedSeats: 0, freeSeats: 1 };
    renderWithRouter(<SlotCard slot={slot({ bookedSeats: 0, freeSeats: 1, tables: [bar] })} expanded onSelect={() => {}} />);
    const button = screen.getByRole('button', { name: /Dinner/ });
    expect(button).toHaveTextContent('1 table');
    expect(button).not.toHaveTextContent('1 tables');
    expect(button).toHaveTextContent(/1 seat(?!s)/);
  });

  it('marks as "Past" a slot of a past day, even if the server did not', () => {
    renderWithRouter(<SlotCard slot={slot({ past: false })} isPastDay expanded={false} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /Dinner/ })).toHaveTextContent('Past');
  });

  // MH-12 (review of PR #127): the open card has "Tables and seats", which asks the page for the tables dialog.
  it('shows "Tables and seats" only when open, and reports both clicks', async () => {
    const onSelect = vi.fn();
    const onViewTables = vi.fn();
    const { rerender } = renderWithRouter(<SlotCard slot={slot()} expanded={false} onSelect={onSelect} />);
    expect(screen.queryByRole('button', { name: 'Tables and seats' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Dinner/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));

    rerender(<SlotCard slot={slot()} expanded onSelect={onSelect} onViewTables={onViewTables} />);
    expect(screen.getByRole('button', { name: /Dinner/ })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Tables and seats' }));
    expect(onViewTables).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
  });
});

// MH-10 FT1: the closed card says whether the slot has a menu; the open one has "View menu" or "Add menu".
// Found by their text only: icons, colours and the place of the menu line may still change.
describe('SlotCard – menu (MH-10)', () => {
  it('a closed card says "Menu set" when the slot has a menu', () => {
    renderWithRouter(<SlotCard slot={slot({ menu: 'Soup' })} expanded={false} onSelect={() => {}} />);
    const card = screen.getByRole('button', { name: /Dinner/ });
    expect(card).toHaveTextContent('Menu set');
    expect(card).not.toHaveTextContent('No menu');
  });

  it.each([
    ['a future slot', false, false],
    ['a slot that has started', true, false],
    ['a slot of a past day', false, true],
  ])('a closed card says "No menu" when the menu is null: %s', (_case, past, isPastDay) => {
    renderWithRouter(<SlotCard slot={slot({ menu: null, past })} isPastDay={isPastDay} expanded={false} onSelect={() => {}} />);
    const card = screen.getByRole('button', { name: /Dinner/ });
    expect(card).toHaveTextContent('No menu');
    expect(card).not.toHaveTextContent('Menu set');
  });

  it('"Menu set" also on a past card', () => {
    renderWithRouter(<SlotCard slot={slot({ menu: 'Soup', past: true })} isPastDay expanded={false} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /Dinner/ })).toHaveTextContent('Menu set');
  });

  it('a closed card has neither "View menu" nor "Add menu"', () => {
    renderWithRouter(<SlotCard slot={slot({ menu: 'Soup' })} expanded={false} onSelect={() => {}} />);
    expect(screen.queryByRole('button', { name: 'View menu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add menu' })).not.toBeInTheDocument();
  });

  it('an open card with a menu: "View menu" calls onViewMenu(slot)', async () => {
    const onViewMenu = vi.fn();
    const onEditMenu = vi.fn();
    const withMenu = slot({ menu: 'Soup' });
    renderWithRouter(<SlotCard slot={withMenu} expanded onSelect={() => {}} onViewMenu={onViewMenu} onEditMenu={onEditMenu} />);
    expect(screen.queryByRole('button', { name: 'Add menu' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'View menu' }));

    expect(onViewMenu).toHaveBeenCalledWith(withMenu);
    expect(onEditMenu).not.toHaveBeenCalled();
  });

  it('an open card without a menu: "Add menu" calls onEditMenu(slot)', async () => {
    const onViewMenu = vi.fn();
    const onEditMenu = vi.fn();
    const withoutMenu = slot({ menu: null });
    renderWithRouter(<SlotCard slot={withoutMenu} expanded onSelect={() => {}} onViewMenu={onViewMenu} onEditMenu={onEditMenu} />);
    expect(screen.queryByRole('button', { name: 'View menu' })).not.toBeInTheDocument();

    const add = screen.getByRole('button', { name: 'Add menu' });
    expect(add).toBeEnabled();
    expect(add).not.toHaveAttribute('aria-disabled');

    await userEvent.click(add);

    expect(onEditMenu).toHaveBeenCalledWith(withoutMenu);
    expect(onViewMenu).not.toHaveBeenCalled();
  });

  // PO rule: once the slot has started (also earlier today) its menu can only be viewed.
  it.each([
    ['a slot that started earlier today', { past: true }, false],
    ['a slot of a past day', { past: false }, true],
  ])('%s without a menu: "Add menu" is unavailable, with the reason, and does nothing', async (_case, over, isPastDay) => {
    const onEditMenu = vi.fn();
    renderWithRouter(
      <SlotCard slot={slot({ menu: null, ...over })} isPastDay={isPastDay} expanded onSelect={() => {}} onViewMenu={vi.fn()} onEditMenu={onEditMenu} />,
    );
    const add = screen.getByRole('button', { name: 'Add menu' });
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(add).toHaveAccessibleDescription('This slot has started: a menu can no longer be added.');

    await userEvent.click(add);

    expect(onEditMenu).not.toHaveBeenCalled();
  });

  it('a slot that has started, with a menu: "View menu" still shows it', async () => {
    const onViewMenu = vi.fn();
    const started = slot({ menu: 'Soup', past: true });
    renderWithRouter(<SlotCard slot={started} expanded onSelect={() => {}} onViewMenu={onViewMenu} onEditMenu={vi.fn()} />);
    const view = screen.getByRole('button', { name: 'View menu' });
    expect(view).toBeEnabled();
    expect(view).not.toHaveAttribute('aria-disabled');

    await userEvent.click(view);

    expect(onViewMenu).toHaveBeenCalledWith(started);
  });
});

// MH-13 FT1: the open card leads to the slot page (tables and reservations), keeping the week of the slot.
// Found by its text: it is a link (an <a> with the address), whatever role the button style gives it.
const slotDetails = () => screen.queryByText('Slot details', { exact: true })?.closest('a') ?? null;

describe('SlotCard – slot page (MH-13)', () => {
  it('an open card links to the slot page with "Slot details"; a closed card has no such link', () => {
    const { rerender } = renderWithRouter(<SlotCard slot={slot()} expanded={false} onSelect={() => {}} />);
    expect(slotDetails()).toBeNull();

    rerender(<SlotCard slot={slot()} expanded onSelect={() => {}} />);
    expect(slotDetails()).toHaveAttribute('href', '/staff/slots/3?week=2026-11-05');
  });

  it('also on a past slot: the slot page shows it read only', () => {
    renderWithRouter(<SlotCard slot={slot({ past: true })} isPastDay expanded onSelect={() => {}} />);
    expect(slotDetails()).toHaveAttribute('href', '/staff/slots/3?week=2026-11-05');
  });
});
