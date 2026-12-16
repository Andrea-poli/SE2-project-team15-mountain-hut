// HomePage texts (U7, context.md and PO #15): every section shows the texts of content/hut.js, and the
// points of interest are a list with the walking time; with no points the card says "coming soon".
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../../src/api/auth.js';
import { ApiError } from '../../../src/api/client.js';
import { hut } from '../../../src/content/hut.js';
import HomePage from '../../../src/pages/public/HomePage.jsx';
import { renderPage } from '../../helpers/renderPage.jsx';

vi.mock('../../../src/api/auth.js', () => ({ me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() }));

const region = (name) => screen.getByRole('region', { name });

describe('HomePage texts', () => {
  const points = hut.pointsOfInterest;

  beforeEach(() => {
    vi.mocked(authApi.me).mockRejectedValue(new ApiError(401, 'Not logged in'));
  });
  afterEach(() => {
    hut.pointsOfInterest = points;
  });

  it('renders the hero with its two calls to action', () => {
    const { container } = renderPage(<HomePage />, { path: '/' });
    const hero = within(container.querySelector('.mh-home-hero'));

    expect(screen.getByRole('heading', { level: 1, name: hut.name })).toBeInTheDocument();
    expect(screen.getByText(hut.tagline)).toBeInTheDocument();
    expect(hero.getByRole('link', { name: 'Check availability' })).toHaveAttribute('href', '/availability');
    expect(hero.getByRole('link', { name: 'Meals' })).toHaveAttribute('href', '/meals');
  });

  it.each([
    ['Check availability', '/availability'],
    ['Meals', '/meals'],
  ])('navigates from the hero to %s', async (label, route) => {
    const { container } = renderPage(<HomePage />, { path: '/' });
    await userEvent.click(within(container.querySelector('.mh-home-hero')).getByRole('link', { name: label }));
    expect(await screen.findByText(`Landed on ${route}`)).toBeInTheDocument();
  });

  it('renders every key fact with its label and value', () => {
    const { container } = renderPage(<HomePage />, { path: '/' });
    const facts = within(container.querySelector('.mh-home-facts'));

    for (const fact of hut.facts) {
      expect(facts.getByText(fact.label, { exact: true })).toBeInTheDocument();
      expect(facts.getByText(fact.value, { exact: true })).toBeInTheDocument();
    }
  });

  it.each([
    ['Book a table', 'Check availability', '/availability'],
    ['Meals and menus', 'Meals', '/meals'],
  ])('renders the %s card and navigates through its link', async (title, linkName, route) => {
    renderPage(<HomePage />, { path: '/' });
    const card = region(title);
    const link = within(card).getByRole('link', { name: linkName });

    expect(link).toHaveAttribute('href', route);
    await userEvent.click(link);
    expect(await screen.findByText(`Landed on ${route}`)).toBeInTheDocument();
  });

  it('shows the hut texts, without placeholders', () => {
    renderPage(<HomePage />, { path: '/' });
    expect(screen.getByText(hut.tagline)).toBeInTheDocument();
    expect(region('About the hut')).toHaveTextContent(hut.description);
    expect(region('Location')).toHaveTextContent(hut.location);
    expect(region('How to get there')).toHaveTextContent(hut.gettingThere);
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it('lists each point of interest with its walking time', () => {
    renderPage(<HomePage />, { path: '/' });
    const items = within(region('Points of interest')).getAllByRole('listitem');
    expect(points.length).toBeGreaterThan(0);
    // H1: one card per point, with its name, description and walking-time badge (format tested in H1T).
    expect(items).toHaveLength(points.length);
    items.forEach((item, index) => {
      expect(item).toHaveTextContent(points[index].name);
      expect(item).toHaveTextContent(points[index].description);
      expect(item).toHaveTextContent(/\d+ (h|min).* walk/);
    });
  });

  it('formats walking times and renders a point without a photo', () => {
    hut.pointsOfInterest = [
      { name: 'No walk', description: 'Nearby', walkingTimeMin: 0 },
      { name: 'One minute', description: 'A short walk', walkingTimeMin: 1 },
      { name: 'One hour', description: 'A longer walk', walkingTimeMin: 60 },
      { name: 'One hour and a minute', description: 'A longer walk still', walkingTimeMin: 61 },
    ];
    renderPage(<HomePage />, { path: '/' });
    const section = within(region('Points of interest'));
    const items = section.getAllByRole('listitem');

    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('0 min walk');
    expect(items[0]).toHaveTextContent('0 minutes walk');
    expect(items[1]).toHaveTextContent('1 min walk');
    expect(items[1]).toHaveTextContent('1 minute walk');
    expect(items[2]).toHaveTextContent('1 h walk');
    expect(items[2]).toHaveTextContent('1 hour walk');
    expect(items[3]).toHaveTextContent('1 h 1 min walk');
    expect(items[3]).toHaveTextContent('1 hour 1 minute walk');
    expect(items[0].querySelector('img')).not.toBeInTheDocument();
  });

  it('says "coming soon" when there are no points of interest', () => {
    hut.pointsOfInterest = [];
    renderPage(<HomePage />, { path: '/' });
    expect(within(region('Points of interest')).queryByRole('list')).not.toBeInTheDocument();
    expect(region('Points of interest')).toHaveTextContent('Points of interest – coming soon.');
  });

  it('gives every meaningful photo descriptive alt text and keeps decorative photos empty', () => {
    const { container } = renderPage(<HomePage />, { path: '/' });
    const images = Array.from(container.querySelectorAll('img'));
    const decorative = [
      container.querySelector('.mh-home-hero-photo'),
      container.querySelector('[aria-labelledby="book-a-table"] img'),
    ];
    const meaningful = images.filter((image) => !decorative.includes(image));

    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image).toHaveAttribute('alt');
    for (const image of decorative) expect(image).toHaveAttribute('alt', '');
    for (const image of meaningful) {
      expect(image.getAttribute('alt').trim().length).toBeGreaterThan(10);
    }
  });
});
