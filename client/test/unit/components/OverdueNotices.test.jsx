// MH-24 FT1 – unit tests of the staff popups "Hiker overdue" and "Hiker back safely" (MH-24 FE1), written from the
// story and its clarification (the popup to the staff when the emergency is solved), mockup UI-7, the MH-24 cards and
// openapi.yaml 0.4.1 (GET /api/staff/hikes/overdue → ActiveHike[] with `overdue`). Rendered in the layout, as the
// app shows them; behaviour only: roles, labels, visible text and focus.
//
//  P1  Only the staff (employee, warden) read /overdue and get popups: a guest or a hiker never.
//  P2  The list is read when the layout opens, then every minute.
//  P3  "Hiker overdue" (alertdialog): who, party size when more than one, hours late, expected return and
//      destination; "The warden has been emailed." once the warden was emailed at the current level.
//      Several hikes: "2 hikers overdue", in the order of the server.
//  P4  "Open Active hikes" (the focused button) goes to /staff/hikes; "Dismiss" and Escape close it. Both hide the
//      hikes until their level grows (3, 4, 5, 6 h); hikes dismissed before are counted: "1 other hiker still
//      overdue: see Active hikes." The focus goes back where it was.
//  P5  "Hiker back safely": an overdue hike the warden was emailed about that leaves the list (its hiker confirmed
//      the safe arrival), once, with "OK"; before the overdue ones. Not for a hike nobody was alerted about.
//  P6  A failed read changes nothing; an older answer arriving after a newer one is ignored.
//  P7  A reload keeps the dismissals and the returns not seen yet; another staff member, or the same one after
//      logging out, sees every alert again. The hiker's contacts are not kept in the browser. Without storage the
//      popups still work.
// The page Active hikes follows these reads: test/unit/pages/ActiveHikesPage.test.jsx. Real server: e2e/overdue*.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as staffApi from '../../../src/api/staff.js';
import PageLayout from '../../../src/components/PageLayout.jsx';
import { renderPage } from '../../helpers/renderPage.jsx';
import { employee, hiker, warden } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/staff.js', () => ({
  searchHikers: vi.fn(),
  createStaffBooking: vi.fn(),
  listActiveHikes: vi.fn(),
  listOverdueHikes: vi.fn(),
}));

const MINUTE = 60_000;

// An overdue ActiveHike as the server sends it (openapi.yaml); level = hours late, at most 6; emailed at its level.
function overdueHike(id, { hoursLate = 2, emailed = Math.min(hoursLate, 6), ...fields } = {}, hikerFields = {}) {
  return {
    id,
    destination: 'Monviso summit',
    route: 'normal route from Rifugio Quintino Sella',
    passagePoints: null,
    departureAt: '2026-11-02T04:00',
    expectedReturnAt: '2026-11-02T08:00',
    partySize: 3,
    partyMembers: [],
    state: 'inProgress',
    cancelled: false,
    completedAt: null,
    createdAt: '2026-11-01T20:00:00.000Z',
    overdue: { hoursLate, level: Math.min(hoursLate, 6), lastEmailedLevel: emailed },
    ...fields,
    hiker: {
      id: 100 + id,
      firstName: 'Luca',
      lastName: 'Verdi',
      email: 'luca.verdi@example.com',
      phone: '+39 333 123 4567',
      notes: 'Asthma, carries an inhaler',
      emergencyContact: 'Maria Verdi, +39 333 765 4321',
      ...hikerFields,
    },
  };
}
const luca = (over) => overdueHike(11, over);
const anna = (over) =>
  overdueHike(
    13,
    { destination: 'Rifugio Vallanta', expectedReturnAt: '2026-11-02T07:00', partySize: 1, ...over },
    { firstName: 'Anna', lastName: 'Bianchi', email: 'anna.bianchi@example.com' },
  );

function renderLayout(user = employee) {
  vi.mocked(authApi.me).mockResolvedValue(user);
  return renderPage(<button type="button">Page action</button>, {
    path: '/staff/slots',
    layout: <PageLayout />,
  });
}

/** The answers of the next reads of /overdue, in order (the last one stays). */
function reads(...lists) {
  vi.mocked(staffApi.listOverdueHikes).mockReset();
  for (const list of lists) {
    if (list instanceof Error) vi.mocked(staffApi.listOverdueHikes).mockRejectedValueOnce(list);
    else vi.mocked(staffApi.listOverdueHikes).mockResolvedValueOnce(list);
  }
  vi.mocked(staffApi.listOverdueHikes).mockResolvedValue(lists.at(-1) instanceof Error ? [] : lists.at(-1));
}

/** One minute later: the next read, and its answer applied. */
async function nextMinute() {
  // The first read starts after the layout is shown: wait for it, or this minute would only start that one.
  await waitFor(() => expect(staffApi.listOverdueHikes).toHaveBeenCalled());
  const before = vi.mocked(staffApi.listOverdueHikes).mock.calls.length;
  await act(async () => vi.advanceTimersByTime(MINUTE));
  expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(before + 1);
  await act(async () => {}); // the answer
}

const dialog = (name) => screen.findByRole('alertdialog', { name });
const noDialog = () => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
const items = (element) => within(element).getAllByRole('listitem').map((item) => item.textContent.trim());
const button = (element, name) => within(element).getByRole('button', { name });

async function closeWith(element, name) {
  await userEvent.click(button(element, name));
  await waitFor(noDialog);
}

/** A promise and the functions that settle it, to keep a read waiting. */
function pending() {
  let resolve;
  const promise = new Promise((ok) => {
    resolve = ok;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  // Fake timers moving with the real time: waitFor keeps working, and a test can jump one minute ahead.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 10, 2, 10, 7));
  vi.mocked(authApi.logout).mockResolvedValue(undefined);
  reads([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Overdue popups – who gets them (P1, P2)', () => {
  it.each([
    ['employee', employee],
    ['warden', warden],
  ])('the %s reads /overdue when the layout opens, then once a minute', async (_role, user) => {
    reads([luca()]);
    renderLayout(user);
    await dialog('Hiker overdue');
    expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(1);

    // (The fake clock also moves with the real time: half a minute is a safe "not yet".)
    await act(async () => vi.advanceTimersByTime(MINUTE / 2));
    expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTime(MINUTE / 2));
    expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(2);
    await act(async () => vi.advanceTimersByTime(MINUTE));
    expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['a guest', null],
    ['a hiker', hiker],
  ])('%s never reads /overdue and gets no popup', async (_who, user) => {
    vi.mocked(authApi.me).mockImplementation(async () => {
      if (!user) throw new ApiError(401, 'Not logged in');
      return user;
    });
    renderPage(<p>Page content</p>, { path: '/', layout: <PageLayout /> });
    await screen.findByText('Page content');
    await act(async () => vi.advanceTimersByTime(2 * MINUTE));

    expect(staffApi.listOverdueHikes).not.toHaveBeenCalled();
    noDialog();
  });

  it('shows nothing while nobody is overdue', async () => {
    renderLayout();
    await waitFor(() => expect(staffApi.listOverdueHikes).toHaveBeenCalled());
    await nextMinute();
    noDialog();
  });
});

describe('Overdue popups – "Hiker overdue" (P3)', () => {
  it('says who, the party, how late, when they were expected and where they went', async () => {
    reads([luca()]);
    renderLayout();
    const popup = await dialog('Hiker overdue');

    expect(items(popup)).toHaveLength(1);
    expect(popup).toHaveTextContent(
      'Luca Verdi (party of 3) has not confirmed the safe arrival: 2 hours late (expected back Mon 2 Nov 2026, ' +
        '08:00, Monviso summit).',
    );
    expect(popup).toHaveTextContent('The warden has been emailed.');
    // The hiker's contacts are on Active hikes, not in the popup.
    expect(popup).not.toHaveTextContent('+39 333 123 4567');
  });

  it('says no party for a hiker alone or when the party size was not given', async () => {
    reads([anna(), luca({ partySize: null, hoursLate: 3 })]);
    renderLayout();
    const popup = await dialog('2 hikers overdue');

    const [first, second] = items(popup);
    expect(first).toMatch(/^Anna Bianchi has not confirmed/);
    expect(second).toMatch(/^Luca Verdi has not confirmed the safe arrival: 3 hours late/);
    expect(popup).not.toHaveTextContent(/party|null|undefined/);
  });

  it('says the warden was emailed only once it happened at the current level', async () => {
    reads([luca({ hoursLate: 3, emailed: 2 })], [luca({ hoursLate: 3, emailed: null })]);
    renderLayout();
    let popup = await dialog('Hiker overdue');
    expect(popup).toHaveTextContent('3 hours late');
    expect(popup).not.toHaveTextContent('warden');

    await nextMinute();
    popup = await dialog('Hiker overdue');
    expect(popup).not.toHaveTextContent('warden');
  });

  it('lists several overdue hikes in the order of the server, with their number in the title', async () => {
    reads([luca({ hoursLate: 5 }), anna({ hoursLate: 2, emailed: null })]);
    renderLayout();
    const popup = await dialog('2 hikers overdue');

    const [first, second] = items(popup);
    expect(first).toContain('Luca Verdi (party of 3) has not confirmed the safe arrival: 5 hours late');
    expect(first).toContain('The warden has been emailed.');
    expect(second).toContain('Anna Bianchi has not confirmed the safe arrival: 2 hours late');
    expect(second).not.toContain('warden');
  });
});

describe('Overdue popups – Open Active hikes, Dismiss (P4)', () => {
  it('is an alert dialog with "Open Active hikes" focused, which opens Active hikes', async () => {
    reads([luca()]);
    renderLayout();
    const popup = await dialog('Hiker overdue');

    expect(popup).toHaveAccessibleDescription(/Luca Verdi \(party of 3\) has not confirmed the safe arrival/);
    await waitFor(() => expect(button(popup, 'Open Active hikes')).toHaveFocus());
    await closeWith(popup, 'Open Active hikes');
    expect(screen.getByText('Landed on /staff/hikes')).toBeInTheDocument();

    // Opening Active hikes hides the hike too, until its level grows.
    await nextMinute();
    noDialog();
  });

  it.each([
    ['"Dismiss"', (popup) => userEvent.click(button(popup, 'Dismiss'))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
  ])('%s hides the hike until its level grows, then it is shown again', async (_how, close) => {
    reads([luca()], [luca()], [luca({ hoursLate: 3 })]);
    renderLayout();
    await close(await dialog('Hiker overdue'));
    await waitFor(noDialog);
    expect(screen.getByRole('button', { name: 'Page action' })).toBeInTheDocument(); // still on the same page

    await nextMinute(); // same level: still hidden
    noDialog();

    await nextMinute(); // 3 hours late: shown again
    expect(await dialog('Hiker overdue')).toHaveTextContent('3 hours late');
  });

  it('gives the focus back where it was when it closes', async () => {
    reads([], [luca()]);
    renderLayout();
    const pageButton = await screen.findByRole('button', { name: 'Page action' });
    pageButton.focus();

    await nextMinute();
    const popup = await dialog('Hiker overdue');
    await waitFor(() => expect(button(popup, 'Open Active hikes')).toHaveFocus());
    await closeWith(popup, 'Dismiss');
    expect(pageButton).toHaveFocus();
  });

  it('shows only the new overdue hike and counts the dismissed ones still overdue', async () => {
    reads([luca()], [luca(), anna()]);
    renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');

    await nextMinute();
    const popup = await dialog('Hiker overdue');
    expect(items(popup)).toEqual([expect.stringMatching(/^Anna Bianchi has not confirmed/)]);
    expect(popup).toHaveTextContent('1 other hiker still overdue: see Active hikes.');

    // The link opens Active hikes and hides Anna too.
    await userEvent.click(within(popup).getByRole('link', { name: 'Active hikes' }));
    await waitFor(noDialog);
    expect(screen.getByText('Landed on /staff/hikes')).toBeInTheDocument();
    await nextMinute();
    noDialog();
  });

  it('says "2 other hikers" when two dismissed hikes are still overdue', async () => {
    const marco = overdueHike(14, { destination: 'Lago Fiorenza' }, { firstName: 'Marco', lastName: 'Rossi' });
    reads([luca(), anna()], [luca(), anna(), marco]);
    renderLayout();
    await closeWith(await dialog('2 hikers overdue'), 'Dismiss');

    await nextMinute();
    expect(await dialog('Hiker overdue')).toHaveTextContent('2 other hikers still overdue: see Active hikes.');
  });
});

describe('Overdue popups – "Hiker back safely" (P5)', () => {
  it('tells once that an overdue hiker the warden was emailed about is back, with "OK" focused', async () => {
    reads([luca()], []);
    renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');

    await nextMinute();
    const popup = await dialog('Hiker back safely');
    expect(popup).toHaveTextContent(
      'Luca Verdi has confirmed the safe arrival (Monviso summit, expected back Mon 2 Nov 2026, 08:00). ' +
        'The alerts have stopped.',
    );
    await waitFor(() => expect(button(popup, 'OK')).toHaveFocus());
    await closeWith(popup, 'OK');

    await nextMinute();
    noDialog();
  });

  it('adds a second return to the popup not acknowledged yet: "2 hikers back safely", each once', async () => {
    reads([luca(), anna()], [anna()], []);
    renderLayout();
    await closeWith(await dialog('2 hikers overdue'), 'Dismiss');

    await nextMinute();
    await dialog('Hiker back safely'); // Luca; not acknowledged
    await nextMinute();
    const popup = await dialog('2 hikers back safely');
    expect(items(popup).map((text) => text.split(' has ')[0])).toEqual(['Luca Verdi', 'Anna Bianchi']);
  });

    it('replaces the overdue popup still open when the hiker comes back', async () => {
    reads([luca()], []);
    renderLayout();
    await dialog('Hiker overdue');

    await nextMinute();
    expect(await dialog('Hiker back safely')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: 'Hiker overdue' })).not.toBeInTheDocument();
  });

  it('says nothing for a hike that leaves the list when nobody was alerted', async () => {
    reads([luca({ emailed: null })], []);
    renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');

    await nextMinute();
    noDialog();
  });

  it('shows the returns first, then the new overdue hikes', async () => {
    const marco = overdueHike(14, { destination: 'Lago Fiorenza' }, { firstName: 'Marco', lastName: 'Rossi' });
    reads([luca(), marco], [anna()]);
    renderLayout();
    await closeWith(await dialog('2 hikers overdue'), 'Dismiss');

    await nextMinute();
    const back = await dialog('2 hikers back safely');
    expect(items(back).map((text) => text.split(' has ')[0])).toEqual(['Luca Verdi', 'Marco Rossi']);
    await userEvent.click(button(back, 'OK'));

    expect(items(await dialog('Hiker overdue'))).toEqual([expect.stringMatching(/^Anna Bianchi/)]);
  });
});

describe('Overdue popups – failed and late reads (P6)', () => {
  it('a failed read changes nothing: no "back safely", the hike stays dismissed', async () => {
    reads([luca()], new ApiError(0, 'Cannot reach the server.'), [luca()], []);
    renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');

    await nextMinute(); // fails
    noDialog();
    await nextMinute(); // Luca still overdue, still dismissed
    noDialog();
    await nextMinute(); // back
    expect(await dialog('Hiker back safely')).toBeInTheDocument();
  });

  it('ignores an older answer arriving after a newer one: the return is not undone nor shown twice', async () => {
    const slow = pending();
    vi.mocked(staffApi.listOverdueHikes)
      .mockReset()
      .mockResolvedValueOnce([luca()])
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValue([]);
    renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');

    await act(async () => vi.advanceTimersByTime(MINUTE)); // the slow read
    await nextMinute(); // the newer read: Luca is back
    await closeWith(await dialog('Hiker back safely'), 'OK');

    await act(async () => slow.resolve([luca({ hoursLate: 3 })])); // the old answer, late
    noDialog();
    await nextMinute();
    noDialog();
  });

  it('drops an answer that arrives after logging out', async () => {
    const slow = pending();
    vi.mocked(staffApi.listOverdueHikes).mockReset().mockResolvedValueOnce([]).mockReturnValueOnce(slow.promise);
    renderLayout();
    await waitFor(() => expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(1));
    await act(async () => vi.advanceTimersByTime(MINUTE));

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    await act(async () => slow.resolve([luca()]));
    noDialog();
    await act(async () => vi.advanceTimersByTime(2 * MINUTE));
    expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(2);
  });
});

describe('Overdue popups – kept in the browser (P7)', () => {
  it('a reload keeps the dismissals', async () => {
    reads([luca()]);
    const first = renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');
    first.unmount();

    renderLayout();
    await waitFor(() => expect(staffApi.listOverdueHikes).toHaveBeenCalledTimes(2));
    await act(async () => {});
    noDialog();
  });

  it('a reload keeps a return not acknowledged yet, and shows it once', async () => {
    reads([luca()], []);
    const first = renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');
    await nextMinute();
    await dialog('Hiker back safely');
    first.unmount();

    renderLayout();
    await closeWith(await dialog('Hiker back safely'), 'OK');
    await nextMinute();
    noDialog();
  });

  it('another staff member on the same computer sees every alert', async () => {
    reads([luca()]);
    const first = renderLayout(employee);
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');
    first.unmount();

    renderLayout(warden);
    expect(await dialog('Hiker overdue')).toBeInTheDocument();
  });

  it('after logging out, the same staff member sees every alert again', async () => {
    reads([luca()]);
    const first = renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(authApi.logout).toHaveBeenCalled());
    await screen.findByRole('link', { name: 'Log in' });
    first.unmount();

    renderLayout();
    expect(await dialog('Hiker overdue')).toBeInTheDocument();
  });

  it('keeps no contact of the hiker in the browser', async () => {
    reads([luca()]);
    renderLayout();
    await dialog('Hiker overdue');

    const kept = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.getItem(sessionStorage.key(i)));
    expect(kept.join('\n')).toContain('Luca');
    for (const contact of ['+39 333 123 4567', 'luca.verdi@example.com', 'Maria Verdi', 'Asthma']) {
      expect(kept.join('\n')).not.toContain(contact);
    }
  });

  it('works without browser storage (blocked): the popups and Dismiss still work', async () => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      });
    }
    reads([luca()], [luca()], []);
    renderLayout();
    await closeWith(await dialog('Hiker overdue'), 'Dismiss');
    await nextMinute();
    noDialog();
    await nextMinute();
    await closeWith(await dialog('Hiker back safely'), 'OK');

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByRole('link', { name: 'Log in' });
  });
});
