// A page that crashes (ErrorBoundary inside PageLayout): message in the main area, navbar still there.
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import PageLayout from '../../../src/components/PageLayout.jsx';
import { renderPage } from '../../helpers/renderPage.jsx';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));

function BrokenPage() {
  throw new Error('Page crashed');
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(authApi.me).mockRejectedValue(new ApiError(401, 'Not logged in'));
    vi.spyOn(console, 'error').mockImplementation(() => {}); // React logs the caught error
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows "Something went wrong" and both recovery buttons, and keeps the navbar', async () => {
    renderPage(<BrokenPage />, { path: '/broken', layout: <PageLayout /> });
    expect(await screen.findByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to the home page' })).toBeInTheDocument();
    const navbar = screen.getByRole('navigation');
    expect(await within(navbar).findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { level: 1 }));
  });

  it('navigates home when the home-page button is clicked', async () => {
    renderPage(<BrokenPage />, { path: '/broken', layout: <PageLayout /> });
    const homeButton = await screen.findByRole('button', { name: 'Go to the home page' });
    const assign = vi.fn();
    vi.stubGlobal('window', new Proxy(window, {
      get(target, property) {
        if (property === 'location') return { assign };
        return Reflect.get(target, property, target);
      },
    }));

    fireEvent.click(homeButton);

    expect(assign).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith('/');
  });

  it('goes back when the Go back button is activated', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    renderPage(<BrokenPage />, { path: '/broken', layout: <PageLayout /> });

    await userEvent.click(await screen.findByRole('button', { name: 'Go back' }));

    expect(back).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Go to the home page' })).toBeInTheDocument();
  });

  it('removes the error when the user goes to another page', async () => {
    renderPage(<BrokenPage />, { path: '/broken', layout: <PageLayout /> });
    await screen.findByRole('heading', { name: 'Something went wrong' });
    await userEvent.click(await within(screen.getByRole('navigation')).findByRole('link', { name: 'Log in' }));
    expect(await screen.findByText('Landed on /login')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Something went wrong' })).not.toBeInTheDocument();
  });
});
