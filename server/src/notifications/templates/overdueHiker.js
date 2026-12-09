// MH-24 BE2 – the email to the warden about an overdue hiker (mockup UI-8): who, how late, where they went, when
// they were expected back, how to reach them and their emergency contact, the party size. Pure function: no I/O.
import { parseLocalDateTime } from '../../clock.js';

/** 'YYYY-MM-DDTHH:MM' (hut local) → "Saturday 12 December 2026, 14:00". */
function formatDateTime(localDateTime) {
  const { date } = parseLocalDateTime(localDateTime);
  const day = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${day}, ${localDateTime.slice(11)}`;
}

const orNotGiven = (value) => value || 'not given';

function partyText(partySize) {
  if (!partySize) return 'not given';
  return partySize === 1 ? '1 person (alone)' : `${partySize} people, the hiker included`;
}

/**
 * @param {object} hike an active hike of hikeDao.findActive: { destination, route, passagePoints, departureAt,
 *   expectedReturnAt, partySize, hiker: { firstName, lastName, phone, emergencyContact } }
 * @param {{ hoursLate: number, level: number }} overdue from hikeService.overdueOf
 * @param {number} lastLevel the level of the last email (6)
 * @returns {{ subject: string, text: string }}
 */
export function overdueHikerEmail(hike, { hoursLate, level }, lastLevel) {
  const name = [hike.hiker.firstName, hike.hiker.lastName].filter(Boolean).join(' ');
  const next =
    level < lastLevel
      ? `Next alert at ${level + 1} hours late, the last one at ${lastLevel} hours.`
      : 'This is the last alert for this hike.';

  return {
    subject: `Overdue hiker: ${name}, ${hoursLate} hours late`,
    text: [
      `${name} has not confirmed the safe arrival: ${hoursLate} hours late.`,
      '',
      `Destination: ${hike.destination}`,
      `Route: ${hike.route}`,
      ...(hike.passagePoints ? [`Passage points: ${hike.passagePoints}`] : []),
      `Departure: ${formatDateTime(hike.departureAt)}`,
      `Expected back: ${formatDateTime(hike.expectedReturnAt)}`,
      '',
      `Phone: ${orNotGiven(hike.hiker.phone)}`,
      `Emergency contact: ${orNotGiven(hike.hiker.emergencyContact)}`,
      `Party: ${partyText(hike.partySize)}`,
      '',
      next,
      'The hike is in Active hikes until the hiker confirms the safe arrival.',
    ].join('\n'),
  };
}
