// MH-13 FE2: change a staff reservation using the slot booking passed from the slot page.
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import Row from 'react-bootstrap/Row';
import { generatePath, Link, useLocation, useNavigate, useParams } from 'react-router';
import { changeStaffBooking, getSlotBookings } from '../../api/staff.js';
import { listSlots } from '../../api/slots.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import Loading from '../../components/Loading.jsx';
import PartyRequirements from '../../components/PartyRequirements.jsx';
import SlotPicker from '../../components/SlotPicker.jsx';
import { useFormErrors } from '../../hooks/useFormErrors.js';
import { routes } from '../../routes.js';
import { allocateSeats, reallocateSeats } from '../../utils/booking.js';
import { formatDateWithYear, formatTimeRange } from '../../utils/format.js';
import { slotPickerFieldIds, validateSlotPicker } from '../../utils/slotPicker.js';
import { areRequirementsValid } from '../../utils/validation.js';

const ID_PREFIX = 'staff-change-reservation';
const FIELD_IDS = slotPickerFieldIds(ID_PREFIX);

function slotUrl(slot) {
  return `${generatePath(routes.staffSlot, { id: slot.id })}?week=${slot.date}`;
}

function getBookingState(slot) {
  if (slot.past) {
    return 'started';
  }
  if (slot.status === 'closed' || slot.freeSeats === 0) {
    return 'full';
  }
  return 'bookable';
}

function loadStaffSlots(date) {
  return listSlots(date, date).then((slots) =>
    slots.map((slot) => ({
      id: slot.id,
      label: slot.label,
      startTime: slot.startTime,
      endTime: slot.endTime,
      bookingState: getBookingState(slot),
    })),
  );
}

function requirementRows(requirements) {
  return (requirements ?? []).map((requirement, index) => ({
    id: `saved-${index}`,
    hasAllergies: requirement.hasAllergies,
    description: requirement.description ? requirement.description.trim() : '',
  }));
}

function cleanRequirements(rows) {
  return rows.map(({ hasAllergies, description }) => ({ hasAllergies, description: description.trim() }));
}

function sameRequirements(first, second) {
  return first.length === second.length &&
    first.every((item, index) =>
      item.hasAllergies === second[index].hasAllergies &&
      item.description.trim() === second[index].description.trim(),
    );
}

function validateChange(values, maximumPartySize) {
  const errors = validateSlotPicker(values);
  const partySize = Number(String(values.partySize).trim());
  if (!errors.partySize && partySize > maximumPartySize) {
    errors.partySize = 'Not enough seats available for this party.';
  }
  return errors;
}

function partySizeHint(value, originalSize) {
  const partySize = Number(value);
  if (!Number.isInteger(partySize) || partySize < 1) return `was ${originalSize}`;
  if (partySize > originalSize) return `was ${originalSize} · ${partySize - originalSize} added`;
  if (partySize < originalSize) return `was ${originalSize} · ${originalSize - partySize} removed`;
  return `was ${originalSize} · no change`;
}

/** Calculates the seating preview with the contract allocation rule, releasing the current booking's seats first. */
function seatPreview(slot, booking, partySize, sameSlot) {
  if (!slot || !Number.isInteger(partySize) || partySize < 1) return null;
  return sameSlot
    ? reallocateSeats(slot.tables, booking.tables, partySize)
    : allocateSeats(slot.tables, partySize);
}

function seatingText(allocation, booking, sameSlot) {
  if (!allocation) return '';
  const previous = new Map(
    sameSlot ? booking.tables.map((table) => [table.slotTableId, table.seats]) : [],
  );
  return allocation
    .map(({ slotTableId, tableName, seats }) => {
      const oldSeats = previous.get(slotTableId) ?? 0;
      const oldSeatsIndication = oldSeats !== seats ? ` (was ${oldSeats})` : '';
      return tableName + ': ' + seats + oldSeatsIndication;
    })
    .join(', ');
}

function ReservationSummary({ booking }) {
  const hikerName = [booking.hiker.firstName, booking.hiker.lastName].filter(Boolean).join(' ');
  return (
    <div className="p-3 mb-4 rounded-3 border bg-body">
      <p className="d-flex flex-wrap align-items-center gap-2 mb-1">
        <strong>{hikerName}</strong>
        {booking.hiker.temporary && (
          <span className="badge rounded-pill bg-secondary-subtle text-body">Temporary</span>
        )}
        <span>{booking.hiker.phone || 'Phone not provided'}</span>
      </p>
      <p className="mb-0">
        {formatDateWithYear(booking.slot.date)} · {booking.slot.label} ·{' '}
        {formatTimeRange(booking.slot.startTime, booking.slot.endTime)}
      </p>
    </div>
  );
}

/** Renders the browser's number input controls, the party-size change hint, and any validation error. */
function PartySizeStepper({ value, originalSize, error, onChange, onBlur }) {
  return (
    <Form.Group controlId={FIELD_IDS.partySize} className="mb-4">
      <Form.Label className="fw-semibold">Number of people</Form.Label>
      <Form.Control
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        isInvalid={Boolean(error)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${FIELD_IDS.partySize}-error` : `${FIELD_IDS.partySize}-hint`}
        className="text-center w-auto"
      />
      <Form.Text id={`${FIELD_IDS.partySize}-hint`} className="d-block">
        {partySizeHint(value, originalSize)}
      </Form.Text>
      {error && (
        <Form.Control.Feedback type="invalid" id={`${FIELD_IDS.partySize}-error`} className="d-block">
          {error}
        </Form.Control.Feedback>
      )}
    </Form.Group>
  );
}

function ChangeReservationForm({ booking, originalSlot }) {
  const navigate = useNavigate();
  const [value, setValue] = useState(() => ({
    date: booking.slot.date,
    slotId: booking.slot.id,
    partySize: String(booking.partySize),
  }));
  const [rows, setRows] = useState(() => requirementRows(booking.requirements));
  const [requirementSubmitAttempt, setRequirementSubmitAttempt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [targetResult, setTargetResult] = useState({
    slotId: booking.slot.id,
    data: { slot: originalSlot },
    error: null,
  });
  const requirementsRef = useRef(null);

  useEffect(() => {
    if (!value.slotId || value.slotId === booking.slot.id) return undefined;

    let cancelled = false;
    getSlotBookings(value.slotId).then(
      (data) => {
        if (!cancelled) setTargetResult({ slotId: value.slotId, data, error: null });
      },
      (error) => {
        if (!cancelled) setTargetResult({ slotId: value.slotId, data: null, error: error.message });
      },
    ).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [booking.slot.id, value.slotId]);

  const isSameSlot = value.slotId === booking.slot.id;
  const targetSlot = isSameSlot
    ? originalSlot
    : targetResult.slotId === value.slotId
      ? targetResult.data?.slot
      : null;
  const freeSeats = targetSlot?.tables.reduce((total, table) => total + table.freeSeats, 0) ?? 0;
  const maximumPartySize = targetSlot
    ? freeSeats + (isSameSlot ? booking.partySize : 0)
    : Number.MAX_SAFE_INTEGER;
  const validationErrors = validateChange(value, maximumPartySize);
  const { errors, setErrors, generalError, generalRef, checkOnSubmit, recheck, focusField, showGeneralError } =
    useFormErrors((values) => validateChange(values, maximumPartySize), FIELD_IDS);
  const shownErrors = { ...validationErrors, ...errors };
  const partySize = Number(String(value.partySize).trim());
  const preview = seatPreview(targetSlot, booking, partySize, isSameSlot);
  const previewText = seatingText(preview, booking, isSameSlot);
  const requirementsValid = areRequirementsValid(rows);
  const changedRequirements = !sameRequirements(cleanRequirements(rows), booking.requirements ?? []);
  const hasChanges = value.slotId !== booking.slot.id ||
    partySize !== booking.partySize ||
    changedRequirements;
  const targetLoading = !isSameSlot && Boolean(value.slotId && targetResult.slotId !== value.slotId);
  const targetError = !isSameSlot && targetResult.slotId === value.slotId ? targetResult.error : null;
  let seatingPreview;
  if (targetLoading) {
    seatingPreview = <Loading />;
  } else if (previewText) {
    seatingPreview = <p aria-live="polite" className="mb-2">{previewText}</p>;
  } else {
    seatingPreview = <p className="mb-2 text-body-secondary">No seating preview available.</p>;
  }
  const isValid = Boolean(targetSlot) && !targetLoading && !targetError &&
    Object.keys(shownErrors).length === 0 && requirementsValid;

  function updateValue(field, fieldValue) {
    setValue((current) => ({ ...current, [field]: fieldValue }));
    setErrors({});
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    const fieldsValid = checkOnSubmit(value);
    const validRequirements = areRequirementsValid(rows);
    setRequirementSubmitAttempt((attempt) => attempt + 1);
    if (!fieldsValid || !validRequirements) {
      if (fieldsValid && !validRequirements) requirementsRef.current?.focusFirstEmptyDescription();
      return;
    }
    if (!hasChanges) return;
    if (!targetSlot || targetLoading || targetError || !preview) {
      showGeneralError(targetError || 'Choose a slot with enough free seats.');
      return;
    }

    const change = {};
    if (value.slotId !== booking.slot.id) change.slotId = value.slotId;
    if (partySize !== booking.partySize) change.partySize = partySize;
    if (changedRequirements) change.requirements = cleanRequirements(rows);

    setSubmitting(true);
    try {
      const saved = await changeStaffBooking(booking.id, change);
      const hikerName = [saved.hiker.firstName, saved.hiker.lastName].filter(Boolean).join(' ');
      const reservationChanged = saved.hiker.temporary
        ? `${hikerName}'s reservation was changed.`
        : `${hikerName} was emailed about the reservation change.`;
      void navigate(`${slotUrl(saved.slot)}`, { replace: true, state: { reservationChanged } });
    } catch (error) {
      if (error.status === 409 && /seats/i.test(error.message)) {
        setErrors({ partySize: error.message });
        focusField('partySize');
      } else {
        showGeneralError(error.message);
      }
      setSubmitting(false);
    }
  }

  return (
    <Form noValidate onSubmit={handleSubmit}>
      <ErrorMessage message={generalError} ref={generalRef} />
      {targetError && <Alert variant="danger">{targetError}</Alert>}
      <SlotPicker
        idPrefix={ID_PREFIX}
        value={value}
        onChange={(next) => {
          setValue(next);
          setErrors({});
        }}
        errors={shownErrors}
        onBlurField={(name) => recheck(name, value)}
        currentSlotId={booking.slot.id}
        untilStart
        showPartySize={false}
        loadSlots={loadStaffSlots}
        legend="Date and time"
      />
      <PartySizeStepper
        value={value.partySize}
        originalSize={booking.partySize}
        error={shownErrors.partySize}
        onChange={(partySizeValue) => updateValue('partySize', partySizeValue)}
        onBlur={() => recheck('partySize', value)}
      />

      <section className="mb-4" aria-labelledby="seating-preview-heading">
        <h2 id="seating-preview-heading" className="h5">Tables after saving</h2>
        {seatingPreview}
        <p className="small text-body-secondary mb-0">
          Seats are reassigned when you save
        </p>
      </section>

      <PartyRequirements
        ref={requirementsRef}
        value={rows}
        onChange={(next) => {
          setRows(next);
          setErrors({});
        }}
        submitAttempt={requirementSubmitAttempt}
      />

      <div className="d-flex flex-column flex-sm-row justify-content-end gap-2">
        <Link to={slotUrl(booking.slot)} className="btn btn-outline-secondary d-inline-flex align-items-center gap-2">
          <ArrowLeft aria-hidden="true" size={18} />
          Cancel
        </Link>
        <Button type="submit" disabled={!isValid || !hasChanges || submitting}>
          {submitting ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </Form>
  );
}

export default function StaffChangeReservationPage() {
  const { id } = useParams();
  const location = useLocation();
  const booking = location.state?.booking;
  const slot = location.state?.slot;
  const backLink = slot ? slotUrl(slot) : routes.staffSlots;

  let reservationContent;
  if (booking && slot && String(booking.id) === id) {
    if (slot.past) {
      reservationContent = (
        <Alert variant="warning">
          Reservations can be changed only until the slot starts.
        </Alert>
      );
    } else {
      reservationContent = (
        <>
          <ReservationSummary booking={booking} />
          <ChangeReservationForm booking={booking} originalSlot={slot} />
        </>
      );
    }
  } else {
    reservationContent = (
      <ErrorMessage message="Reservation details are unavailable. Open the reservation from its slot page." />
    );
  }

  return (
    <Row className="justify-content-center">
      <Col lg={9} xl={8}>
        <Card>
          <Card.Body className="p-4">
            <Link to={backLink} className="btn btn-outline-secondary d-inline-flex align-items-center gap-2 mb-3">
              <ArrowLeft aria-hidden="true" size={18} />
              Back to {slot ? `${slot.label} · ${formatDateWithYear(slot.date)}` : 'the slot'}
            </Link>
            <title>Change reservation – Mountain Hut</title>
            <h1 className="mb-4">Change reservation</h1>
            {reservationContent}
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}
