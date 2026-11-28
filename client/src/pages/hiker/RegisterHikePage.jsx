import { CalendarDays, Clock, MapPin, Mountain } from 'lucide-react';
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
import { suggestedHikes } from '../../content/hikes.js';
import { useFormErrors } from '../../hooks/useFormErrors.js';
import { routes } from '../../routes.js';
import { isIsoDate, toIsoDate } from '../../utils/dates.js';

const FIELD_IDS = {
  destination: 'hike-destination',
  route: 'hike-route',
  passagePoints: 'hike-passage-points',
  departureAt: 'hike-departure-at',
  expectedReturnAt: 'hike-expected-return-at',
};

const MAX_LENGTH = { destination: 100, route: 500, passagePoints: 500 };

function validDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value ?? '');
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
  if (validDateTime(values.departureAt) && values.departureAt < currentLocalDateTime()) {
    errors.departureAt = 'Departure cannot be in the past';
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

const initialValues = {
  destination: '',
  route: '',
  passagePoints: '',
  departureAt: '',
  expectedReturnAt: '',
};

function hikeServerError(message) {
  if (message.includes('destination')) return { destination: 'Destination is required or is too long' };
  if (message.includes('route')) return { route: 'Route is required or is too long' };
  if (message.includes('passagePoints')) return { passagePoints: 'Passage points are too long' };
  if (message.includes('past') || message.includes('departureAt')) {
    return { departureAt: message.includes('past')
      ? 'Departure cannot be in the past'
      : 'Departure must include a valid date and time' };
  }
  if (message.includes('expected return') || message.includes('expectedReturnAt')) {
    return { expectedReturnAt: 'Expected return must be after departure' };
  }
  return null;
}

export default function RegisterHikePage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [selectedHikeId, setSelectedHikeId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { errors, setErrors, generalError, generalRef, checkOnSubmit, recheck, focusField, showGeneralError } =
    useFormErrors(validateHike, FIELD_IDS);

  function updateValue(event) {
    const { name, value } = event.target;
    const nextValues = { ...values, [name]: value };
    setValues(nextValues);
    if (['destination', 'route', 'passagePoints'].includes(name)) setSelectedHikeId('');
  }

  function selectSuggestedHike(event) {
    const hike = suggestedHikes.find(({ id }) => id === event.target.value);
    setSelectedHikeId(hike?.id ?? '');
    if (!hike) return;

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
    if (submitting || !checkOnSubmit(values)) return;

    setSubmitting(true);
    try {
      const hike = await registerHike({
        destination: values.destination.trim(),
        route: values.route.trim(),
        passagePoints: values.passagePoints.trim() || null,
        departureAt: values.departureAt,
        expectedReturnAt: values.expectedReturnAt,
      });
      navigate(routes.home, { replace: true, state: { hikeRegistered: true, hikeId: hike.id } });
    } catch (err) {
      const field = hikeServerError(err);
      if (field) {
        setErrors({ [field]: err.message });
        focusField(field);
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
                onBlur={() => recheck('destination', values)}
                error={errors.destination}
                characterLimit={MAX_LENGTH.destination}
                required
              />
              <FormField
                id={FIELD_IDS.route}
                name="route"
                label="Route"
                icon={Mountain}
                as="textarea"
                rows={3}
                value={values.route}
                onChange={updateValue}
                onBlur={() => recheck('route', values)}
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
                onBlur={() => recheck('passagePoints', values)}
                error={errors.passagePoints}
                characterLimit={MAX_LENGTH.passagePoints}
              />
              <FormField
                id={FIELD_IDS.departureAt}
                name="departureAt"
                type="datetime-local"
                label="Departure"
                help="Use hut local time. Departure may be this minute, but not earlier."
                icon={CalendarDays}
                value={values.departureAt}
                onChange={updateValue}
                onBlur={() => recheck('departureAt', values)}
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
                onBlur={() => recheck('expectedReturnAt', values)}
                error={errors.expectedReturnAt}
                min={values.departureAt || undefined}
                required
              />
              <Button type="submit" className="w-100 mt-2" disabled={submitting}>
                {submitting ? 'Registering…' : 'Register hike'}
              </Button>
            </Form>
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}
