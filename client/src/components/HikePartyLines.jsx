// MH-23 – the party of a hike, shared by My hikes (hiker) and Active hikes (staff): "Party not given", or
// "Only you" (My hikes) or "Alone" (Active hikes) / "4 people · 2 of 3 members known", then the known members with
// their phone (plain text, no link).
import { Smartphone, UserRound, Users } from 'lucide-react';
import { formatPhone } from '../utils/phone.js';

/**
 * `detail`: shown as the definition of a "Party" term (Active hikes), so without the Users icon of the summary
 * (the term has it), with smaller icons, "Party not given" muted and italic, as the other missing values there, and
 * "Alone" instead of "Only you" (read by the staff).
 */
export default function HikePartyLines({ hike, detail = false }) {
  const { partySize, partyMembers } = hike;
  const iconSize = detail ? 16 : 18;

  /** The summary line, with the Users icon in front unless it is a detail. */
  const summary = (content) =>
    detail ? (
      <div>{content}</div>
    ) : (
      <div className="d-flex align-items-start gap-2">
        <Users aria-hidden="true" size={iconSize} className="flex-shrink-0 mt-1" />
        <span>{content}</span>
      </div>
    );

  if (partySize === null) {
    return summary(
      detail ? <span className="fst-italic text-body-secondary">Party not given</span> : 'Party not given',
    );
  }
  const others = partySize - 1;
  return (
    <>
      {summary(
        <>
          {partySize === 1 ? (detail ? 'Alone' : 'Only you') : `${partySize} people`}
          {others > 0 && (
            <span className="text-body-secondary">
              {' · '}
              {partyMembers.length} of {others} {others === 1 ? 'member' : 'members'} known
            </span>
          )}
        </>,
      )}
      {partyMembers.length > 0 && (
        <ul
          className={`list-unstyled d-grid gap-1 mb-0${detail ? ' mt-1' : ''}`}
          aria-label={`Party members, ${hike.destination}`}
        >
          {/* The server gives no member id: the saved order is the key, and it never changes on screen. */}
          {partyMembers.map((member, index) => (
            <li key={index} className="d-flex flex-wrap align-items-start column-gap-3 row-gap-1">
              <span className="d-flex align-items-start gap-2">
                <UserRound aria-hidden="true" size={iconSize} className="flex-shrink-0 mt-1" />
                {member.firstName} {member.lastName}
              </span>
              {member.phone && (
                <span className="d-flex align-items-start gap-2">
                  <Smartphone aria-hidden="true" size={iconSize} className="flex-shrink-0 mt-1" />
                  {formatPhone(member.phone)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
