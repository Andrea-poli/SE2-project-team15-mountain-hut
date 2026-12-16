// MH-23 FE2 – the dialog of My hikes that gives or changes the party of a planned hike: PUT /api/hikes/:id/party.
// The same fields and checks as Register a hike (HikePartyFields, utils/hikeParty.js), filled with the saved party;
// emptying the number of people removes the party. Cancel, Escape and the close button change nothing; while saving
// the dialog cannot be closed.
// 409 (the hike has started or is completed meanwhile) and 404 (gone): the message stays in the dialog, Save is
// disabled and onStale() lets the page read the list again. Any other error stays here and can be tried again.
// Save with the saved party unchanged sends nothing and says "Nothing to change" (as Change booking); while the party
// differs from the saved one (and not while saving), a refresh or closing the tab asks first.
// onSaved(hike) receives the hike returned by the server, with its new party. The page mounts the dialog only while
// it is open, so it starts fresh each time, and it moves the focus itself when the dialog closes.
import { CalendarDays, Info, MapPin, Save } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import { updateHikeParty } from '../../api/hikes.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import HikePartyFields from '../../components/HikePartyFields.jsx';
import { useFormErrors } from '../../hooks/useFormErrors.js';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning.js';
import {
  isSameParty,
  parsePartySize,
  partyFieldIds,
  partyFromHike,
  partyUpdateFields,
  validateParty,
} from '../../utils/hikeParty.js';

export default function EditPartyDialog({ hike, schedule, onHide, onSaved, onStale }) {
  const titleId = `${useId()}-title`;
  const idPrefix = `edit-party-${hike.id}`;
  const [saved] = useState(() => partyFromHike(hike));
  const [party, setParty] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [nothingToChange, setNothingToChange] = useState(false);
  // The 409 / 404 message ({ message }): saving again cannot work.
  const [stale, setStale] = useState(null);
  const staleRef = useRef(null);
  const fieldIds = partyFieldIds(idPrefix, party);
  const { errors, setErrors, generalError, generalRef, checkOnSubmit, recheck, focusField, showGeneralError } =
    useFormErrors(validateParty, fieldIds);
  const changed = !isSameParty(party, saved);
  // Not while saving: on success the dialog closes, and the warning goes with it.
  useUnsavedChangesWarning(changed && !saving);

  // Once the 409 / 404 message is on screen (Save is disabled by then), move the focus to it.
  useEffect(() => {
    if (stale) staleRef.current?.focus();
  }, [stale]);

  /** As in Register a hike: too many members shows on the number at once; otherwise only a shown error is checked. */
  function changeParty(nextParty) {
    setParty(nextParty);
    setNothingToChange(false);
    const size = parsePartySize(nextParty.partySize);
    if (size !== null && !Number.isNaN(size) && nextParty.members.length > size - 1) {
      setErrors((current) => ({ ...current, partySize: validateParty(nextParty).partySize }));
    } else {
      recheck('partySize', nextParty);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || stale) return;
    setNothingToChange(false);
    if (!checkOnSubmit(party)) return;
    if (!changed) {
      setNothingToChange(true);
      return;
    }
    setSaving(true);
    try {
      onSaved(await updateHikeParty(hike.id, partyUpdateFields(party)));
    } catch (err) {
      setSaving(false);
      if (err.status === 409 || err.status === 404) {
        setStale({ message: err.message });
        onStale();
      } else if (err.status === 400) {
        // The server refused what the client accepts: the field the client check points at, else the message.
        const fieldErrors = validateParty(party);
        const field = Object.keys(fieldIds).find((name) => fieldErrors[name]);
        if (field) {
          setErrors({ [field]: fieldErrors[field] });
          focusField(field);
        } else {
          showGeneralError(err.message);
        }
      } else {
        showGeneralError(err.message);
      }
    }
  }

  return (
    // While saving, Escape, the backdrop and the close button do not close the dialog.
    <Modal show centered restoreFocus={false} onHide={() => !saving && onHide()} aria-labelledby={titleId}>
      <Form noValidate onSubmit={submit}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h2" id={titleId} className="h4">
            Edit party: {hike.destination}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <ErrorMessage message={stale?.message} ref={staleRef} />
          <ErrorMessage message={generalError} ref={generalRef} />
          <div className="d-grid gap-1 mb-3">
            <div className="d-flex align-items-start gap-2 fw-semibold">
              <MapPin aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
              {hike.destination}
            </div>
            <div className="d-flex align-items-start gap-2">
              <CalendarDays aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
              {schedule}
            </div>
          </div>
          <p className="small text-body-secondary">
            You can change the party until the departure. Leave the number of people empty to remove the party.
          </p>
          <HikePartyFields
            idPrefix={idPrefix}
            value={party}
            onChange={changeParty}
            errors={errors}
            onBlurField={(name) => recheck(name, party)}
          />
        </Modal.Body>
        <Modal.Footer className="flex-wrap">
          <p role="status" className="flex-grow-1 d-flex align-items-center gap-2 mb-0 text-body-secondary">
            {nothingToChange && (
              <>
                <Info aria-hidden="true" size={18} className="flex-shrink-0" />
                Nothing to change
              </>
            )}
          </p>
          <Button type="button" variant="outline-secondary" disabled={saving} onClick={onHide}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="d-inline-flex align-items-center gap-2"
            disabled={saving || stale !== null}
            onMouseDown={(event) => event.preventDefault()}
          >
            <Save aria-hidden="true" size={18} />
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
