// MH-20 FT1 – unit tests of the My hikes page (MH-20 FE2), from MH-20, docs/openapi.yaml (listMyHikes, Hike 0.3.1)
// and the review of PR #98. Behaviour only – roles, labels, visible text – never markup or classes.
//
//  H1  routes.myHikes ('/my-hikes'), hikers only: <h1> "My hikes", title "My hikes – Mountain Hut", navbar link.
//  H2  The hikes of listMyHikes() in sections, each with an <h2>: "Upcoming" (planned), "In progress",
//      "Completed"; a section without hikes is not shown.
//  H3  Each hike shows destination, route, the passage points when given, and departure → expected return:
//      "Wed 4 Nov 2026, 08:30 – 12:00" on the same day, "Tue 3 Nov 2026, 07:00 → Wed 4 Nov 2026, 15:00" over more days.
//      A completed hike says "Completed", a cancelled one (cancelled: true) "Cancelled".
//  H4  No hikes → only "You have no hikes yet" and one link "Register a hike" (routes.registerHike), no section.
//  H5  A load error → role=alert with the server message.
//  H6  Coming from the form (state { hikeRegistered, hike }): role=status "Hike registered: <destination>, <times>",
//      with the focus on it; the new hike says "Registered". Closing it moves the focus to the <h1>.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as hikesApi from '../../../src/api/hikes.js';
import RequireRole from '../../../src/auth/RequireRole.jsx';
import PageLayout from '../../../src/components/PageLayout.jsx';
import MyHikesPage from '../../../src/pages/hiker/MyHikesPage.jsx';
import { routes } from '../../../src/routes.js';
import { CANCELLED, COMPLETED, hike, IN_PROGRESS, NOW } from '../../helpers/hikes.js';
import { findNavLink } from '../../helpers/navbar.js';
import { renderPage } from '../../helpers/renderPage.jsx';
import { employee, hiker } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/hikes.js', () => ({ registerHike: vi.fn(), listMyHikes: vi.fn() }));

const PLANNED = hike();

/** My hikes behind the hikers' guard, as in App.jsx; `state` is the navigation state of the form. */
function renderMyHikes(state) {
  return renderPage(<MyHikesPage />, {
    path: routes.myHikes,
    url: state ? { pathname: routes.myHikes, state } : routes.myHikes,
    guard: <RequireRole roles={['hiker']} />,
  });
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'My hikes' });
const sectionNames = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);
const card = (destination) =>
  screen.getAllByRole('listitem').find((li) => within(li).queryByRole('heading', { name: destination }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(authApi.me).mockResolvedValue(hiker);
  vi.mocked(hikesApi.listMyHikes).mockResolvedValue([IN_PROGRESS, PLANNED, COMPLETED, CANCELLED]);
});
afterEach(() => vi.useRealTimers());

describe('MyHikesPage', () => {
  it('H1: has its heading and title, and a hiker reaches it from the navbar', async () => {
    renderPage(<MyHikesPage />, { path: routes.myHikes, layout: <PageLayout /> });

    expect(await heading()).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('My hikes – Mountain Hut'));
    // In the navbar's dropdown, marked as the current page.
    const link = await findNavLink('My hikes');
    expect(link).toHaveAttribute('href', '/my-hikes');
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('H1: is for hikers only (staff get "Page not available")', async () => {
    vi.mocked(authApi.me).mockResolvedValue(employee);
    renderMyHikes();

    expect(await screen.findByText(/Page not available/)).toBeInTheDocument();
    expect(hikesApi.listMyHikes).not.toHaveBeenCalled();
  });

  it('H2: puts each hike in its section: Upcoming, In progress, Completed', async () => {
    renderMyHikes();
    await screen.findByRole('heading', { name: 'Lago Bianco' });

    expect(sectionNames()).toEqual(['Upcoming', 'In progress', 'Completed']);
    const section = (name) => screen.getByRole('region', { name });
    expect(within(section('Upcoming')).getByRole('heading', { name: 'Lago Bianco' })).toBeInTheDocument();
    expect(within(section('In progress')).getByRole('heading', { name: "Punta dell'Aquila" })).toBeInTheDocument();
    const completed = within(section('Completed')).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(completed).toEqual(['Alpe Fontana', 'Belvedere delle Marmotte']);
  });

  it('H2: shows only the sections that have hikes', async () => {
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue([PLANNED]);
    renderMyHikes();
    await screen.findByRole('heading', { name: 'Lago Bianco' });

    expect(sectionNames()).toEqual(['Upcoming']);
    expect(screen.queryByText(/No .* hikes/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Register a hike' })).not.toBeInTheDocument();
  });

  it('H2: with nothing planned, has no "Upcoming" section', async () => {
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue([IN_PROGRESS, COMPLETED]);
    renderMyHikes();
    await screen.findByRole('heading', { name: 'Alpe Fontana' });

    expect(sectionNames()).toEqual(['In progress', 'Completed']);
  });

  it('H3: shows route, passage points and the times, with the return date when it is another day', async () => {
    renderMyHikes();

    const planned = await screen.findByRole('heading', { name: 'Lago Bianco' });
    const plannedCard = card('Lago Bianco');
    expect(planned).toBeInTheDocument();
    expect(plannedCard).toHaveTextContent('Walk down from the hut to the lake and return by the same way.');
    expect(plannedCard).toHaveTextContent('Wed 4 Nov 2026, 08:30 – 12:00');

    const twoDays = card("Punta dell'Aquila");
    expect(twoDays).toHaveTextContent('Belvedere delle Marmotte'); // passage points
    expect(twoDays).toHaveTextContent('Tue 3 Nov 2026, 07:00 → Wed 4 Nov 2026, 15:00');
  });

  it('H3: marks a completed hike "Completed" and a cancelled one "Cancelled"', async () => {
    renderMyHikes();
    await screen.findByRole('heading', { name: 'Alpe Fontana' });

    expect(card('Alpe Fontana')).toHaveTextContent('Completed');
    expect(card('Alpe Fontana')).not.toHaveTextContent('Cancelled');
    expect(card('Belvedere delle Marmotte')).toHaveTextContent('Cancelled');
    expect(card('Belvedere delle Marmotte')).not.toHaveTextContent('Completed');
    expect(card('Lago Bianco')).not.toHaveTextContent(/Completed|Cancelled|Registered/);
  });

  it('H4: with no hikes, only "You have no hikes yet" and one link to register a hike', async () => {
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue([]);
    renderMyHikes();

    expect(await screen.findByText('You have no hikes yet')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Register a hike' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Register a hike' })).toHaveAttribute('href', '/hikes/register');
    expect(sectionNames()).toEqual([]);
  });

  it('H5: shows a load error as an alert', async () => {
    vi.mocked(hikesApi.listMyHikes).mockRejectedValue(new ApiError(0, 'Cannot reach the server.'));
    renderMyHikes();

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    expect(sectionNames()).toEqual([]);
  });

  it('H5: shows a loading message until the hikes arrive, and ignores an answer after leaving the page', async () => {
    let answer;
    vi.mocked(hikesApi.listMyHikes).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { unmount } = renderMyHikes();

    await heading(); // past the login check of the guard
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    unmount();
    await act(async () => answer([PLANNED])); // no update on an unmounted page
  });

  it('H6: after a registration says which hike, focuses the message and marks the new hike', async () => {
    renderMyHikes({ hikeRegistered: true, hike: PLANNED });
    await screen.findByRole('heading', { name: 'Lago Bianco' });

    const message = screen.getAllByRole('status').find((el) => el.textContent.includes('Hike registered'));
    expect(message).toHaveTextContent('Hike registered: Lago Bianco, Wed 4 Nov 2026, 08:30 – 12:00');
    await waitFor(() => expect(message).toHaveFocus());
    expect(card('Lago Bianco')).toHaveTextContent('Registered');
    expect(card("Punta dell'Aquila")).not.toHaveTextContent('Registered');
  });

  it('H6: closing the message moves the focus to the heading', async () => {
    renderMyHikes({ hikeRegistered: true, hike: PLANNED });
    await screen.findByRole('heading', { name: 'Lago Bianco' });

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText(/Hike registered/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'My hikes' })).toHaveFocus());
  });

  it('H6: without the hike in the state, says only "Hike registered successfully."', async () => {
    renderMyHikes({ hikeRegistered: true });
    await screen.findByRole('heading', { name: 'Lago Bianco' });

    expect(screen.getByText('Hike registered successfully.')).toBeInTheDocument();
    expect(screen.queryByText('Registered')).not.toBeInTheDocument();
  });
});
