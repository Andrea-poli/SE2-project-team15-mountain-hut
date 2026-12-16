// Page addresses, in one place: used by the router, the navbar and RequireRole.
// Paths with parameters are filled with generatePath from react-router,
// e.g. generatePath(routes.bookingConfirmed, { id: 7 }) → "/bookings/7".
export const routes = {
  home: '/',
  checkAvailability: '/availability', // provisional: to be confirmed with the team
  meals: '/meals', // MH-11: meal times and menus, public
  login: '/login',
  register: '/register',
  book: '/book',
  bookingConfirmed: '/bookings/:id',
  registerHike: '/hikes/register',
  myHikes: '/my-hikes',
  myBookings: '/my-bookings', // MH-06
  changeBooking: '/my-bookings/:id/change', // MH-06 FE2
  staffSlots: '/staff/slots',
  staffSlot: '/staff/slots/:id',
  staffChangeReservation: '/staff/slots/:slotId/bookings/:id/change',
  newSlot: '/staff/slots/new',
  changePassword: '/change-password', // MH-07: forced after a generated password, open to every logged-in user
  forgotPassword: '/forgot-password', // MH-07: ask for a reset link by email
  resetPassword: '/reset-password', // MH-07: the page of the link (?token=…)
  staffNewBooking: '/staff/bookings/new', // MH-07 FE2
  staffActiveHikes: '/staff/hikes', // MH-21 FE1
};

// Roles needed by each protected page; pages not listed are public.
// The router passes the same lists to RequireRole and nextFor (auth/roles.js) checks them
// after login, so the two never disagree.
export const pageRoles = {
  [routes.book]: ['hiker'],
  [routes.bookingConfirmed]: ['hiker'], // MH-01 booking confirmation
  [routes.registerHike]: ['hiker'], // MH-20
  [routes.myHikes]: ['hiker'], // MH-20
  [routes.myBookings]: ['hiker'], // MH-06
  [routes.changeBooking]: ['hiker'], // MH-06
  [routes.staffSlots]: ['employee'],
  [routes.staffSlot]: ['employee'],
  [routes.staffChangeReservation]: ['employee'],
  [routes.newSlot]: ['employee'],
  [routes.staffNewBooking]: ['employee'], // MH-07 FE2
  [routes.staffActiveHikes]: ['employee'], // MH-21 FE1
};
