// Hikes as GET /api/hikes and POST /api/hikes return them (openapi Hike, contract 0.4.1), shared by the MH-20 FT1
// tests (RegisterHikePage.test.jsx, MyHikesPage.test.jsx). "Now" is NOW: Tue 3 Nov 2026, 10:00 in the hut.
export const NOW = new Date(2026, 10, 3, 10, 0);

/** A planned hike tomorrow morning, back the same day; `over` replaces any field. */
export const hike = (over) => ({
  id: 12,
  destination: 'Lago Bianco',
  route: 'Walk down from the hut to the lake and return by the same way.',
  passagePoints: null,
  departureAt: '2026-11-04T08:30',
  expectedReturnAt: '2026-11-04T12:00',
  state: 'planned',
  cancelled: false,
  completedAt: null,
  createdAt: '2026-11-03T09:00:00.000Z',
  partySize: null, // no party given (MH-23)
  partyMembers: [],
  ...over,
});

/** On the way since 07:00, back expected the day after (a hike over two days). */
export const IN_PROGRESS = hike({
  id: 13,
  destination: "Punta dell'Aquila",
  route: 'Climb from the hut to the summit; the final section is rocky (path EE).',
  passagePoints: 'Belvedere delle Marmotte',
  departureAt: '2026-11-03T07:00',
  expectedReturnAt: '2026-11-04T15:00',
  state: 'inProgress',
});

/** Back safely yesterday. */
export const COMPLETED = hike({
  id: 14,
  destination: 'Alpe Fontana',
  departureAt: '2026-11-02T08:00',
  expectedReturnAt: '2026-11-02T13:00',
  state: 'completed',
  completedAt: '2026-11-02T11:40:00.000Z',
});

/** Completed while still planned: cancelled (MH-22 clarification). */
export const CANCELLED = hike({
  id: 15,
  destination: 'Belvedere delle Marmotte',
  departureAt: '2026-11-05T09:00',
  expectedReturnAt: '2026-11-05T11:00',
  state: 'completed',
  cancelled: true,
  completedAt: '2026-11-02T18:00:00.000Z',
});
