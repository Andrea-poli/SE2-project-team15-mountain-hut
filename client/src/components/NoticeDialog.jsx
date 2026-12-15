// An alert dialog that needs no answer, only to be read (MH-24: hiker overdue, hiker back safely).
// role alertdialog, labelled by the title and described by the body; the main button has the focus when it opens,
// the focus goes back where it was when it closes. Escape does what the "close" button does (`onClose`), or the
// main button when there is none; a click on the backdrop does nothing (an alert is not closed by chance).
// Colours from the theme: `variant` is danger or primary.
import { useId } from 'react';
import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';

// react-bootstrap's Modal always writes role="dialog" and has no prop for it: the element is changed once, when the
// dialog enters (React does not write the role again, its value never changes).
const asAlertDialog = (node) => node.setAttribute('role', 'alertdialog');

export default function NoticeDialog({
  variant,
  icon: Icon,
  title,
  children,
  actionLabel,
  onAction,
  closeLabel,
  onClose,
}) {
  const id = useId();
  const titleId = `${id}-title`;
  const bodyId = `${id}-body`;

  return (
    <Modal
      show
      centered
      backdrop="static"
      onEnter={asAlertDialog}
      onHide={onClose ?? onAction}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
    >
      <Modal.Header>
        <Modal.Title as="h2" id={titleId} className="h4 d-flex align-items-center gap-2">
          <Icon aria-hidden="true" size={24} className={`flex-shrink-0 text-${variant}`} />
          {title}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body id={bodyId} className="text-break">
        {children}
      </Modal.Body>
      <Modal.Footer className="flex-wrap">
        {closeLabel && (
          <Button variant="outline-secondary" onClick={onClose}>
            {closeLabel}
          </Button>
        )}
        <Button variant={variant} onClick={onAction} autoFocus>
          {actionLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
