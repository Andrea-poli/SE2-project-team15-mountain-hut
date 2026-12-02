import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import * as mealsApi from '../../../src/api/meals.js';
import MealsPage from '../../../src/pages/public/MealsPage.jsx';
import { renderPage } from '../../helpers/renderPage.jsx';
import { employee } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn() }));
vi.mock('../../../src/api/meals.js', () => ({ listMeals: vi.fn() }));

function MealsPageWithLocation() {
  const location = useLocation();
  return (
    <>
      <MealsPage />
      <output data-testid="location-search">{location.search}</output>
    </>
  );
}

function renderMeals(url = '/meals') {
  return renderPage(<MealsPageWithLocation />, { path: '/meals', url });
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('MealsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 3, 10, 0));
    vi.mocked(authApi.me).mockResolvedValue(null);
    vi.mocked(mealsApi.listMeals).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows meal days, times, safely rendered menus, booking links and booking states', async () => {
    vi.mocked(mealsApi.listMeals).mockResolvedValue([
      {
        id: 1,
        date: '2026-11-03',
        label: 'Lunch',
        startTime: '12:00',
        endTime: '14:00',
        past: false,
        bookingState: 'bookable',
        menu: '**Polenta** with mushrooms\n- Soup\n  - vegetarian\n- <script>alert(1)</script>',
      },
      {
        id: 2,
        date: '2026-11-03',
        label: 'Dinner',
        startTime: '19:00',
        endTime: '20:30',
        past: false,
        bookingState: 'full',
        menu: null,
      },
      {
        id: 3,
        date: '2026-11-04',
        label: 'Dinner',
        startTime: '19:00',
        endTime: '20:30',
        past: false,
        bookingState: 'tooLate',
        menu: 'Soup',
      },
      {
        id: 4,
        date: '2026-11-02',
        label: 'Breakfast',
        startTime: '08:00',
        endTime: '09:00',
        past: true,
        bookingState: 'tooLate',
        menu: 'Bread',
      },
    ]);

    const { container } = renderMeals('/meals?week=2026-11-02');

    expect(await screen.findByRole('heading', { level: 1, name: 'Meals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Tue 3 Nov' })).toBeInTheDocument();
    expect(screen.getAllByText('Today')).toHaveLength(2);
    expect(screen.getByText('12:00 – 14:00')).toBeInTheDocument();
    expect(screen.getAllByText('19:00 – 20:30')).toHaveLength(2);
    expect(screen.getByText('Polenta')).toBeInTheDocument();
    expect(screen.getByText('vegetarian')).toBeInTheDocument();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('No menu yet')).toBeInTheDocument();
    expect(screen.getByText('Full: no seats left')).toBeInTheDocument();
    expect(screen.getByText('Bookings close 2 hours before the meal')).toBeInTheDocument();
    expect(screen.getByText('Past')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Wed 4 Nov' })).toBeInTheDocument();

    const bookLink = screen.getByRole('link', { name: 'Check availability: Lunch, Tue 3 Nov' });
    expect(bookLink).toHaveAttribute('href', '/availability?date=2026-11-03&slotId=1');
    expect(screen.getAllByRole('link', { name: /Check availability:/ })).toHaveLength(1);
  });

  it('staff (API 0.3.4): a meal within 2 hours comes as bookable, with the usual link and no lock line', async () => {
    // now = Tue 3 Nov, 10:00. The server answers staff with their rule: tooLate only once the meal has started.
    vi.mocked(authApi.me).mockResolvedValue(employee);
    vi.mocked(mealsApi.listMeals).mockResolvedValue([
      { id: 1, date: '2026-11-03', label: 'Breakfast', startTime: '08:00', endTime: '09:00', past: true,
        bookingState: 'tooLate', menu: null },
      { id: 2, date: '2026-11-03', label: 'Lunch', startTime: '11:30', endTime: '13:00', past: false,
        bookingState: 'bookable', menu: null },
    ]);

    renderMeals('/meals?week=2026-11-02');

    const link = await screen.findByRole('link', { name: 'Check availability: Lunch, Tue 3 Nov' });
    expect(link).toHaveAttribute('href', '/availability?date=2026-11-03&slotId=2');
    expect(screen.getAllByRole('link', { name: /Check availability:/ })).toHaveLength(1);
    expect(screen.queryByText('Bookings close 2 hours before the meal')).not.toBeInTheDocument();
  });

  it('normalizes a non-Monday week and navigates to previous, next and current weeks', async () => {
    renderMeals('/meals?week=2026-11-04&source=test');

    await waitFor(() => {
      expect(mealsApi.listMeals).toHaveBeenLastCalledWith('2026-11-02', '2026-11-08');
      expect(screen.getByTestId('location-search')).toHaveTextContent('?week=2026-11-02&source=test');
    });
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => expect(mealsApi.listMeals).toHaveBeenLastCalledWith('2026-11-09', '2026-11-15'));
    expect(screen.getByRole('button', { name: 'Today' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    await waitFor(() => expect(mealsApi.listMeals).toHaveBeenLastCalledWith('2026-11-02', '2026-11-08'));

    await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => expect(mealsApi.listMeals).toHaveBeenLastCalledWith('2026-11-09', '2026-11-15'));
    await userEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(mealsApi.listMeals).toHaveBeenLastCalledWith('2026-11-02', '2026-11-08'));
  });

  it('shows an error and repairs an invalid calendar week in the URL', async () => {
    vi.mocked(mealsApi.listMeals).mockRejectedValue(new Error('Meals are unavailable.'));
    renderMeals('/meals?week=2026-02-31');

    expect(await screen.findByRole('alert')).toHaveTextContent('Meals are unavailable.');
    await waitFor(() =>
      expect(screen.getByTestId('location-search')).toHaveTextContent('?week=2026-11-02'),
    );
    expect(screen.queryByText('No meals this week.')).not.toBeInTheDocument();
  });

  it('shows the empty state and normalizes a missing week query', async () => {
    renderMeals();

    expect(await screen.findByText('No meals this week.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('location-search')).toHaveTextContent('?week=2026-11-02'),
    );
    expect(mealsApi.listMeals).toHaveBeenCalledWith('2026-11-02', '2026-11-08');
  });

  it('keeps the loading state and ignores a response for the previous week', async () => {
    const currentWeek = deferred();
    const nextWeek = deferred();
    vi.mocked(mealsApi.listMeals).mockImplementation((from) =>
      from === '2026-11-02' ? currentWeek.promise : nextWeek.promise,
    );
    renderMeals();

    expect(screen.getByText('Loading…')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => expect(mealsApi.listMeals).toHaveBeenLastCalledWith('2026-11-09', '2026-11-15'));

    await act(async () => {
      nextWeek.resolve([
        {
          id: 5,
          date: '2026-11-10',
          label: 'Breakfast',
          startTime: '08:00',
          endTime: '09:00',
          past: false,
          bookingState: 'bookable',
          menu: null,
        },
      ]);
    });
    expect(await screen.findByRole('heading', { level: 2, name: 'Tue 10 Nov' })).toBeInTheDocument();

    await act(async () => currentWeek.resolve([]));
    expect(screen.queryByText('No meals this week.')).not.toBeInTheDocument();
    expect(screen.getByText('Breakfast')).toBeInTheDocument();
  });
});
