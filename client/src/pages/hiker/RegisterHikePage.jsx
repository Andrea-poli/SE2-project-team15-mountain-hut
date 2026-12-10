import { CalendarDays, Clock, MapPin, Mountain, Footprints } from 'lucide-react';
import { useState } from 'react';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import Row from 'react-bootstrap/Row';
import { useNavigate } from 'react-router';
import { registerHike } from '../../api/hikes.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import FieldLabel from '../../components/FieldLabel.jsx';
import FormField from '../../components/FormField.jsx';
import HikePartyFields from '../../components/HikePartyFields.jsx';
import { suggestedHikes } from '../../content/hikes.js';
import { useFormErrors } from '../../hooks/useFormErrors.js';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning.js';
import { routes } from '../../routes.js';
import { isIsoDate, toIsoDate } from '../../utils/dates.js';
import {
  EMPTY_PARTY,
  parsePartySize,
  partyFieldIds,
  partyRequestFields,
  validateParty,
} from '../../utils/hikeParty.js';

const FIELD_IDS = {
  destination: 'hike-destination',
  route: 'hike-route',
  passagePoints: 'hike-passage-points',
  departureAt: 'hike-departure-at',
  expectedReturnAt: 'hike-expected-return-at',
};

const MAX_LENGTH = { destination: 100, route: 500, passagePoints: 500 };

/** `value` is always a string: the values of the form start as ''. */
function validDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  return (
    isIsoDate(`${yearText}-${monthText}-${dayText}`) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  );
}

function currentLocalDateTime() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${toIsoDate(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function validateHike(values) {
  const errors = {};
  const destination = values.destination.trim();
  if (!destination) errors.destination = 'Destination is required';
  else if (destination.length > MAX_LENGTH.destination) {
    errors.destination = 'Destination must be 100 characters or fewer';
  }

  const route = values.route.trim();
  if (!route) errors.route = 'Route is required';
  else if (route.length > MAX_LENGTH.route) {
    errors.route = 'Route must be 500 characters or fewer';
  }

  if (values.passagePoints.trim().length > MAX_LENGTH.passagePoints) {
    errors.passagePoints = 'Passage points must be 500 characters or fewer';
  }

  if (!validDateTime(values.departureAt)) errors.departureAt = 'Departure must include a valid date and time';
  if (!validDateTime(values.expectedReturnAt)) {
    errors.expectedReturnAt = 'Expected return must include a valid date and time';
  }
  // PO issue #62: a hike is registered before it starts, so the current minute is refused too.
  if (validDateTime(values.departureAt) && values.departureAt <= currentLocalDateTime()) {
    errors.departureAt = 'Departure must be in the future';
  }
  if (
    validDateTime(values.departureAt) &&
    validDateTime(values.expectedReturnAt) &&
    values.expectedReturnAt <= values.departureAt
  ) {
    errors.expectedReturnAt = 'Expected return must be after departure';
  }
  return errors;
}

/** The whole form: the hike fields (validateHike) and its party (`values.party`, utils/hikeParty.js). */
function validateForm(values) {
  return { ...validateHike(values), ...validateParty(values.party) };
}

const initialValues = {
  destination: '',
  route: '',
  passagePoints: '',
  departureAt: '',
  expectedReturnAt: '',
};

export default function RegisterHikePage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [selectedHikeId, setSelectedHikeId] = useState('');
  const [party, setParty] = useState(EMPTY_PARTY);
  const [submitting, setSubmitting] = useState(false);
  // Form order: the hike fields, then the number of people and each member's fields.
  const fieldIds = { ...FIELD_IDS, ...partyFieldIds('hike', party) };
  const form = { ...values, party };
  const { errors, setErrors, generalError, generalRef, checkOnSubmit, recheck, focusField, showGeneralError } =
    useFormErrors(validateForm, fieldIds);
  const partyGiven = party.partySize !== '' || party.members.length > 0;
  useUnsavedChangesWarning((Object.values(values).some(Boolean) || partyGiven) && !submitting);

  function updateValue(event) {
    const { name, value } = event.target;
    const nextValues = { ...values, [name]: value };
    setValues(nextValues);
  }

  /**
   * A number of people lower than the members already added shows "too many members" on the number at once (the
   * members are never removed: the hiker chooses what to change). Any other party change checks the number again
   * only when it already shows an error, so raising the number or removing a member clears it. The other errors of
   * the party appear on submit, as in the rest of the form.
   */
  function changeParty(nextParty) {
    setParty(nextParty);
    const nextForm = { ...values, party: nextParty };
    const size = parsePartySize(nextParty.partySize);
    if (size !== null && !Number.isNaN(size) && nextParty.members.length > size - 1) {
      setErrors((current) => ({ ...current, partySize: validateForm(nextForm).partySize }));
    } else {
      recheck('partySize', nextForm);
    }
  }

  function selectSuggestedHike(event) {
    const hike = suggestedHikes.find(({ id }) => id === event.target.value);
    setSelectedHikeId(hike?.id ?? '');
    if (!hike) {
      if (selectedHikeId) {
        setValues((current) => ({ ...current, destination: '', route: '', passagePoints: '' }));
      }
      return;
    }

    const nextValues = {
      ...values,
      destination: hike.destination,
      route: hike.route,
      passagePoints: hike.passagePoints ?? '',
    };
    setValues(nextValues);
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting || !checkOnSubmit(form)) return;

    setSubmitting(true);
    try {
      const hike = await registerHike({
        destination: values.destination.trim(),
        route: values.route.trim(),
        passagePoints: values.passagePoints.trim() || null,
        departureAt: values.departureAt,
        expectedReturnAt: values.expectedReturnAt,
        ...partyRequestFields(party),
      });
      navigate(routes.myHikes, { replace: true, state: { hikeRegistered: true, hike } });
    } catch (err) {
      if (err.status === 400) {
        const fieldErrors = validateForm(form);
        const field = Object.keys(fieldIds).find((name) => fieldErrors[name]);
        if (field) {
          setErrors({ [field]: fieldErrors[field] });
          focusField(field);
        } else {
          showGeneralError(err.message);
        }
      } else if (err.status === 409) {
        // PO issue #62: the hike overlaps another of the hiker's hikes; the times are what to change.
        setErrors({ departureAt: err.message });
        focusField('departureAt');
      } else {
        showGeneralError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Row className="justify-content-center">
      <Col md={9} lg={7}>
        <title>Register a hike – Mountain Hut</title>
        <Card>
          <Card.Body className="p-4">
            <h1 className="mb-2">Register a hike</h1>
            <p className="mb-4">
              Share your planned route and expected return time with the hut before you leave.
            </p>
            <ErrorMessage message={generalError} ref={generalRef} />
            <Form noValidate onSubmit={submit}>
              <Form.Group controlId="hike-suggestion" className="mb-3">
                <FieldLabel icon={Mountain}>Suggested hike (optional)</FieldLabel>
                <Form.Select
                  value={selectedHikeId}
                  onChange={selectSuggestedHike}
                  aria-describedby="hike-suggestion-help"
                >
                  <option value="">Choose a suggested hike</option>
                  {suggestedHikes.map((hike) => (
                    <option key={hike.id} value={hike.id}>
                      {hike.label}
                    </option>
                  ))}
                </Form.Select>
                <Form.Text id="hike-suggestion-help" className="d-block">
                  Selecting a hike fills in its destination and route. You can edit them, then enter your own times.
                </Form.Text>
              </Form.Group>
              <FormField
                id={FIELD_IDS.destination}
                name="destination"
                label="Destination"
                icon={MapPin}
                value={values.destination}
                onChange={updateValue}
                onBlur={() => recheck('destination', form)}
                error={errors.destination}
                characterLimit={MAX_LENGTH.destination}
                required
              />
              <FormField
                id={FIELD_IDS.route}
                name="route"
                label="Route"
                icon={Footprints}
                as="textarea"
                rows={3}
                value={values.route}
                onChange={updateValue}
                onBlur={() => recheck('route', form)}
                error={errors.route}
                characterLimit={MAX_LENGTH.route}
                required
              />
              <FormField
                id={FIELD_IDS.passagePoints}
                name="passagePoints"
                label="Passage points (optional)"
                icon={MapPin}
                as="textarea"
                rows={2}
                value={values.passagePoints}
                onChange={updateValue}
                onBlur={() => recheck('passagePoints', form)}
                error={errors.passagePoints}
                characterLimit={MAX_LENGTH.passagePoints}
              />
              <FormField
                id={FIELD_IDS.departureAt}
                name="departureAt"
                type="datetime-local"
                label="Departure"
                help="Use hut local time. The departure must be in the future."
                icon={CalendarDays}
                value={values.departureAt}
                onChange={updateValue}
                onBlur={() => recheck('departureAt', form)}
                error={errors.departureAt}
                min={currentLocalDateTime()}
                required
              />
              <FormField
                id={FIELD_IDS.expectedReturnAt}
                name="expectedReturnAt"
                type="datetime-local"
                label="Expected return"
                help="This must be after your departure."
                icon={Clock}
                value={values.expectedReturnAt}
                onChange={updateValue}
                onBlur={() => recheck('expectedReturnAt', form)}
                error={errors.expectedReturnAt}
                min={values.departureAt || undefined}
                required
              />
              <HikePartyFields
                idPrefix="hike"
                value={party}
                onChange={changeParty}
                errors={errors}
                onBlurField={(name) => recheck(name, form)}
              />
              <Button
                type="submit"
                className="w-100 mt-2"
                disabled={submitting}
                onMouseDown={(e) => e.preventDefault()}
              >
                {submitting ? 'Registering…' : 'Register hike'}
              </Button>
            </Form>
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}
