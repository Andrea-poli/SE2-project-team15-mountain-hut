// MH-20 FT1 – unit tests of the Register a hike page (MH-20 FE1), from MH-20 and its clarifications (destination,
// route, intermediate passage points, planned departure and expected return; a few predefined hikes, PO issue #57),
// docs/openapi.yaml (registerHike, NewHike) and the review of PR #98. Behaviour only – roles, labels, visible text.
//
//  R1  routes.registerHike ('/hikes/register'), hikers only: <h1> "Register a hike", title
//      "Register a hike – Mountain Hut", navbar link. Fields: Destination, Route, Passage points (optional),
//      Departure, Expected return, and "Suggested hike (optional)".
//  R2  A suggested hike fills destination, route and passage points (empty when it has none); editing a field
//      keeps it; going back to "Choose a suggested hike" clears the texts it filled in.
//  R3  Client checks on submit, each error on its field, focus on the first one, nothing sent: destination and
//      route required, limits 100 / 500 / 500 after trimming, departure and return required, departure in the
//      future (this minute refused, PO issue #62), return after the departure.
//  R4  "Register hike" sends registerHike() with the texts trimmed and empty passage points as null, then goes to
//      My hikes, which says which hike was registered. While sending, the button says "Registering…" and a second
//      submit sends nothing.
//  R5  Server refusals: a 400 that the client checks explain (e.g. the departure minute passed meanwhile) goes on
//      that field; a 409 (the hike overlaps another of the hiker's hikes, PO issue #62) goes on Departure with the
//      server message; any other refusal → role=alert with the server message.
//  R6  With something typed, reloading or closing the tab asks first (the browser's own prompt).
//  R7  Party (MH-23): lowering the number of people below the members already added shows "Too many members" on
//      the number at once, without submit, and keeps every member; raising the number or removing a member clears it.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import * as hikesApi from '../../../src/api/hikes.js';
import { AuthProvider } from '../../../src/auth/AuthContext.jsx';
import RequireRole from '../../../src/auth/RequireRole.jsx';
import PageLayout from '../../../src/components/PageLayout.jsx';
import { suggestedHikes } from '../../../src/content/hikes.js';
import MyHikesPage from '../../../src/pages/hiker/MyHikesPage.jsx';
import RegisterHikePage from '../../../src/pages/hiker/RegisterHikePage.jsx';
import { routes } from '../../../src/routes.js';
import { hike, NOW } from '../../helpers/hikes.js';
import { findNavLink } from '../../helpers/navbar.js';
import { renderPage } from '../../helpers/renderPage.jsx';
import { employee, hiker } from '../../helpers/users.js';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));
vi.mock('../../../src/api/hikes.js', () => ({ registerHike: vi.fn(), listMyHikes: vi.fn() }));

const field = {
  suggestion: () => screen.getByLabelText('Suggested hike (optional)'),
  destination: () => screen.getByLabelText('Destination'),
  route: () => screen.getByLabelText('Route'),
  passagePoints: () => screen.getByLabelText('Passage points (optional)'),
  departure: () => screen.getByLabelText('Departure'),
  expectedReturn: () => screen.getByLabelText('Expected return'),
};
const submitButton = () => screen.getByRole('button', { name: /^(Register hike|Registering…)$/ });
/** datetime-local fields: user-event cannot type into them, the value is set as a browser would. */
const setDateTime = (input, value) => fireEvent.change(input, { target: { value } });
const errorOf = (input) => document.getElementById(input.getAttribute('aria-describedby')?.split(' ')[0]);

async function renderRegister() {
  renderPage(<RegisterHikePage />, { path: routes.registerHike, guard: <RequireRole roles={['hiker']} /> });
  await screen.findByRole('heading', { level: 1, name: 'Register a hike' });
}

/** The form and My hikes in one router, as in App.jsx: a real registration lands on the real list. */
async function renderRegisterThenList() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[routes.registerHike]}>
        <Routes>
          <Route element={<RequireRole roles={['hiker']} />}>
            <Route path={routes.registerHike} element={<RegisterHikePage />} />
            <Route path={routes.myHikes} element={<MyHikesPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Register a hike' });
}

/** A valid hike: Lago Bianco tomorrow 08:30 – 12:00, no passage points. */
async function fillValidHike() {
  await userEvent.type(field.destination(), 'Lago Bianco');
  await userEvent.type(field.route(), 'Down to the lake and back');
  setDateTime(field.departure(), '2026-11-04T08:30');
  setDateTime(field.expectedReturn(), '2026-11-04T12:00');
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(authApi.me).mockResolvedValue(hiker);
  vi.mocked(hikesApi.listMyHikes).mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe('R1 page and fields', () => {
  it('has its heading and title, and a hiker reaches it from the navbar', async () => {
    renderPage(<RegisterHikePage />, { path: routes.registerHike, layout: <PageLayout /> });

    expect(await screen.findByRole('heading', { level: 1, name: 'Register a hike' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Register a hike – Mountain Hut'));
    // In the navbar's dropdown, marked as the current page.
    const link = await findNavLink('Register a hike');
    expect(link).toHaveAttribute('href', '/hikes/register');
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('is for hikers only (staff get "Page not available")', async () => {
    vi.mocked(authApi.me).mockResolvedValue(employee);
    renderPage(<RegisterHikePage />, { path: routes.registerHike, guard: <RequireRole roles={['hiker']} /> });

    expect(await screen.findByText(/Page not available/)).toBeInTheDocument();
  });

  it('has the five fields, the required ones marked, and the four suggested hikes', async () => {
    await renderRegister();

    for (const name of ['destination', 'route', 'departure', 'expectedReturn']) expect(field[name]()).toBeRequired();
    expect(field.passagePoints()).not.toBeRequired();
    expect(field.departure()).toHaveAttribute('type', 'datetime-local');
    expect(field.expectedReturn()).toHaveAttribute('type', 'datetime-local');
    const options = within(field.suggestion()).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Choose a suggested hike', ...suggestedHikes.map((h) => h.label)]);
  });
});

describe('R2 suggested hikes', () => {
  it('fills destination, route and passage points, also replacing the ones of another suggestion', async () => {
    await renderRegister();

    await userEvent.selectOptions(field.suggestion(), 'Alpe Fontana');
    expect(field.destination()).toHaveValue('Alpe Fontana');
    expect(field.route()).toHaveValue("Walk from the hut to the old shepherds' huts and return.");
    expect(field.passagePoints()).toHaveValue('Belvedere delle Marmotte');

    await userEvent.selectOptions(field.suggestion(), 'Lago Bianco'); // it has no passage points
    expect(field.destination()).toHaveValue('Lago Bianco');
    expect(field.passagePoints()).toHaveValue('');
  });

  it('keeps the suggestion while a field is edited, and leaves the dates alone', async () => {
    await renderRegister();
    setDateTime(field.departure(), '2026-11-04T08:30');

    await userEvent.selectOptions(field.suggestion(), 'Alpe Fontana');
    await userEvent.type(field.destination(), ' (upper path)');

    expect(field.suggestion()).toHaveValue('alpe-fontana');
    expect(field.destination()).toHaveValue('Alpe Fontana (upper path)');
    expect(field.departure()).toHaveValue('2026-11-04T08:30');
  });

  it('going back to "Choose a suggested hike" clears the texts it filled in', async () => {
    await renderRegister();
    await userEvent.selectOptions(field.suggestion(), 'Alpe Fontana');

    await userEvent.selectOptions(field.suggestion(), 'Choose a suggested hike');

    expect(field.destination()).toHaveValue('');
    expect(field.route()).toHaveValue('');
    expect(field.passagePoints()).toHaveValue('');
  });

  it('does not clear texts typed by the hiker when no suggestion was chosen', async () => {
    await renderRegister();
    await userEvent.type(field.destination(), 'My own peak');

    fireEvent.change(field.suggestion(), { target: { value: '' } });

    expect(field.destination()).toHaveValue('My own peak');
  });
});

describe('R3 client checks', () => {
  it('shows every missing field on submit, focuses the first one and sends nothing', async () => {
    await renderRegister();

    await userEvent.click(submitButton());

    expect(errorOf(field.destination())).toHaveTextContent('Destination is required');
    expect(errorOf(field.route())).toHaveTextContent('Route is required');
    expect(errorOf(field.departure())).toHaveTextContent('Departure must include a valid date and time');
    expect(errorOf(field.expectedReturn())).toHaveTextContent('Expected return must include a valid date and time');
    expect(field.destination()).toHaveFocus();
    expect(field.passagePoints()).not.toHaveAttribute('aria-invalid');
    expect(hikesApi.registerHike).not.toHaveBeenCalled();
  });

  it('counts only spaces as empty', async () => {
    await renderRegister();
    await fillValidHike();
    await userEvent.clear(field.route());
    await userEvent.type(field.route(), '   ');

    await userEvent.click(submitButton());

    expect(errorOf(field.route())).toHaveTextContent('Route is required');
    expect(field.route()).toHaveFocus();
    expect(hikesApi.registerHike).not.toHaveBeenCalled();
  });

  it('applies the limits after trimming: 100, 500 and 500 characters', async () => {
    await renderRegister();
    await fillValidHike();
    fireEvent.change(field.destination(), { target: { value: ` ${'d'.repeat(101)} ` } });
    fireEvent.change(field.route(), { target: { value: 'r'.repeat(501) } });
    fireEvent.change(field.passagePoints(), { target: { value: 'p'.repeat(501) } });

    await userEvent.click(submitButton());

    expect(errorOf(field.destination())).toHaveTextContent('Destination must be 100 characters or fewer');
    expect(errorOf(field.route())).toHaveTextContent('Route must be 500 characters or fewer');
    expect(errorOf(field.passagePoints())).toHaveTextContent('Passage points must be 500 characters or fewer');
    expect(hikesApi.registerHike).not.toHaveBeenCalled();
  });

  it('refuses a departure in the past and this very minute, accepts one minute from now', async () => {
    vi.mocked(hikesApi.registerHike).mockResolvedValue(hike());
    await renderRegister();
    await fillValidHike();

    for (const value of ['2026-11-03T09:59', '2026-11-03T10:00']) {
      setDateTime(field.departure(), value);
      await userEvent.click(submitButton());
      expect(errorOf(field.departure())).toHaveTextContent('Departure must be in the future');
    }
    expect(hikesApi.registerHike).not.toHaveBeenCalled();

    setDateTime(field.departure(), '2026-11-03T10:01');
    await userEvent.click(submitButton());
    expect(hikesApi.registerHike).toHaveBeenCalledTimes(1);
  });

  it('refuses an expected return before the departure or at the same minute', async () => {
    await renderRegister();
    await fillValidHike();

    for (const value of ['2026-11-04T08:00', '2026-11-04T08:30']) {
      setDateTime(field.expectedReturn(), value);
      await userEvent.click(submitButton());
      expect(errorOf(field.expectedReturn())).toHaveTextContent('Expected return must be after departure');
    }
    expect(hikesApi.registerHike).not.toHaveBeenCalled();
  });

  it('removes an error on blur once the field is fixed', async () => {
    await renderRegister();
    await userEvent.click(submitButton());
    expect(errorOf(field.destination())).toHaveTextContent('Destination is required');

    await userEvent.type(field.destination(), 'Lago Bianco');
    await userEvent.tab();

    expect(field.destination()).not.toHaveAttribute('aria-invalid');
  });

  it('rechecks every field when it loses the focus, also the dates', async () => {
    await renderRegister();
    await userEvent.click(submitButton()); // the press keeps the focus: errors on all the required fields
    const blur = async (input, fix) => {
      await userEvent.click(input);
      await fix(input);
      await userEvent.tab();
    };

    await blur(field.route(), (input) => userEvent.type(input, 'Down to the lake and back'));
    await blur(field.passagePoints(), (input) => userEvent.type(input, 'Belvedere delle Marmotte'));
    await blur(field.departure(), (input) => setDateTime(input, '2026-11-04T08:30'));
    await blur(field.expectedReturn(), (input) => setDateTime(input, '2026-11-04T12:00'));

    expect(field.route()).not.toHaveAttribute('aria-invalid');
    expect(field.passagePoints()).not.toHaveAttribute('aria-invalid');
    expect(field.departure()).not.toHaveAttribute('aria-invalid');
    expect(field.expectedReturn()).not.toHaveAttribute('aria-invalid');
    expect(field.destination()).toHaveAttribute('aria-invalid', 'true'); // not touched
  });
});

describe('R4 registration', () => {
  it('sends the trimmed hike, then My hikes says which hike was registered', async () => {
    const saved = hike({ destination: 'Lago Bianco', route: 'Down to the lake and back' });
    vi.mocked(hikesApi.registerHike).mockResolvedValue(saved);
    vi.mocked(hikesApi.listMyHikes).mockResolvedValue([saved]);
    await renderRegisterThenList();
    await userEvent.type(field.destination(), '  Lago Bianco ');
    await userEvent.type(field.route(), 'Down to the lake and back  ');
    await userEvent.type(field.passagePoints(), '   ');
    setDateTime(field.departure(), '2026-11-04T08:30');
    setDateTime(field.expectedReturn(), '2026-11-04T12:00');

    await userEvent.click(submitButton());

    expect(hikesApi.registerHike).toHaveBeenCalledWith({
      destination: 'Lago Bianco',
      route: 'Down to the lake and back',
      passagePoints: null,
      departureAt: '2026-11-04T08:30',
      expectedReturnAt: '2026-11-04T12:00',
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'My hikes' })).toBeInTheDocument();
    expect(await screen.findByText('Hike registered: Lago Bianco, Wed 4 Nov 2026, 08:30 – 12:00')).toBeInTheDocument();
  });

  it('sends the passage points when given', async () => {
    vi.mocked(hikesApi.registerHike).mockResolvedValue(hike());
    await renderRegister();
    await fillValidHike();
    await userEvent.type(field.passagePoints(), ' Belvedere delle Marmotte ');

    await userEvent.click(submitButton());

    expect(hikesApi.registerHike).toHaveBeenCalledWith(
      expect.objectContaining({ passagePoints: 'Belvedere delle Marmotte' }),
    );
  });

  it('says "Registering…" while sending, and a second submit sends nothing', async () => {
    let answer;
    vi.mocked(hikesApi.registerHike).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await renderRegisterThenList();
    await fillValidHike();

    await userEvent.click(submitButton());
    expect(submitButton()).toHaveTextContent('Registering…');
    expect(submitButton()).toBeDisabled();
    fireEvent.submit(submitButton().closest('form'));
    expect(hikesApi.registerHike).toHaveBeenCalledTimes(1);

    await act(async () => answer(hike()));
    expect(await screen.findByRole('heading', { level: 1, name: 'My hikes' })).toBeInTheDocument();
  });
});

describe('R5 server refusals', () => {
  it('puts a 400 on its field when the client checks explain it (the departure minute passed meanwhile)', async () => {
    await renderRegister();
    await fillValidHike();
    setDateTime(field.departure(), '2026-11-03T10:01');
    vi.mocked(hikesApi.registerHike).mockImplementation(async () => {
      vi.setSystemTime(new Date(2026, 10, 3, 10, 1)); // one minute later, on the server
      throw new ApiError(400, 'The departure must be in the future');
    });

    await userEvent.click(submitButton());

    await waitFor(() => expect(errorOf(field.departure())).toHaveTextContent('Departure must be in the future'));
    expect(field.departure()).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('puts a 409 (overlapping hike) on Departure with the server message, and focuses it', async () => {
    vi.mocked(hikesApi.registerHike).mockRejectedValue(new ApiError(409, 'This hike overlaps another of your hikes'));
    await renderRegister();
    await fillValidHike();

    await userEvent.click(submitButton());

    await waitFor(() =>
      expect(errorOf(field.departure())).toHaveTextContent('This hike overlaps another of your hikes'),
    );
    expect(field.departure()).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });

  it('keeps the 409 on Departure while the button is pressed again, so the second click is not lost', async () => {
    vi.mocked(hikesApi.registerHike)
      .mockRejectedValueOnce(new ApiError(409, 'This hike overlaps another of your hikes'))
      .mockResolvedValueOnce(hike());
    await renderRegister();
    await fillValidHike();
    await userEvent.click(submitButton());
    await waitFor(() => expect(field.departure()).toHaveFocus());

    const user = userEvent.setup(); // one pointer: the press and the release make one click
    await user.pointer({ keys: '[MouseLeft>]', target: submitButton() });
    expect(field.departure()).toHaveFocus(); // no blur: the error stays and the button does not move
    expect(errorOf(field.departure())).toHaveTextContent('This hike overlaps another of your hikes');
    await user.pointer({ keys: '[/MouseLeft]', target: submitButton() });

    await waitFor(() => expect(hikesApi.registerHike).toHaveBeenCalledTimes(2));
  });

  it('shows a 400 the client checks do not explain as an alert with the server message', async () => {
    vi.mocked(hikesApi.registerHike).mockRejectedValue(new ApiError(400, 'departureAt must be YYYY-MM-DDTHH:MM'));
    await renderRegister();
    await fillValidHike();

    await userEvent.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('departureAt must be YYYY-MM-DDTHH:MM');
    expect(submitButton()).toBeEnabled();
  });

  it.each([
    [403, 'Only hikers can register a hike'],
    [0, 'Cannot reach the server.'],
  ])('shows a %i as an alert with its message, the form kept', async (status, message) => {
    vi.mocked(hikesApi.registerHike).mockRejectedValue(new ApiError(status, message));
    await renderRegister();
    await fillValidHike();

    await userEvent.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(field.destination()).toHaveValue('Lago Bianco');
  });
});

describe('R6 unsaved changes', () => {
  it('asks before reloading or closing the tab only when something is typed', async () => {
    const leaveAsks = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await renderRegister();
    expect(leaveAsks()).toBe(false);

    await userEvent.type(field.destination(), 'L');
    expect(leaveAsks()).toBe(true);
  });
});

describe('R7 party: too many members for the number of people', () => {
  const partySize = () => screen.getByLabelText('Number of people, you included');
  const memberFirstNames = () => screen.queryAllByLabelText(/^Member \d First name$/);
  const TOO_MANY = 'Too many members: with 2 people you can add at most 1';

  /** Number 3 and two members added, then the number lowered to 2. */
  async function lowerBelowMembers() {
    await renderRegister();
    await userEvent.type(partySize(), '3');
    await userEvent.click(screen.getByRole('button', { name: 'Add member' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add member' }));
    await userEvent.clear(partySize());
    await userEvent.type(partySize(), '2');
  }

  it('shows the error on the number as soon as it is lowered, without submit, and keeps both members', async () => {
    await lowerBelowMembers();

    expect(partySize()).toHaveAttribute('aria-invalid', 'true');
    expect(errorOf(partySize())).toHaveTextContent(TOO_MANY);
    expect(memberFirstNames()).toHaveLength(2);
    expect(hikesApi.registerHike).not.toHaveBeenCalled();
  });

  it('clears the error when the number is raised again', async () => {
    await lowerBelowMembers();

    await userEvent.clear(partySize());
    await userEvent.type(partySize(), '3');

    expect(partySize()).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(TOO_MANY)).not.toBeInTheDocument();
    expect(memberFirstNames()).toHaveLength(2);
  });

  it('clears the error when a member is removed instead', async () => {
    await lowerBelowMembers();

    await userEvent.click(screen.getByRole('button', { name: 'Remove member 2' }));

    expect(partySize()).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(TOO_MANY)).not.toBeInTheDocument();
    expect(memberFirstNames()).toHaveLength(1);
  });
});

// MH-23 FT1 – the hiker counts towards the total. Only known companions need a row.
describe('R8 registering a party', () => {
  const size = () => screen.getByLabelText('Number of people, you included');
  const add = () => screen.queryByRole('button', { name: 'Add member' });
  const member = (number, label) => screen.getByLabelText(`Member ${number} ${label}`);

  beforeEach(async () => {
    vi.mocked(hikesApi.registerHike).mockResolvedValue(hike());
    await renderRegister();
    await fillValidHike();
  });

  it('rejects zero and fractions, accepts the hiker alone without sending a members list', async () => {
    for (const value of ['0', '1.5']) {
      await userEvent.type(size(), value);
      await userEvent.click(submitButton());
      expect(size()).toHaveFocus();
      expect(errorOf(size())).toHaveTextContent('Number of people must be a whole number of at least 1');
      expect(hikesApi.registerHike).not.toHaveBeenCalled();
      await userEvent.clear(size());
    }
    await userEvent.type(size(), '1');
    expect(add()).toBeNull();
    await userEvent.click(submitButton());
    const [body] = vi.mocked(hikesApi.registerHike).mock.lastCall;
    expect(body.partySize).toBe(1);
    expect(body).not.toHaveProperty('partyMembers');
  });

  it('keeps the row when the number is cleared, then returns focus to the number on removal', async () => {
    await userEvent.type(size(), '2');
    await userEvent.click(add());
    expect(add()).toBeNull();
    await userEvent.clear(size());
    await userEvent.click(submitButton());
    expect(errorOf(size())).toHaveTextContent('Enter the number of people to add party members');
    await userEvent.type(size(), '1');
    expect(errorOf(size())).toHaveTextContent('Too many members: with 1 person you can add at most 0');
    await userEvent.click(screen.getByRole('button', { name: 'Remove member 1' }));
    expect(size()).toHaveFocus();
    expect(hikesApi.registerHike).not.toHaveBeenCalled();
  });

  it('checks both names and the mobile, then sends only known members in order', async () => {
    await userEvent.type(size(), '4');
    await userEvent.click(add());
    const first = member(1, 'First name');
    const last = member(1, 'Last name');
    const phone = member(1, 'Mobile (optional)');
    expect(first).toHaveFocus();
    await userEvent.type(first, '  ');
    fireEvent.change(last, { target: { value: 'a'.repeat(101) } });
    await userEvent.type(phone, '12');
    await userEvent.click(submitButton());
    expect(first).toHaveFocus();
    expect(errorOf(first)).toHaveTextContent('First name is required');
    expect(errorOf(last)).toHaveTextContent('Last name must be 100 characters or fewer');
    expect(phone).toHaveAccessibleDescription(/Enter a valid mobile number/);
    expect(hikesApi.registerHike).not.toHaveBeenCalled();

    fireEvent.change(first, { target: { value: ' Anna ' } });
    await userEvent.click(last);
    fireEvent.change(last, { target: { value: ' Rossi ' } });
    fireEvent.change(phone, { target: { value: '3401234567' } });
    await userEvent.tab();
    await userEvent.click(add());
    fireEvent.change(member(2, 'First name'), { target: { value: 'Luca' } });
    fireEvent.change(member(2, 'Last name'), { target: { value: 'Verdi' } });
    await userEvent.click(submitButton());
    expect(hikesApi.registerHike).toHaveBeenCalledWith(expect.objectContaining({
      partySize: 4,
      partyMembers: [
        { firstName: 'Anna', lastName: 'Rossi', phone: '+393401234567' },
        { firstName: 'Luca', lastName: 'Verdi' },
      ],
    }));
  });
});
