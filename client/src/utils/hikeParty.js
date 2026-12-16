// The party of a hike (MH-23, openapi.yaml "Party of a hike"): form state, field ids, client checks and the request
// fields. Same rules as the server: the number of people counts the hiker and is optional; the members are only the
// ones the hiker knows, at most number − 1, each with a first and a last name and an optional mobile number.
//
//   const [party, setParty] = useState(EMPTY_PARTY);
//   const fieldIds = { ...FIELD_IDS, ...partyFieldIds('hike', party) };   // form order
//   const errors = validateParty(party);
//   registerHike({ ...hike, ...partyRequestFields(party) });
//   updateHikeParty(hike.id, partyUpdateFields(party));     // "Edit party" of My hikes: both keys, always
//   isSameParty(party, partyFromHike(hike));                // "Edit party": nothing changed, nothing to send
import { isPhone } from './phone.js';
import { tooLongMessage } from './validation.js';

export const MAX_MEMBER_NAME_LENGTH = 100;

/** No number of people and no members: nothing about the party is sent. */
export const EMPTY_PARTY = { partySize: '', members: [] };

/** The form state of a party saved with a hike (GET /api/hikes): the members keep their order, keys 0, 1, … */
export function partyFromHike(hike) {
  return {
    partySize: hike.partySize === null ? '' : String(hike.partySize),
    members: hike.partyMembers.map((member, key) => ({
      key,
      firstName: member.firstName,
      lastName: member.lastName,
      phone: member.phone ?? '',
    })),
  };
}

/** A new member row. `key` stays the same while rows are added and removed (React key, field ids, errors). */
export function newMember(key) {
  return { key, firstName: '', lastName: '', phone: '' };
}

/** Error and field names of a member: `member-<key>-firstName`, `member-<key>-lastName`, `member-<key>-phone`. */
export function memberField(member, field) {
  return `member-${member.key}-${field}`;
}

/** Field name → control id for the party, in form order: the number, then each member's three fields. */
export function partyFieldIds(idPrefix, party) {
  const ids = { partySize: `${idPrefix}-party-size` };
  for (const member of party.members) {
    ids[memberField(member, 'firstName')] = `${idPrefix}-member-${member.key}-first-name`;
    ids[memberField(member, 'lastName')] = `${idPrefix}-member-${member.key}-last-name`;
    ids[memberField(member, 'phone')] = `${idPrefix}-member-${member.key}-phone`;
  }
  return ids;
}

/**
 * The number of people as typed (`value` of a number input, always a string): null when empty, the number when it
 * is a whole number of at least 1, NaN otherwise.
 */
export function parsePartySize(text) {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return /^\d+$/.test(trimmed) && Number(trimmed) >= 1 ? Number(trimmed) : Number.NaN;
}

/** How many more members can be added: 0 without a valid number of people. */
export function freeMemberSlots(party) {
  const size = parsePartySize(party.partySize);
  return size === null || Number.isNaN(size) ? 0 : Math.max(0, size - 1 - party.members.length);
}

function requiredName(value, label) {
  const text = value.trim();
  if (!text) return `${label} is required`;
  if (text.length > MAX_MEMBER_NAME_LENGTH) return tooLongMessage(label, MAX_MEMBER_NAME_LENGTH);
  return null;
}

/** Field name → message for the wrong fields of the party (empty when it is valid or not given). */
export function validateParty(party) {
  const errors = {};
  const size = parsePartySize(party.partySize);
  const count = party.members.length;
  if (Number.isNaN(size)) errors.partySize = 'Number of people must be a whole number of at least 1';
  else if (size === null && count > 0) errors.partySize = 'Enter the number of people to add party members';
  else if (size !== null && count > size - 1) {
    // The members typed are kept: the hiker chooses whether to raise the number or remove a member.
    errors.partySize = `Too many members: with ${size} ${size === 1 ? 'person' : 'people'} you can add at most ${size - 1}`;
  }

  for (const member of party.members) {
    const firstName = requiredName(member.firstName, 'First name');
    if (firstName) errors[memberField(member, 'firstName')] = firstName;
    const lastName = requiredName(member.lastName, 'Last name');
    if (lastName) errors[memberField(member, 'lastName')] = lastName;
    if (member.phone && !isPhone(member.phone)) {
      errors[memberField(member, 'phone')] = 'Enter a valid mobile number for the chosen country';
    }
  }
  return errors;
}

/**
 * The party fields of POST /api/hikes, only when given: no number → neither key; no members → only partySize.
 * Names trimmed; the phone (already E.164 from the phone field) only when given. Call it on a valid party.
 */
export function partyRequestFields(party) {
  const partySize = parsePartySize(party.partySize);
  if (partySize === null) return {};
  if (party.members.length === 0) return { partySize };
  return {
    partySize,
    partyMembers: party.members.map(({ firstName, lastName, phone }) => ({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      ...(phone ? { phone } : {}),
    })),
  };
}

/**
 * Whether two parties in the form say the same: the same number of people ("4" and " 04 " are the same; a wrong
 * number never matches) and the same members in the same order, names trimmed, the same phones.
 */
export function isSameParty(party, other) {
  const size = parsePartySize(party.partySize);
  const sameSize = Number.isNaN(size) ? false : size === parsePartySize(other.partySize);
  return (
    sameSize &&
    party.members.length === other.members.length &&
    party.members.every((member, index) => {
      const saved = other.members[index];
      return (
        member.firstName.trim() === saved.firstName.trim() &&
        member.lastName.trim() === saved.lastName.trim() &&
        member.phone === saved.phone
      );
    })
  );
}

/** The body of PUT /api/hikes/{id}/party: both keys, `partySize` null and no members when no party is given. */
export function partyUpdateFields(party) {
  return { partySize: null, partyMembers: [], ...partyRequestFields(party) };
}
