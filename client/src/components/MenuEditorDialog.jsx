// MH-10 FE1 – menu editor of a slot, opened from the staff week view (SlotsWeekPage): "Add menu" on the open slot
// card, or "Edit menu" in the dialog that shows the menu (MenuViewDialog).
// The editor itself (previous menus, toolbar, text, preview) is MenuEditor, shared with the New slot form (I1).
// "Save menu" sends PUT /api/slots/{id}/menu, "Remove menu" sends null. Only a slot that has not started can get,
// change or lose its menu (PO, MH-10 issue #59): the page opens the editor only for those; if the slot starts while
// the editor is open, the server answers 409 and its message is shown above the form.
// The page mounts the dialog only while it is open, so it starts from the saved menu each time. Only Cancel and
// the close button close it (no backdrop click), so a long text is not lost by a click outside.
// onSaved(slot, removed) receives the slot answered by the server and true when the menu was removed.
import { Save, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import { setSlotMenu } from '../api/slots.js';
import { useFormErrors } from '../hooks/useFormErrors.js';
import ErrorMessage from './ErrorMessage.jsx';
import MenuEditor from './MenuEditor.jsx';
import { formatDate, formatTimeRange } from '../utils/format.js';
import { MENU_MAX_LENGTH } from '../utils/menuFormat.js';

const MENU_ID = 'slot-menu-text';
const FIELD_IDS = { menu: MENU_ID };

function validate({ menu, hadMenu }) {
  const text = menu.trim();
  if (text === '') {
    return { menu: hadMenu ? 'Enter the menu, or press "Remove menu".' : 'Enter the menu.' };
  }
  if (text.length > MENU_MAX_LENGTH) return { menu: `The menu must be ${MENU_MAX_LENGTH} characters or fewer.` };
  return {};
}

export default function MenuEditorDialog({ slot, onHide, onSaved }) {
  const id = useId();
  const titleId = `${id}-title`;
  const hadMenu = Boolean(slot.menu);
  const [menu, setMenu] = useState(slot.menu || '');
  const [saving, setSaving] = useState(false);
  // "Remove menu" asks first: the footer shows "Remove the menu of this slot?" with Keep it / Yes, remove.
  const [confirmRemove, setConfirmRemove] = useState(false);
  const keepRef = useRef(null);
  // The question replaces the buttons, so the focus goes to "Keep it" (the safe choice).
  useEffect(() => {
    if (confirmRemove) keepRef.current?.focus();
  }, [confirmRemove]);
  const { errors, generalError, generalRef, checkOnSubmit, recheck, showGeneralError } = useFormErrors(
    validate,
    FIELD_IDS,
  );

  async function save(newMenu) {
    setSaving(true);
    try {
      const updated = await setSlotMenu(slot.id, newMenu);
      onSaved(updated, newMenu === null);
    } catch (error) {
      setSaving(false);
      setConfirmRemove(false);
      showGeneralError(error.message);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || !checkOnSubmit({ menu, hadMenu })) return;
    await save(menu.trim());
  }

  return (
    <Modal show centered size="lg" backdrop="static" onHide={() => !saving && onHide()} aria-labelledby={titleId}>
      <Form noValidate onSubmit={submit}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h2" id={titleId} className="h4">
            {hadMenu ? 'Edit menu' : 'Add menu'}
            <span className="d-block fs-6 fw-normal text-body-secondary mt-1">
              {slot.label}, {formatDate(slot.date)}, {formatTimeRange(slot.startTime, slot.endTime)}
            </span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <ErrorMessage message={generalError} ref={generalRef} />

          <MenuEditor
            id={MENU_ID}
            slotId={slot.id}
            value={menu}
            onChange={setMenu}
            onBlur={() => recheck('menu', { menu, hadMenu })}
            error={errors.menu}
            disabled={saving}
          />
        </Modal.Body>
        {confirmRemove ? (
          <Modal.Footer className="justify-content-between">
            <p className="mb-0 fw-semibold">Remove the menu of this slot?</p>
            <div className="d-flex gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                disabled={saving}
                ref={keepRef}
                onClick={() => setConfirmRemove(false)}
              >
                Keep it
              </Button>
              <Button
                type="button"
                variant="danger"
                className="d-inline-flex align-items-center gap-1"
                disabled={saving}
                onClick={() => save(null)}
              >
                <Trash2 aria-hidden="true" size={18} />
                {saving ? 'Removing…' : 'Yes, remove'}
              </Button>
            </div>
          </Modal.Footer>
        ) : (
          <Modal.Footer className="justify-content-between">
            <div>
              {hadMenu && (
                <Button
                  type="button"
                  variant="outline-danger"
                  className="d-inline-flex align-items-center gap-1"
                  disabled={saving}
                  onClick={() => setConfirmRemove(true)}
                >
                  <Trash2 aria-hidden="true" size={18} />
                  Remove menu
                </Button>
              )}
            </div>
            <div className="d-flex gap-2">
              <Button type="button" variant="outline-secondary" disabled={saving} onClick={onHide}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                className="d-inline-flex align-items-center gap-1"
                disabled={saving}
              >
                <Save aria-hidden="true" size={18} />
                {saving ? 'Saving…' : 'Save menu'}
              </Button>
            </div>
          </Modal.Footer>
        )}
      </Form>
    </Modal>
  );
}
