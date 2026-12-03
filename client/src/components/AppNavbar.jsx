// Navbar with the entries of the current role. Colours in theme.css (.navbar.bg-primary).
// NavLink marks the current page with the "active" class and aria-current="page".
// Hikers: "Meals", then two dropdowns, "Bookings" (Book a table, My bookings) and "Hikes" (Register a hike, My hikes);
// the dropdown holding the current page is marked active too. Guests and staff have plain entries.
import {
  Backpack,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CalendarSearch,
  DoorClosed,
  DoorOpen,
  Footprints,
  HikingStick,
  Mountain,
  Soup,
  User,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import Container from 'react-bootstrap/Container';
import Nav from 'react-bootstrap/Nav';
import Navbar from 'react-bootstrap/Navbar';
import NavDropdown from 'react-bootstrap/NavDropdown';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { hasRole, homeFor } from '../auth/roles.js';
import { useAuth } from '../auth/useAuth.js';
import { routes } from '../routes.js';

// Icon next to the text; decoration only, the text says it all.
// eventKey is only for collapseOnSelect (closes the mobile menu). active={false} turns off
// react-bootstrap's own "active" (the last clicked eventKey, kept by Nav even after the URL changes):
// the current page comes only from NavLink, which compares with the URL.
function NavItem({ to, icon: Icon, children, className }) {
  return (
    <Nav.Link as={NavLink} to={to} eventKey={to} active={false} className={className}>
      <Icon aria-hidden="true" size={20} className="me-2" />
      {children}
    </Nav.Link>
  );
}

// An entry of a hiker's dropdown: the same NavLink (aria-current, "active") as NavItem, inside the menu.
// No eventKey and no active: with either, react-bootstrap adds aria-selected, not allowed on a link (axe). Without
// a key collapseOnSelect does not fire, so `onChoose` closes the phone menu itself (as the logo does).
function DropdownItem({ to, icon: Icon, onChoose, children }) {
  return (
    <NavDropdown.Item as={NavLink} to={to} onClick={onChoose}>
      <Icon aria-hidden="true" size={20} className="me-2" />
      {children}
    </NavDropdown.Item>
  );
}

/** True when `pathname` is `to` or a page under it, as NavLink decides (e.g. /my-bookings/12/change). */
const isUnder = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

/**
 * A hiker's dropdown. The title (icon and text) is the toggle's name; NavDropdown gives it aria-expanded and the
 * keyboard (Enter/Space opens, arrows move, Escape closes). `active` when the current page is one of its entries.
 */
function HikerDropdown({ id, icon: Icon, title, entries, onChoose }) {
  const { pathname } = useLocation();
  return (
    <NavDropdown
      id={id}
      active={entries.some(({ to }) => isUnder(pathname, to))}
      title={
        <>
          <Icon aria-hidden="true" size={20} className="me-2" />
          {title}
        </>
      }
    >
      {entries.map(({ to, icon, label }) => (
        <DropdownItem key={to} to={to} icon={icon} onChoose={onChoose}>
          {label}
        </DropdownItem>
      ))}
    </NavDropdown>
  );
}

export default function AppNavbar() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const isStaff = hasRole(user, ['employee']);
  const isHiker = hasRole(user, ['hiker']);
  // Mobile menu open or closed: controlled, so the toggle can expose aria-expanded and the
  // logo and logout can close the menu too.
  const [expanded, setExpanded] = useState(false);

  async function handleLogout() {
    setExpanded(false);
    // Leave the page first: if user became null while on a protected page,
    // RequireRole would send to /login?next=... as if the session had expired.
    navigate(routes.home);
    try {
      await logout();
    } catch {
      // The message is in the auth error, shown by PageLayout on the home page.
    }
  }

  return (
    // collapseOnSelect: on small screens the menu closes after choosing an entry.
    <Navbar expand="md" bg="primary" data-bs-theme="dark" collapseOnSelect expanded={expanded} onToggle={setExpanded}>
      <Container>
        {/* The logo leads to the role's first page: slots for staff, home for hikers and guests.
            It is not a Nav entry, so it closes the menu itself. */}
        <Navbar.Brand as={Link} to={homeFor(user)} onClick={() => setExpanded(false)}>
          <Mountain aria-hidden="true" size={24} className="me-2" />
          Mountain Hut
        </Navbar.Brand>
        {/* label becomes the aria-label (react-bootstrap overwrites aria-label with it). */}
        <Navbar.Toggle aria-controls="main-navbar" aria-expanded={expanded} label="Open menu" />
        <Navbar.Collapse id="main-navbar">
          {/* Both sides are empty during the startup check: user is still null, and showing the
              guest entries ("Check availability", "Log in") would flash the wrong menu. */}
          <Nav className="me-auto">
            {!loading && isStaff && (
              <NavItem to={routes.staffSlots} icon={CalendarDays}>
                Slots
              </NavItem>
            )}
            {!loading && isStaff && (
              <NavItem to={routes.staffNewBooking} icon={CalendarPlus}>
                New reservation
              </NavItem>
            )}
            {!loading && isStaff && (
              <NavItem to={routes.staffActiveHikes} icon={Footprints}>
                Active hikes
              </NavItem>
            )}
            {/* MH-11: meal times and menus, for everyone (guests, hikers and staff). */}
            {!loading && (
              <NavItem to={routes.meals} icon={Soup}>
                Meals
              </NavItem>
            )}
            {/* Guests and staff (staff answer phone questions with it, MH-04, contract C6c). Not for hikers:
                they reach it from a meal (Meals) or check while booking (Book a table). */}
            {!loading && user?.role !== 'hiker' && (
              <NavItem to={routes.checkAvailability} icon={CalendarSearch}>
                Check availability
              </NavItem>
            )}
            {isHiker && (
              <HikerDropdown
                id="nav-bookings"
                icon={BookOpenCheck}
                title="Bookings"
                onChoose={() => setExpanded(false)}
                entries={[
                  { to: routes.book, icon: CalendarPlus, label: 'Book a table' },
                  { to: routes.myBookings, icon: CalendarCheck, label: 'My bookings' },
                ]}
              />
            )}
            {isHiker && (
              <HikerDropdown
                id="nav-hikes"
                icon={Backpack}
                title="Hikes"
                onChoose={() => setExpanded(false)}
                entries={[
                  { to: routes.registerHike, icon: Footprints, label: 'Register a hike' },
                  { to: routes.myHikes, icon: HikingStick, label: 'My hikes' },
                ]}
              />
            )}
          </Nav>
          <Nav className="align-items-md-center">
            {loading ? null : user ? (
              <>
                <Navbar.Text className="d-flex align-items-center me-md-2">
                  <User aria-hidden="true" size={20} className="me-2" />
                  {user.firstName}
                </Navbar.Text>
                <Nav.Link as="button" type="button" eventKey="logout" active={false} onClick={handleLogout}>
                  <DoorClosed aria-hidden="true" size={20} className="me-2" />
                  Log out
                </Nav.Link>
              </>
            ) : (
              <>
                <NavItem to={routes.login} icon={DoorOpen}>
                  Log in
                </NavItem>
                {/* Same link as the others; bold (600) to tell it apart from "Log in". */}
                <NavItem to={routes.register} icon={UserPlus} className="fw-semibold">
                  Register
                </NavItem>
              </>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
