// MH-22 FT1 – unit tests of completing a hike in My hikes (MyHikesPage + CompleteHikeDialog + ConfirmDialog +
// RefreshControl, MH-22 FE1 #111). Written from MH-22 and its clarification (a planned hike can be completed, and
// for the PO that means cancelled, issue #53), the contract (POST /api/hikes/{id}/complete → 200 Hike with
// `cancelled` | 404 | 409 "The hike is already completed") and the page of #111.
// Behaviour only: roles, labels, visible text and focus, never markup or classes.
//
//  C1  "I'm back safely" on every hike in progress (also after its expected return), "Mark as completed" on every
//      planned one, nothing on completed or cancelled ones; each button says which hike it is for.
//  C2  Before the dialog opens the list is read again; meanwhile the button says "Checking…" and is disabled.
//  C3  In progress: dialog "Confirm your safe arrival?" with destination and times; "Not yet" has the focus,
//      "Yes, I'm back" confirms.
//  C4  Planned: dialog "Mark this hike as completed?" that warns it will be marked as cancelled; "Keep it" has the
//      focus, "Yes, mark as completed" confirms.
//  C5  "Not yet" / "Keep it", Escape and the close button send nothing and change nothing; the focus goes back to
//      the hike's button.
//  C6  Confirm → completeHike(id); while saving ("Saving…") nothing closes the dialog. Then the hike moves to
//      "Completed" with the label of the server's answer ("Completed" or "Cancelled") and no button, and a message
//      with the focus says what happened, also from the answer ("Safe arrival confirmed: …" / "Hike cancelled: …").
//      Closing the message moves the focus to the heading.
//  C7  409 / 404: the dialog closes, the list is read again and the server's message is shown (alert, focused).
//      Any other error stays in the dialog (focused) and can be tried again.
//  C8  The hike changed while the page was open (found in another state when read again): no dialog, an
//      information message says why and the list shows the new state.
//  C9  The read before the dialog fails: no dialog, the list stays, the error above it gets the focus.
//  C10 One message at a time: a completion replaces "Hike registered"; the "Registered" mark ends once that hike
//      is completed or has started.
//  C11 "Refresh": "Updated at HH:MM", "Refreshing…" (disabled), the list stays and is replaced, the focus goes back;
//      a failed refresh keeps the list with the error above it; after a failed first read it tries again. While
//      one read is going on, the other buttons start nothing.
// The real server is checked end to end in e2e/completeHike.spec.js.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as hikesApi from '../../../src/api/hikes.js';
import RequireRole from '../../../src/auth/RequireRole.jsx';
import MyHikesPage from '../../../src/pages/hiker/MyHikesPage.jsx';
import { routes } from '../../../src/routes.js';
import { CANCELLED, COMPLETED, hike, IN_PROGRESS, NOW } from '../../helpers/hikes.js';
import { renderPage } from '../../helpers/renderPage.jsx';
import { hiker } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/hikes.js', () => ({ registerHike: vi.fn(), listMyHikes: vi.fn(), completeHike: vi.fn() }));

// NOW (helpers/hikes.js) is Tue 3 Nov 2026, 10:00. PLANNED: Lago Bianco tomorrow 08:30 – 12:00. IN_PROGRESS:
// Punta dell'Aquila since 07:00, back tomorrow 15:00. LATE: in progress, expected back at 09:00 today.
const PLANNED = hike();
const LATE = hike({
  id: 16,
  destination: 'Rifugio Vallanta',
  departureAt: '2026-11-03T05:00',
  expectedReturnAt: '2026-11-03T09:00',
  state: 'inProgress',
});
const LIST = [PLANNED, IN_PROGRESS, LATE, COMPLETED, CANCELLED];
// What the server answers once they are completed (contract: state completed; cancelled from planned).
const PLANNED_CANCELLED = { ...PLANNED, state: 'completed', cancelled: true, completedAt: '2026-11-03T09:00:00.000Z' };
const IN_PROGRESS_BACK = { ...IN_PROGRESS, state: 'completed', completedAt: '2026-11-03T09:00:00.000Z' };
const replaced = (list, done) => list.map((h) => (h.id === done.id ? done : h));

function renderMyHikes(state) {
  return renderPage(<MyHikesPage />, {
    path: routes.myHikes,
    url: state ? { pathname: routes.myHikes, state } : routes.myHikes,
    guard: <RequireRole roles={['hiker']} />,
  });
}
const heading = () => screen.getByRole('heading', { level: 1, name: 'My hikes' });
/** The card of a hike, by destination, once the list is on screen. */
async function cardOf(destination) {
  await screen.findByRole('heading', { level: 3, name: destination });
  const hasHeading = (li) => within(li).queryByRole('heading', { level: 3, name: destination });
  return screen.getAllByRole('listitem').find(hasHeading);
}
/** The section ("Upcoming", "In progress", "Completed") the hike is in. */
function sectionOf(card) {
  const region = card.closest('section');
  return within(region).getByRole('heading', { level: 2 }).textContent.trim();
}
const backButton = async (destination) =>
  within(await cardOf(destination)).getByRole('button', { name: /^(I'm back safely|Checking…)$/ });
const markButton = async (destination) =>
  within(await cardOf(destination)).getByRole('button', { name: /^(Mark as completed|Checking…)$/ });
const dialog = () => screen.getByRole('dialog');
const refreshButton = () => screen.getByRole('button', { name: /^(Refresh|Refreshing…)$/ });
const message = (text) => screen.findByText(text, { exact: false });
function pending() {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

let user;
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  user = userEvent.setup();
  vi.mocked(authApi.me).mockResolvedValue(hiker);
  vi.mocked(hikesApi.listMyHikes).mockResolvedValue(LIST);
});
afterEach(() => vi.useRealTimers());

/** Opens the dialog of a hike: clicks its button and waits for the read again and the dialog. */
async function openDialog(button) {
  await user.click(button);
  return screen.findByRole('dialog');
}

describe('C1: which hikes can be completed', () => {
  it('"I\'m back safely" in progress (also late), "Mark as completed" planned, nothing completed', async () => {
    renderMyHikes();

    expect(within(await cardOf("Punta dell'Aquila")).getAllByRole('button').map((b) => b.textContent.trim())).toEqual([
      "I'm back safely",
    ]);
    expect(within(await cardOf('Rifugio Vallanta')).getByRole('button')).toHaveTextContent("I'm back safely");
    // A planned hike also has "Edit party" (MH-23).
    expect(within(await cardOf('Lago Bianco')).getAllByRole('button').map((b) => b.textContent.trim())).toEqual([
      'Edit party',
      'Mark as completed',
    ]);
    expect(within(await cardOf('Alpe Fontana')).queryByRole('button')).not.toBeInTheDocument();
    expect(within(await cardOf('Belvedere delle Marmotte')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('each button says which hike it is for', async () => {
    renderMyHikes();

    expect(await backButton("Punta dell'Aquila")).toHaveAccessibleDescription("Punta dell'Aquila");
    expect(await markButton('Lago Bianco')).toHaveAccessibleDescription('Lago Bianco');
  });
});

describe('C2–C5: it reads the list again, asks first, and "Not yet" / "Keep it" change nothing', () => {
  it('C2 reads the list again before the dialog opens; meanwhile "Checking…", disabled', async () => {
    renderMyHikes();
    const button = await backButton("Punta dell'Aquila");
    const check = pending();
    vi.mocked(hikesApi.listMyHikes).mockReturnValueOnce(check.promise);

    await user.click(button);

    expect(button).toHaveTextContent('Checking…');
    expect(button).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(async () => check.resolve(LIST));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(hikesApi.listMyHikes).toHaveBeenCalledTimes(2);
  });

  it('C3 in progress: "Confirm your safe arrival?" with the hike, the focus on "Not yet"', async () => {
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));

    expect(box).toHaveAccessibleName('Confirm your safe arrival?');
    expect(box).toHaveTextContent("Punta dell'Aquila");
    expect(box).toHaveTextContent('Tue 3 Nov 2026, 07:00 → Wed 4 Nov 2026, 15:00');
    expect(box).toHaveTextContent('The hut will know you are back');
    expect(within(box).getByRole('button', { name: 'Yes, I\'m back' })).toBeEnabled();
    await waitFor(() => expect(within(box).getByRole('button', { name: 'Not yet' })).toHaveFocus());
  });

  it('C4 planned: "Mark this hike as completed?" warns it will be cancelled, the focus on "Keep it"', async () => {
    renderMyHikes();
    const box = await openDialog(await markButton('Lago Bianco'));

    expect(box).toHaveAccessibleName('Mark this hike as completed?');
    expect(box).toHaveTextContent('Lago Bianco');
    expect(box).toHaveTextContent('Wed 4 Nov 2026, 08:30 – 12:00');
    expect(box).toHaveTextContent('This hike has not started yet, so it will be marked as cancelled.');
    expect(within(box).getByRole('button', { name: 'Yes, mark as completed' })).toBeEnabled();
    await waitFor(() => expect(within(box).getByRole('button', { name: 'Keep it' })).toHaveFocus());
  });

  it.each([
    ['"Not yet"', (box) => user.click(within(box).getByRole('button', { name: 'Not yet' }))],
    ['Escape', () => user.keyboard('{Escape}')],
    ['the close button', (box) => user.click(within(box).getByRole('button', { name: 'Close' }))],
  ])('C5 %s closes it without sending; the focus goes back to the hike\'s button', async (_how, close) => {
    renderMyHikes();
    const button = await backButton("Punta dell'Aquila");
    const box = await openDialog(button);

    await close(box);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(hikesApi.completeHike).not.toHaveBeenCalled();
    expect(sectionOf(await cardOf("Punta dell'Aquila"))).toBe('In progress');
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('C5 "Keep it" on a planned hike changes nothing either', async () => {
    renderMyHikes();
    const button = await markButton('Lago Bianco');
    const box = await openDialog(button);

    await user.click(within(box).getByRole('button', { name: 'Keep it' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(hikesApi.completeHike).not.toHaveBeenCalled();
    expect(sectionOf(await cardOf('Lago Bianco'))).toBe('Upcoming');
    await waitFor(() => expect(button).toHaveFocus());
  });
});

describe('C5: the focus when the hike\'s button is gone', () => {
  // The dialog covers the page in a browser; here "Refresh" is pressed behind it so the hike disappears meanwhile.
  it('closing the dialog moves the focus to the heading when the hike is no longer on the page', async () => {
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue(LIST.filter((h) => h.id !== IN_PROGRESS.id));
    fireEvent.click(refreshButton());
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: "Punta dell'Aquila" })).toBeNull());

    await user.click(within(box).getByRole('button', { name: 'Not yet' }));

    await waitFor(() => expect(heading()).toHaveFocus());
    expect(hikesApi.completeHike).not.toHaveBeenCalled();
  });
});

describe('C6: completing a hike', () => {
  it('safe arrival: the hike moves to Completed, "Completed", no button; the message has the focus', async () => {
    vi.mocked(hikesApi.completeHike).mockResolvedValue(IN_PROGRESS_BACK);
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));

    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(hikesApi.completeHike).toHaveBeenCalledExactlyOnceWith(IN_PROGRESS.id);
    const card = await cardOf("Punta dell'Aquila");
    expect(sectionOf(card)).toBe('Completed');
    expect(card).toHaveTextContent('Completed');
    expect(card).not.toHaveTextContent('Cancelled');
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    const notice = await message("Safe arrival confirmed: Punta dell'Aquila. Welcome back!");
    expect(notice.closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(notice.closest('[role="status"]')).toHaveFocus());
  });

  it('planned: the hike moves to Completed as "Cancelled", and the message says "Hike cancelled"', async () => {
    vi.mocked(hikesApi.completeHike).mockResolvedValue(PLANNED_CANCELLED);
    renderMyHikes();
    const box = await openDialog(await markButton('Lago Bianco'));

    await user.click(within(box).getByRole('button', { name: 'Yes, mark as completed' }));

    expect(await message('Hike cancelled: Lago Bianco.')).toBeInTheDocument();
    const card = await cardOf('Lago Bianco');
    expect(sectionOf(card)).toBe('Completed');
    expect(card).toHaveTextContent('Cancelled');
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Upcoming' })).not.toBeInTheDocument();
  });

  it('shows what the server answers, not what was pressed (a planned hike that has just started)', async () => {
    vi.mocked(hikesApi.completeHike).mockResolvedValue({ ...PLANNED_CANCELLED, cancelled: false });
    renderMyHikes();
    const box = await openDialog(await markButton('Lago Bianco'));

    await user.click(within(box).getByRole('button', { name: 'Yes, mark as completed' }));

    expect(await message('Safe arrival confirmed: Lago Bianco. Welcome back!')).toBeInTheDocument();
    expect(await cardOf('Lago Bianco')).not.toHaveTextContent('Cancelled');
  });

  it('while saving: "Saving…", both buttons disabled, Escape does not close it', async () => {
    const saving = pending();
    vi.mocked(hikesApi.completeHike).mockReturnValue(saving.promise);
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));

    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));

    expect(within(box).getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(within(box).getByRole('button', { name: 'Not yet' })).toBeDisabled();
    expect(within(box).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(dialog()).toBeInTheDocument();
    await act(async () => saving.resolve(IN_PROGRESS_BACK));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(hikesApi.completeHike).toHaveBeenCalledTimes(1);
  });

  it('closing the message moves the focus to the heading', async () => {
    vi.mocked(hikesApi.completeHike).mockResolvedValue(IN_PROGRESS_BACK);
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));
    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));
    await message('Safe arrival confirmed');

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText(/Safe arrival confirmed/)).not.toBeInTheDocument();
    await waitFor(() => expect(heading()).toHaveFocus());
  });
});

describe('C7: refusals of the server', () => {
  it.each([
    [409, 'The hike is already completed'],
    [404, 'Hike not found'],
  ])('%i: the dialog closes, the list is read again, the message is shown with the focus', async (status, text) => {
    vi.mocked(hikesApi.completeHike).mockRejectedValue(new ApiError(status, text));
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));
    // Completed in another tab: the list read after the refusal has it in Completed.
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue(replaced(LIST, IN_PROGRESS_BACK));

    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(text);
    await waitFor(() => expect(alert).toHaveFocus());
    await waitFor(async () => expect(sectionOf(await cardOf("Punta dell'Aquila"))).toBe('Completed'));
    expect(hikesApi.listMyHikes).toHaveBeenCalledTimes(3); // first read, before the dialog, after the refusal
  });

  it('any other error stays in the dialog with the focus, and can be tried again', async () => {
    vi.mocked(hikesApi.completeHike)
      .mockRejectedValueOnce(new ApiError(0, 'The server cannot be reached'))
      .mockResolvedValueOnce(IN_PROGRESS_BACK);
    renderMyHikes();
    const box = await openDialog(await backButton("Punta dell'Aquila"));

    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));

    const error = await within(box).findByRole('alert');
    expect(error).toHaveTextContent('The server cannot be reached');
    await waitFor(() => expect(error).toHaveFocus());
    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));
    expect(await message('Safe arrival confirmed')).toBeInTheDocument();
    expect(hikesApi.completeHike).toHaveBeenCalledTimes(2);
  });
});

describe('C8–C9: the hike changed meanwhile, or the list cannot be read', () => {
  it.each([
    [
      'a planned hike that has started',
      () => markButton('Lago Bianco'),
      () => replaced(LIST, { ...PLANNED, state: 'inProgress' }),
      'Lago Bianco has already started: you can now confirm your safe arrival.',
    ],
    [
      'a hike completed in another tab',
      () => backButton("Punta dell'Aquila"),
      () => replaced(LIST, IN_PROGRESS_BACK),
      "Punta dell'Aquila is already completed.",
    ],
    [
      'a hike no longer in the list',
      () => backButton("Punta dell'Aquila"),
      () => LIST.filter((h) => h.id !== IN_PROGRESS.id),
      'This hike is no longer in your hikes.',
    ],
    [
      'a hike in another state',
      () => backButton("Punta dell'Aquila"),
      () => replaced(LIST, { ...IN_PROGRESS, state: 'planned' }),
      "Punta dell'Aquila has changed.",
    ],
  ])('C8 %s: no dialog, a message says why, the list is updated', async (_case, button, fresh, text) => {
    renderMyHikes();
    const target = await button();
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue(fresh());

    await user.click(target);

    const notice = await message(text);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hikesApi.completeHike).not.toHaveBeenCalled();
    await waitFor(() => expect(notice.closest('[role="status"]')).toHaveFocus());
  });

  it('C8 the started hike now offers "I\'m back safely" in "In progress"', async () => {
    renderMyHikes();
    const target = await markButton('Lago Bianco');
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue(replaced(LIST, { ...PLANNED, state: 'inProgress' }));

    await user.click(target);

    await message('Lago Bianco has already started');
    const card = await cardOf('Lago Bianco');
    expect(sectionOf(card)).toBe('In progress');
    expect(within(card).getByRole('button')).toHaveTextContent("I'm back safely");
  });

  it('C9 the read before the dialog fails: no dialog, the list stays, the error has the focus', async () => {
    renderMyHikes();
    const target = await backButton("Punta dell'Aquila");
    vi.mocked(hikesApi.listMyHikes).mockRejectedValueOnce(new ApiError(0, 'The server cannot be reached'));

    await user.click(target);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The server cannot be reached');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await cardOf("Punta dell'Aquila")).toBeInTheDocument();
    expect(await backButton("Punta dell'Aquila")).toBeEnabled();
  });
});

describe('C10: one message at a time, and the "Registered" mark', () => {
  it('completing the hike just registered replaces "Hike registered" and ends its mark', async () => {
    vi.mocked(hikesApi.completeHike).mockResolvedValue(PLANNED_CANCELLED);
    renderMyHikes({ hikeRegistered: true, hike: PLANNED });
    expect(await message('Hike registered: Lago Bianco')).toBeInTheDocument();
    expect(await cardOf('Lago Bianco')).toHaveTextContent('Registered');
    const box = await openDialog(await markButton('Lago Bianco'));

    await user.click(within(box).getByRole('button', { name: 'Yes, mark as completed' }));

    expect(await message('Hike cancelled: Lago Bianco.')).toBeInTheDocument();
    expect(screen.queryByText(/Hike registered/)).not.toBeInTheDocument();
    expect(await cardOf('Lago Bianco')).not.toHaveTextContent('Registered');
  });

  it('completing another hike keeps the mark of the one just registered', async () => {
    vi.mocked(hikesApi.completeHike).mockResolvedValue(IN_PROGRESS_BACK);
    renderMyHikes({ hikeRegistered: true, hike: PLANNED });
    await message('Hike registered: Lago Bianco');
    const box = await openDialog(await backButton("Punta dell'Aquila"));

    await user.click(within(box).getByRole('button', { name: "Yes, I'm back" }));

    expect(await message('Safe arrival confirmed')).toBeInTheDocument();
    expect(screen.queryByText(/Hike registered/)).not.toBeInTheDocument();
    expect(await cardOf('Lago Bianco')).toHaveTextContent('Registered');
  });

  it('the mark ends when a refresh finds the registered hike started', async () => {
    renderMyHikes({ hikeRegistered: true, hike: PLANNED });
    expect(await cardOf('Lago Bianco')).toHaveTextContent('Registered');
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue(replaced(LIST, { ...PLANNED, state: 'inProgress' }));

    await user.click(refreshButton());

    await waitFor(async () => expect(sectionOf(await cardOf('Lago Bianco'))).toBe('In progress'));
    expect(await cardOf('Lago Bianco')).not.toHaveTextContent('Registered');
  });
});

describe('C11: Refresh', () => {
  it('says when the list was read, reads it again keeping the old one, then the new list, time and focus', async () => {
    renderMyHikes();
    await cardOf("Punta dell'Aquila");
    expect(screen.getByText('Updated at 10:00')).toBeInTheDocument();
    const again = pending();
    vi.mocked(hikesApi.listMyHikes).mockReturnValueOnce(again.promise);
    vi.setSystemTime(new Date(2026, 10, 3, 10, 42));

    await user.click(refreshButton());

    expect(refreshButton()).toHaveTextContent('Refreshing…');
    expect(refreshButton()).toBeDisabled();
    expect(await cardOf("Punta dell'Aquila")).toBeInTheDocument();
    // A browser takes the focus away from a button once it is disabled (jsdom does not): move it away here.
    const elsewhere = document.body.appendChild(document.createElement('button'));
    act(() => elsewhere.focus());

    await act(async () => again.resolve(replaced(LIST, IN_PROGRESS_BACK)));

    await waitFor(async () => expect(sectionOf(await cardOf("Punta dell'Aquila"))).toBe('Completed'));
    expect(screen.getByText('Updated at 10:42')).toBeInTheDocument();
    await waitFor(() => expect(refreshButton()).toHaveFocus());
    elsewhere.remove();
  });

  it('a failed refresh keeps the list and the time, with the error above; the next one clears it', async () => {
    renderMyHikes();
    await cardOf("Punta dell'Aquila");
    vi.mocked(hikesApi.listMyHikes).mockRejectedValueOnce(new ApiError(0, 'The server cannot be reached'));

    await user.click(refreshButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('The server cannot be reached');
    expect(await cardOf("Punta dell'Aquila")).toBeInTheDocument();
    expect(screen.getByText('Updated at 10:00')).toBeInTheDocument();
    await waitFor(() => expect(refreshButton()).toBeEnabled());
    await user.click(refreshButton());
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('after a failed first read: "Refresh" with no time; it tries again; a new failure replaces it', async () => {
    vi.mocked(hikesApi.listMyHikes)
      .mockRejectedValueOnce(new ApiError(500, 'First failure'))
      .mockRejectedValueOnce(new ApiError(500, 'Second failure'));
    renderMyHikes();
    expect(await screen.findByRole('alert')).toHaveTextContent('First failure');
    expect(screen.queryByText(/Updated at/)).not.toBeInTheDocument();

    await user.click(refreshButton());
    expect(await screen.findByText('Second failure')).toBeInTheDocument();
    expect(screen.queryByText('First failure')).not.toBeInTheDocument();

    await user.click(refreshButton());
    expect(await cardOf("Punta dell'Aquila")).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('while refreshing, a hike button opens nothing; while checking a hike, "Refresh" reads nothing', async () => {
    renderMyHikes();
    const back = await backButton("Punta dell'Aquila");
    const refreshing = pending();
    vi.mocked(hikesApi.listMyHikes).mockReturnValueOnce(refreshing.promise);
    await user.click(refreshButton());
    await user.click(back);
    expect(hikesApi.listMyHikes).toHaveBeenCalledTimes(2);
    await act(async () => refreshing.resolve(LIST));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const checking = pending();
    vi.mocked(hikesApi.listMyHikes).mockReturnValueOnce(checking.promise);
    await user.click(await backButton("Punta dell'Aquila"));
    await user.click(refreshButton());
    expect(hikesApi.listMyHikes).toHaveBeenCalledTimes(3);
    expect(refreshButton()).toHaveTextContent('Refresh');
    await act(async () => checking.resolve(LIST));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
