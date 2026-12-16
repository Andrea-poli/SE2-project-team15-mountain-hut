// The "Your party" section of a hike form (MH-23): the number of people (the hiker included) and the members the
// hiker knows, each with first name, last name and an optional mobile number. Controlled: the parent owns the value
// (utils/hikeParty.js), the errors and the submit button, as with the other fields of its form.
//
//   <HikePartyFields idPrefix="hike" value={party} onChange={setParty} errors={errors}
//     onBlurField={(name) => recheck(name, values)} />
//
// "Add member" is shown only while the number of people allows one more (at most number − 1 members). Lowering the
// number never deletes members: the parent's check shows the error on the number instead.
// Focus: after "Add member" on the new row's first name; after "Remove" on the next row's first name, else the
// previous row's, else "Add member", else the number of people.
// As the form's submit button, the two buttons keep the focus where it is on mouse down: the blur of a field that
// shows an error removes the message, and the button moving up would lose the click.
import { Plus, Trash2, UserRound, Users } from 'lucide-react';
import { useEffect, useRef } from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Row from 'react-bootstrap/Row';
import { freeMemberSlots, memberField, newMember, parsePartySize, partyFieldIds } from '../utils/hikeParty.js';
import FormField from './FormField.jsx';
import PhoneField from './PhoneField.jsx';

/** "Member 2 " for screen readers only, before a label shared by every row. */
const memberPrefix = (number) => <span className="visually-hidden">Member {number} </span>;

export default function HikePartyFields({ idPrefix, value, onChange, errors, onBlurField }) {
  const { partySize, members } = value;
  const ids = partyFieldIds(idPrefix, value); // the same ids as the parent's (form order, focus on errors)
  const nextKey = useRef(members.reduce((max, member) => Math.max(max, member.key + 1), 0));
  const addButtonId = `${idPrefix}-add-member`;

  // Ids to try, in order, for the focus after the next render (the rows it needs are in the page by then).
  const pendingFocus = useRef(null);
  useEffect(() => {
    if (!pendingFocus.current) return;
    const target = pendingFocus.current.map((id) => document.getElementById(id)).find(Boolean);
    pendingFocus.current = null;
    target?.focus();
  });

  const size = parsePartySize(partySize);
  const known = size !== null && !Number.isNaN(size);
  const canAdd = freeMemberSlots(value) > 0;

  function changeMember(key, field, fieldValue) {
    onChange({
      ...value,
      members: members.map((member) => (member.key === key ? { ...member, [field]: fieldValue } : member)),
    });
  }

  function addMember() {
    const member = newMember(nextKey.current);
    nextKey.current += 1;
    pendingFocus.current = [partyFieldIds(idPrefix, { members: [member] })[memberField(member, 'firstName')]];
    onChange({ ...value, members: [...members, member] });
  }

  function removeMember(index) {
    const remaining = members.filter((_member, i) => i !== index);
    const firstNameId = (member) => ids[memberField(member, 'firstName')];
    pendingFocus.current = [
      members[index + 1] && firstNameId(members[index + 1]),
      members[index - 1] && firstNameId(members[index - 1]),
      addButtonId,
      ids.partySize,
    ].filter(Boolean);
    onChange({ ...value, members: remaining });
  }

  return (
    <fieldset className="mb-3">
      <legend className="d-flex align-items-start gap-2 h5">
        Your party
        <span className="ms-auto small fw-normal text-body-secondary">(optional)</span>
      </legend>
      <FormField
        id={ids.partySize}
        name="partySize"
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        label="Number of people, you included"
        icon={Users}
        value={partySize}
        onChange={(event) => onChange({ ...value, partySize: event.target.value })}
        onBlur={() => onBlurField('partySize')}
        error={errors.partySize}
      />
      <p className="mb-2">
        <strong>Party members</strong> – add only the ones you know: first and last name, phone optional.
      </p>
      {known && size > 1 && (
        <p className="small text-body-secondary mb-2" aria-live="polite">
          {members.length} of {size - 1} other {size - 1 === 1 ? 'member' : 'members'} known
        </p>
      )}
      {members.map((member, index) => {
        const number = index + 1;
        const name = (field) => memberField(member, field);
        return (
          <div key={member.key} className="border rounded-3 p-3 mb-3">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
              <span className="fw-semibold">Member {number}</span>
              <Button
                type="button"
                variant="outline-danger"
                size="sm"
                className="d-flex align-items-center gap-1"
                aria-label={`Remove member ${number}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => removeMember(index)}
              >
                <Trash2 aria-hidden="true" size={16} />
                Remove
              </Button>
            </div>
            <Row className="gx-3">
              <Col xs={12} sm={6}>
                <FormField
                  id={ids[name('firstName')]}
                  label={<span>{memberPrefix(number)}First name</span>}
                  icon={UserRound}
                  autoComplete="off"
                  value={member.firstName}
                  onChange={(event) => changeMember(member.key, 'firstName', event.target.value)}
                  onBlur={() => onBlurField(name('firstName'))}
                  error={errors[name('firstName')]}
                  required
                />
              </Col>
              <Col xs={12} sm={6}>
                <FormField
                  id={ids[name('lastName')]}
                  label={<span>{memberPrefix(number)}Last name</span>}
                  icon={UserRound}
                  autoComplete="off"
                  value={member.lastName}
                  onChange={(event) => changeMember(member.key, 'lastName', event.target.value)}
                  onBlur={() => onBlurField(name('lastName'))}
                  error={errors[name('lastName')]}
                  required
                />
              </Col>
              <Col xs={12}>
                <PhoneField
                  id={ids[name('phone')]}
                  label={<span>{memberPrefix(number)}Mobile (optional)</span>}
                  countryLabel={`Member ${number} country`}
                  value={member.phone}
                  onChange={(phone) => changeMember(member.key, 'phone', phone)}
                  onBlur={() => onBlurField(name('phone'))}
                  error={errors[name('phone')]}
                />
              </Col>
            </Row>
          </div>
        );
      })}
      {canAdd && (
        <Button
          id={addButtonId}
          type="button"
          variant="outline-primary"
          className="d-flex align-items-center gap-1"
          onMouseDown={(event) => event.preventDefault()}
          onClick={addMember}
        >
          <Plus aria-hidden="true" size={18} />
          Add member
        </Button>
      )}
      {/* No "Add member" and no members yet: say why (no number of people, or the hiker alone). With members, the
          error on the number already says it; a full party has the counter. */}
      {members.length === 0 && (!known || size < 1) && (
        <p className="small text-body-secondary mb-0">Enter the number of people to add members.</p>
      )}
      {members.length === 0 && size === 1 && (
        <p className="small text-body-secondary mb-0">Only you: no other members to add.</p>
      )}
    </fieldset>
  );
}
