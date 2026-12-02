// A dialog that asks before an action that cannot be undone (MH-08 cancel booking, MH-22 complete hike).
// "Keep" (focused when it opens), Escape and the close button change nothing; while sending nothing closes it.
// `onConfirm` sends the request and resolves to what the page needs (handed to `onDone`). When it fails, the error
// is shown in the dialog (focused) and `onError(error)` is called: it returns true when trying again cannot work
// (e.g. 409 / 404, the item changed meanwhile), so the confirm button is disabled. The page mounts the dialog only
// while it is open, so it starts fresh each time, and it moves the focus itself when the dialog closes.
import { useEffect, useId, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import ErrorMessage from './ErrorMessage.jsx';

export default function ConfirmDialog({
  title,
  children,
  keepLabel,
  confirmLabel,
  sendingLabel,
  confirmIcon: ConfirmIcon,
  confirmVariant,
  onConfirm,
  onDone,
  onError,
  onHide,
}) {
  const titleId = `${useId()}-title`;
  const [sending, setSending] = useState(false);
  // The error of the last try ({ message }: a new object each time, so the same message is focused again).
  const [error, setError] = useState(null);
  // Trying again cannot work (onError said so).
  const [stale, setStale] = useState(false);
  const errorRef = useRef(null);

  // Once the error is on screen, move the focus to it so screen readers read it.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function confirm() {
    if (sending || stale) return;
    setSending(true);
    setError(null);
    try {
      onDone(await onConfirm());
    } catch (err) {
      setSending(false);
      setError({ message: err.message });
      if (onError(err)) setStale(true);
    }
  }

  return (
    // While sending, Escape, the backdrop and the close button do not close the dialog.
    <Modal show centered restoreFocus={false} onHide={() => !sending && onHide()} aria-labelledby={titleId}>
      <Modal.Header closeButton={!sending}>
        <Modal.Title as="h2" id={titleId} className="h4">
          {title}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <ErrorMessage message={error?.message} ref={errorRef} />
        {children}
      </Modal.Body>
      <Modal.Footer className="flex-wrap">
        {/* autoFocus: the safe choice has the focus when the dialog opens. */}
        <Button variant="outline-secondary" disabled={sending} onClick={onHide} autoFocus>
          {keepLabel}
        </Button>
        <Button
          variant={confirmVariant}
          className="d-inline-flex align-items-center gap-2"
          disabled={sending || stale}
          onClick={confirm}
        >
          <ConfirmIcon aria-hidden="true" size={18} />
          {sending ? sendingLabel : confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
