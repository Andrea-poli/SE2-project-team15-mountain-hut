// MH-11 FE1 – Meals page (public, every role). Reads GET /api/public/meals?from=&to= for one week at a time
// (same Today / previous / next navigation and ?week= URL param as the staff week view) and lists the days that
// have meals, each meal with its times and menu (MenuText, MH-10). A meal not started yet links to
// "Check availability" with its date and slot chosen; past meals stay visible, muted, without a link.
// API 0.3.3: the link is only on meals that can still be booked (bookingState 'bookable'); in its place a full meal
// or one closing within 2 hours says why, as My bookings does. API 0.3.4: bookingState depends on the role through
// the server: staff (employee, warden) can reserve until the meal starts (MH-07), so a meal within 2 hours is
// 'bookable' for them (the usual link); their 'tooLate' means the meal has started, which is also `past` (same
// "now" on the server), so the "Bookings close 2 hours before the meal" line never shows for staff.
import { Clock, LockKeyhole, ScrollText, Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import Card from 'react-bootstrap/Card';
import { Link } from 'react-router';
import { listMeals } from '../../api/meals.js';
import ErrorMessage from '../../components/ErrorMessage.jsx';
import Loading from '../../components/Loading.jsx';
import MenuText from '../../components/MenuText.jsx';
import WeekNavigation from '../../components/WeekNavigation.jsx';
import useWeekParam from '../../hooks/useWeekParam.js';
import { routes } from '../../routes.js';
import { formatDate, formatTimeRange, toLocalIsoDate } from '../../utils/format.js';
import { slotPickerValueToParams } from '../../utils/slotPicker.js';
import './MealsPage.css';

// The meals come ordered by date, then start time: grouping keeps both orders.
function groupByDate(meals) {
  const days = new Map();
  for (const meal of meals) {
    if (!days.has(meal.date)) days.set(meal.date, []);
    days.get(meal.date).push(meal);
  }
  return [...days].map(([date, dayMeals]) => ({ date, meals: dayMeals }));
}

// Why a meal not started yet cannot be booked, at the bottom of its card where the link would be.
const NOT_BOOKABLE = {
  tooLate: { icon: LockKeyhole, text: 'Bookings close 2 hours before the meal' },
  full: { icon: Users, text: 'Full: no seats left' },
};

function NotBookableLine({ bookingState }) {
  const reason = NOT_BOOKABLE[bookingState];
  if (!reason) return null;
  const Icon = reason.icon;
  return (
    <p className="d-flex align-items-start gap-2 mb-0 mt-auto text-body-secondary">
      <Icon aria-hidden="true" size={18} className="flex-shrink-0 mt-1" />
      {reason.text}
    </p>
  );
}

function MealCard({ meal }) {
  const checkUrl = `${routes.checkAvailability}?${slotPickerValueToParams({ date: meal.date, slotId: meal.id })}`;
  return (
    <Card className={`mh-meal-card h-100${meal.past ? ' mh-meal-card-past' : ''}`}>
      <Card.Body className="d-flex flex-column gap-2">
        <h3 className="h5 mb-0">{meal.label}</h3>
        <p className="d-flex flex-wrap align-items-center gap-2 mb-0">
          <span className="d-inline-flex align-items-center gap-1">
            <Clock aria-hidden="true" size={16} className="flex-shrink-0" />
            {formatTimeRange(meal.startTime, meal.endTime)}
          </span>
          {meal.past && <span className="mh-past-label">Past</span>}
        </p>
        {/* The menu in its own box, so it is clear where it starts and ends. */}
        <div className="mh-meal-menu">
          <p className="mh-meal-menu-title d-flex align-items-center gap-1 mb-1">
            <ScrollText aria-hidden="true" size={14} className="flex-shrink-0" />
            Menu
          </p>
          {meal.menu ? (
            <MenuText menu={meal.menu} />
          ) : (
            <p className="mh-meal-no-menu mb-0">No menu yet</p>
          )}
        </div>
        {meal.bookingState === 'bookable' && (
          // The accessible name starts with the visible text and names the meal (WCAG 2.5.3).
          <Link
            to={checkUrl}
            className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-1 mt-auto"
            aria-label={`Check availability: ${meal.label}, ${formatDate(meal.date)}`}
          >
            <Search aria-hidden="true" size={18} />
            Check availability
          </Link>
        )}
        {!meal.past && <NotBookableLine bookingState={meal.bookingState} />}
      </Card.Body>
    </Card>
  );
}

export default function MealsPage() {
  const { weekStart, weekEnd, from, to, isCurrentWeek, moveWeek, showCurrentWeek } = useWeekParam();
  // The answer remembers its week, so a previous week's meals are never shown while the next one loads.
  const [result, setResult] = useState({ from: null, meals: [], error: null });
  const todayDate = toLocalIsoDate(new Date());

  useEffect(() => {
    let active = true;
    const show = (answer) => active && setResult({ from, ...answer });
    listMeals(from, to).then(
      (meals) => show({ meals, error: null }),
      (error) => show({ meals: [], error: error.message }),
    );
    return () => {
      active = false;
    };
  }, [from, to]);

  const loading = result.from !== from;
  const error = loading ? null : result.error;
  const days = loading || error ? [] : groupByDate(result.meals);

  return (
    <>
      <title>Meals – Mountain Hut</title>
      <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3 mb-4">
        <div>
          <h1>Meals</h1>
          <p className="mb-0">Meal times and menus of the hut. Pick a meal to see if there is room for your party.</p>
        </div>
        <div className="d-flex flex-wrap align-items-center justify-content-center gap-3">
          <WeekNavigation
            weekStart={weekStart}
            weekEnd={weekEnd}
            isCurrentWeek={isCurrentWeek}
            onToday={showCurrentWeek}
            onMove={moveWeek}
          />
        </div>
      </div>

      <ErrorMessage message={error} />
      {loading && <Loading />}
      {!loading && !error && days.length === 0 && <p>No meals this week.</p>}

      {days.map((day) => {
        const isToday = day.date === todayDate;
        return (
          <section
            key={day.date}
            className="mb-4"
            aria-current={isToday ? 'date' : undefined}
            aria-labelledby={`meals-${day.date}`}
          >
            <div className="d-flex align-items-center gap-2 mb-2">
              <h2 id={`meals-${day.date}`} className="h4 mb-0">
                {formatDate(day.date)}
              </h2>
              {isToday && <span className="mh-today-label">Today</span>}
            </div>
            <div className="mh-meals-grid">
              {day.meals.map((meal) => (
                <MealCard key={meal.id} meal={meal} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
