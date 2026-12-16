// ★ Shared file (planning 3.4): the router listing every page of the sprint.
// Each story fills only its own page file; addresses come from routes.js, roles from pageRoles.
// AuthProvider is in main.jsx, so tests can wrap App with their own provider.
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import RequireRole from './auth/RequireRole.jsx';
import Loading from './components/Loading.jsx';
import PageLayout from './components/PageLayout.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ChangePasswordPage from './pages/auth/ChangePasswordPage.jsx';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/auth/ResetPasswordPage.jsx';
import BookingConfirmedPage from './pages/hiker/BookingConfirmedPage.jsx';
import BookPage from './pages/hiker/BookPage.jsx';
import RegisterHikePage from './pages/hiker/RegisterHikePage.jsx';
import MyHikesPage from './pages/hiker/MyHikesPage.jsx';
import ChangeBookingPage from './pages/hiker/ChangeBookingPage.jsx';
import MyBookingsPage from './pages/hiker/MyBookingsPage.jsx';
import CheckAvailabilityPage from './pages/public/CheckAvailabilityPage.jsx';
import HomePage from './pages/public/HomePage.jsx';
import LoginPage from './pages/public/LoginPage.jsx';
import MealsPage from './pages/public/MealsPage.jsx';
import ActiveHikesPage from './pages/staff/ActiveHikesPage.jsx';
import NewSlotPage from './pages/staff/NewSlotPage.jsx';
import StaffSlotPage from './pages/staff/StaffSlotPage.jsx';
import SlotsWeekPage from './pages/staff/SlotsWeekPage.jsx';
import { pageRoles, routes } from './routes.js';

// Loaded on their own: the phone library (flags, metadata, CSS) stays out of the bundle of the other pages.
const RegisterPage = lazy(() => import('./pages/public/RegisterPage.jsx'));
const StaffReservationPage = lazy(() => import('./pages/staff/StaffReservationPage.jsx'));
const StaffChangeReservationPage = lazy(() => import('./pages/staff/StaffChangeReservationPage.jsx'));

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Every page inside the same layout: skip link, navbar, main. */}
        <Route element={<PageLayout />}>
          {/* Public */}
          <Route path={routes.home} element={<HomePage />} />
          <Route path={routes.meals} element={<MealsPage />} />
          <Route path={routes.checkAvailability} element={<CheckAvailabilityPage />} />
          <Route path={routes.login} element={<LoginPage />} />
          <Route
            path={routes.register}
            element={
              <Suspense fallback={<Loading />}>
                <RegisterPage />
              </Suspense>
            }
          />

          {/* MH-07: forgotten password (public) and password change (any logged-in user) */}
          <Route path={routes.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={routes.resetPassword} element={<ResetPasswordPage />} />
          <Route element={<RequireRole roles={['hiker', 'employee']} />}>
            <Route path={routes.changePassword} element={<ChangePasswordPage />} />
          </Route>

          {/* Hiker */}
          <Route element={<RequireRole roles={pageRoles[routes.book]} />}>
            <Route path={routes.book} element={<BookPage />} />
            <Route path={routes.bookingConfirmed} element={<BookingConfirmedPage />} />
          </Route>

          <Route element={<RequireRole roles={pageRoles[routes.myBookings]} />}>
            <Route path={routes.myBookings} element={<MyBookingsPage />} />
            <Route path={routes.changeBooking} element={<ChangeBookingPage />} />
          </Route>
          <Route element={<RequireRole roles={pageRoles[routes.registerHike]} />}>
            <Route path={routes.registerHike} element={<RegisterHikePage />} />
          </Route>
          <Route element={<RequireRole roles={pageRoles[routes.myHikes]} />}>
            <Route path={routes.myHikes} element={<MyHikesPage />} />
          </Route>

          {/* Staff (employee; the warden passes too) */}
          <Route element={<RequireRole roles={pageRoles[routes.staffSlots]} />}>
            <Route path={routes.staffSlots} element={<SlotsWeekPage />} />
            <Route path={routes.staffSlot} element={<StaffSlotPage />} />
            <Route
              path={routes.staffChangeReservation}
              element={
                <Suspense fallback={<Loading />}>
                  <StaffChangeReservationPage />
                </Suspense>
              }
            />
            <Route path={routes.newSlot} element={<NewSlotPage />} />
            <Route
              path={routes.staffNewBooking}
              element={
                <Suspense fallback={<Loading />}>
                  <StaffReservationPage />
                </Suspense>
              }
            />
            <Route path={routes.staffActiveHikes} element={<ActiveHikesPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
