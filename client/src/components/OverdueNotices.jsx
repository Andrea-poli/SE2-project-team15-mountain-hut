// MH-24 FE1/FE3 – the popups of the staff pages: "Hiker overdue" (mockup UI-7) and "Hiker back safely" (PO
// clarification). Mounted once in PageLayout, which stays mounted across the pages; it reads /overdue only for
// staff (employee, warden), never for guests and hikers. One dialog at a time: the returns first, then the overdue
// hikes. What is shown, dismissed and remembered: hooks/useOverdueNotices.js.
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { hasRole } from '../auth/roles.js';
import { useAuth } from '../auth/useAuth.js';
import { forgetOverdueNotices, useOverdueNotices } from '../hooks/useOverdueNotices.js';
import { routes } from '../routes.js';
import { formatDateTime } from '../utils/format.js';
import NoticeDialog from './NoticeDialog.jsx';

const nameOf = ({ hiker }) => `${hiker.firstName} ${hiker.lastName}`;
const count = (n, one, many) => (n === 1 ? one : `${n} ${many}`);

function OverdueText({ hike }) {
  const { hoursLate, level, lastEmailedLevel } = hike.overdue;
  return (
    <li>
      <p className="mb-1">
        <strong>{nameOf(hike)}</strong>
        {hike.partySize > 1 && ` (party of ${hike.partySize})`} has not confirmed the safe arrival: {hoursLate} hours
        late (expected back {formatDateTime(hike.expectedReturnAt)}, {hike.destination}).
      </p>
      {lastEmailedLevel === level && (
        <p className="mb-0 text-body-secondary">The warden has been emailed.</p>
      )}
    </li>
  );
}

function ReturnedText({ hike }) {
  return (
    <li>
      <strong>{nameOf(hike)}</strong> has confirmed the safe arrival ({hike.destination}, expected back{' '}
      {formatDateTime(hike.expectedReturnAt)}). The alerts have stopped.
    </li>
  );
}

function StaffNotices({ userId }) {
  const navigate = useNavigate();
  const { returned, overdue, othersCount, dismiss, acknowledgeReturns } = useOverdueNotices(userId);

  // "Open Active hikes" dismisses the hikes shown, as "Dismiss" does.
  function openActiveHikes() {
    dismiss();
    navigate(routes.staffActiveHikes);
  }

  // key: each notice is a new dialog, so its main button gets the focus.
  if (returned.length > 0) {
    return (
      <NoticeDialog
        key="returned"
        variant="primary"
        icon={CircleCheck}
        title={count(returned.length, 'Hiker back safely', 'hikers back safely')}
        actionLabel="OK"
        onAction={acknowledgeReturns}
      >
        <ul className="list-unstyled d-grid gap-3 mb-0">
          {returned.map((hike) => (
            <ReturnedText key={hike.id} hike={hike} />
          ))}
        </ul>
      </NoticeDialog>
    );
  }
  if (overdue.length === 0) return null;
  return (
    <NoticeDialog
      key="overdue"
      variant="danger"
      icon={TriangleAlert}
      title={count(overdue.length, 'Hiker overdue', 'hikers overdue')}
      actionLabel="Open Active hikes"
      onAction={openActiveHikes}
      closeLabel="Dismiss"
      onClose={dismiss}
    >
      <ul className="list-unstyled d-grid gap-3 mb-0">
        {overdue.map((hike) => (
          <OverdueText key={hike.id} hike={hike} />
        ))}
      </ul>
      {othersCount > 0 && (
        <p className="mt-3 mb-0">
          {count(othersCount, '1 other hiker', 'other hikers')} still overdue: see{' '}
          <Link to={routes.staffActiveHikes} onClick={dismiss}>
            Active hikes
          </Link>
          .
        </p>
      )}
    </NoticeDialog>
  );
}

export default function OverdueNotices() {
  const { user } = useAuth();
  const staffId = hasRole(user, ['employee']) ? user.id : null;

  // At logout (or when another user logs in) the notices of the staff member who left are forgotten, so the next
  // one on this computer sees every alert. Not at the first render: a reload starts with no user while it asks.
  const lastStaffId = useRef(null);
  useEffect(() => {
    if (lastStaffId.current !== null && lastStaffId.current !== staffId) forgetOverdueNotices(lastStaffId.current);
    lastStaffId.current = staffId;
  }, [staffId]);

  // key: another staff member starts with their own notices.
  return staffId === null ? null : <StaffNotices key={staffId} userId={staffId} />;
}
