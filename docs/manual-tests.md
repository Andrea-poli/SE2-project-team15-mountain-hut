# Manual tests

Part of the Definition of Done: every story is checked by hand with the seed data, on a phone-width window (360 px) and with the keyboard only.
Run `npm run seed` before each section below: some checks book seats and would change the next ones.
One row per check: what was checked, result. Minor axe findings that the E2E test lets through (printed by `e2e/helpers/axe.js`) are listed here too.

## Minor axe violations

None in the E2E run of 5 Nov 2026 (all scenarios, desktop and phone).
None in the E2E run of 3 Dec 2026 on `dev` 5e8c153 (sprint 3, 126 tests, desktop and phone).
None in the E2E run of 17 Dec 2026 on `dev` 251e2f6 (sprint 4: MH-12, I1, MH-13, MH-23, MH-24, H1, TD1; 148 tests, desktop and phone).

## Common base

| Check | Result |
|---|---|
| Fresh start: `npm run seed`, then `npm run dev`; the home page opens on http://localhost:5173 with no console errors (as a guest, the 401 of /api/auth/me is expected) | Pass |
| Navbar by role: guest (Check availability, Log in, Register), hiker@example.com (Check availability, Book a table, name, Log out), employee@example.com and warden@example.com (Slots, Check availability, name, Log out) | Pass |
| Log in with a wrong password → error message, focus on it; log in with hikerpass → home page; Log out → guest menu | Pass |
| Register a new hiker (all required fields, Italian mobile number) → logged in; the same email again → "Email already in use" | Pass |
| Keyboard only: Tab from the top shows "Skip to main content", Enter moves the focus to the page; every menu entry is reachable with Tab and visible focus | Pass |
| 360 px window: the menu collapses into "Open menu", no horizontal scroll on home, login and register | Pass |
| Protected pages: /book as guest → login page, then back to /book after logging in; /staff/slots as hiker → "Page not available" with a link to the home page | Pass |

## MH-01 Book a table

| Check | Result |
|---|---|
| hiker@example.com books the lunch in 4 days, 3 people → confirmation page with date, time, party and seating | Pass |
| marco.rossi@example.com books 10 people at tomorrow's first dinner turn (seed already has 12 seats taken) → booked on several tables, shown as "a + b seats" | Pass |
| Almost full: register a new hiker first (the four seed hikers already have a booking there), tomorrow's lunch for 2 → "Not enough seats available for this party"; for 1 → booked, then the lunch shows "– full" | Pass |
| hiker@example.com books tomorrow's first dinner turn again (seed already has her booking there) → "You already have a booking for this slot" | Pass |
| Full: the dinner in 3 days is listed "– full" and cannot be chosen; a past day cannot be chosen | Pass |
| Closing within 2 h: `FAKE_NOW=<today>T10:30` in `.env`, restart → today's lunch shows "booking closed" and cannot be booked | Pass |
| Closing within 2 h at the real time: in the afternoon, without `FAKE_NOW`, today's lunch is listed "– booking closed" and cannot be chosen | Pass |
| Keyboard only and 360 px: date, time and number of people filled and submitted without the mouse, no horizontal scroll | Pass |

## MH-02 Define slot capacity

| Check | Result |
|---|---|
| employee@example.com: the week view shows Mon–Sun, today marked, past days greyed with "Past"; Previous/Next week and Today work | Pass |
| Click a slot → its tables and seats open in place; click again → it closes | Pass |
| "Add slot" on a future day → form with that date; create Breakfast 08:00–09:00 with T1 4 seats + T2 6 seats → back to that week, "Slot created" message, total capacity 10 | Pass |
| Form errors: empty label, end before start, two tables with the same name, 0 seats, a slot overlapping Lunch → each error next to its field, nothing created | Pass |
| "Copy tables from" a nearby slot replaces the table rows; Cancel goes back to the week view | Pass |
| warden@example.com sees and uses the same pages; keyboard only and 360 px on both pages | Pass |

## MH-03 Receive confirmation

| Check | Result |
|---|---|
| After a booking, the server console (no SMTP_HOST) prints the email to the hiker with booking reference, name, date, slot and party size, and no table numbers (PO) | Pass |
| With a test mailbox (SMTP_* of Ethereal in .env) the email arrives and its text reads well on a phone | Pass |
| Hiker without phone or notes (marco.rossi@example.com) → email still complete, no "undefined" or empty lines | Pass |
| After a booking, the confirmation page shows the green line "A confirmation email has been sent to <the hiker's email>" (MH-03 FE1) | Pass |

## MH-04 Check availability

| Check | Result |
|---|---|
| Guest: tomorrow's dinner, 12 people → "Available", "2 + 4 + 6 seats", link "Log in or register to book"; after logging in the Book page opens prefilled | Pass |
| hiker@example.com: same check → "Book this table" opens the Book page prefilled; employee: no booking link | Pass |
| Tomorrow's dinner for 13, and tomorrow's lunch for 2 (almost full) → "Not available", no booking link and no other slots suggested | Pass |
| Guest: tomorrow's lunch for 1 (1 seat left) → "Available" with the seat split | Pass |
| "Check" with empty fields → an error under each wrong field, focus on the first one, nothing sent (the button is always enabled) | Pass |
| Changing any field after a result removes the result; a refresh keeps the values in the URL | Pass |
| Keyboard only and 360 px: the result is announced (screen reader / role="status") and readable without horizontal scroll | Pass |

## Sprint 2 (C2)

Same setup as above: `npm run seed`, then `npm run dev`, browser on http://localhost:5173, with no SMTP_* in `.env` (every email is printed in the server console).
"Keyboard only" means: no mouse at all. Tab / Shift+Tab to move, Enter for links and buttons, Space for checkboxes and radios, arrows for selects and radio groups, Esc to close dialogs. The focus must always be visible and land where the check says.
"360 px" means: browser DevTools (F12) → device toolbar → width 360. No horizontal scroll, nothing cut off.
Days below are relative to the day of the seed ("in 3 days" = today + 3). Fill the Result column with Pass, or Fail plus a short note.

### MH-05 Provide party requirements

| Check | Result |
|---|---|
| hiker@example.com, Book a table: a free lunch in 5 days for 4 people, "Add" a requirement 3 times: "1 vegan, peanut allergy" with Allergies checked, "1 shellfish allergy" with Allergies checked, "2 vegetarians" without → booked; the confirmation lists the three, the two allergies clearly marked | Pass |
| The confirmation email in the server console lists the same three requirements, with the allergy mark on the first two | Pass |
| Add two requirements and leave the second description empty → "Enter a description for requirement 2." next to the field, the focus goes there, nothing booked | Pass |
| Remove a requirement → it disappears and the others keep their text and checkbox; booking with no requirements still works | Pass |
| Keyboard only: Add, type the description, Space on Allergies, remove, submit; after Add, Tab reaches the new description and its Allergies checkbox in order | Pass |
| 360 px: three requirements with long descriptions fit, no horizontal scroll | Pass |

### MH-06 Change a booking

| Check | Result |
|---|---|
| hiker@example.com, My bookings: every booking with date, slot and party; tomorrow's dinner says "Changes close 48 hours before the meal" and has no Change link; the dinner in 3 days has Change | Pass |
| Change the dinner in 3 days: the form is prefilled (date, time, party, requirements); move it to the lunch in 6 days → back on My bookings, "Booking changed", the card is highlighted and shows the new slot | Pass |
| Change the party size of that booking (e.g. 2 → 5) → "Booking changed", new seats shown; the server console prints a "changed" email with the new details | Pass |
| Change it to a slot without enough seats (the dinner in 3 days is full) → refused with a clear message, the booking stays as it was | Pass |
| Change only the requirements (add "1 gluten free" with Allergies) → saved; the Change form shows it next time | Pass |
| Save changes without changing anything → "Nothing to change", nothing sent, the booking stays the same | Pass |
| The time list of the Change form offers only slots starting at least 48 h from now (plus the booked one) | Pass |
| Keyboard only: Change link → form → Save changes; back on My bookings the message is announced (role="status") and the focus is on the page | Pass |
| 360 px: My bookings cards and the Change form, no horizontal scroll | Pass |

### MH-07 Reserve for a hiker

| Check | Result |
|---|---|
| employee@example.com: menu "New reservation" opens /staff/bookings/new; a hiker cannot open it ("Page not available") | Pass |
| Quick entry: first name "Giulia", mobile "333 765 4321", a free dinner in 5 days for 4 → "Reservation confirmed", marked temporary, seats shown as "a + b seats" without table names; no email, no password | Pass |
| Check availability for that dinner → fewer free seats than before | Pass |
| New hiker: first name, last name, a new email, mobile → confirmed; a generated password is shown once, "Copy password" says "Copied"; the staff never choose it | Pass |
| The same email again as New hiker → "Email already in use" next to Email | Pass |
| Log out, log in as the new hiker with the generated password → the page says the account was created by the hut staff and asks for a new password; other pages (e.g. /book) stay closed until it is changed; after the change → normal hiker menu | Pass |
| Existing hiker: search "rossi" and "340 123 4567" (with spaces) → Marco Rossi found, "Booking for: Marco Rossi"; book 3 people → confirmed with his name and email, not temporary | Pass |
| Search a name that does not exist → "Hiker not found" next to Search | Pass |
| Staff book today's slot that starts in less than 2 hours (`FAKE_NOW=<today>T10:30` in `.env`, restart, lunch at 12:00) → booked; as hiker@example.com the same slot shows "booking closed" | Pass |
| Staff cannot book a slot that has already started (`FAKE_NOW=<today>T12:30`, today's lunch) → "This slot has already started"; remove FAKE_NOW afterwards | Pass |
| Forgot password: Log in → "Forgot your password?" → email of hiker@example.com → "Send the link" → the message names the email; the server console prints the email with the link | Pass |
| Open the link → new password twice → "Save the new password" → "password has been changed" → log in with it works; the same link again → "not valid" with a link to ask for a new one | Pass |
| Forgot password with an email that does not exist → the same message (nothing tells whether the account exists) | Pass |
| Keyboard only: the three modes (radios with arrows), search and choose a hiker, the whole form, Copy password; after an error the focus goes to the wrong field | Pass |
| 360 px: New reservation, confirmation with password, Forgot / Reset / Change password pages | Pass |

### MH-08 Cancel a booking

| Check | Result |
|---|---|
| hiker@example.com, My bookings: "Cancel booking" on every booking not started yet, also on tomorrow's dinner (inside the 48 hours: no time limit, PO) | Pass |
| Cancel booking → dialog "Cancel this booking?" with date, slot and party; the focus is on "Keep it"; "Keep it" and Esc close it and change nothing | Pass |
| "Yes, cancel booking" → "Booking cancelled. We sent you an email.", the card shows Cancelled and has no Change or Cancel; the server console prints the cancellation email | Pass |
| Check availability for that slot → the seats are free again; employee, Slots → the booking is gone from the tables of that slot | Pass |
| After a refresh the booking is still Cancelled; anna.bianchi's cancelled seed booking (lunch in 3 days) is shown as Cancelled too | Pass |
| Keyboard only: Tab to Cancel booking, Enter, the focus stays inside the dialog (Tab cycles), Enter on "Yes, cancel booking"; afterwards the focus is not lost (it is on the message or the page) | Pass |
| 360 px: the dialog fits, buttons readable | Pass |

### MH-09 Repeat a weekly schedule

| Check | Result |
|---|---|
| employee@example.com, Slots: "Copy week" → dialog "Copy the slots of <this week>, with their tables, into:"; Previous / Next week move the target week | Pass |
| Target: the week after next (seed slots, no bookings) → the dialog warns that its slots will be replaced; "Copy slots" → summary "… copied", the page shows the target week with the same slots and tables (open Monday's lunch: same tables and seats) | Pass |
| Target: an empty week (go 3 weeks ahead first) → no warning, slots copied | Pass |
| Target: a week with bookings still to come (show next week, Copy week, Previous week to this week) → "This week has bookings: choose another week.", Copy slots disabled, nothing changed | Pass |
| Cancel and Esc close the dialog without copying | Pass |
| warden@example.com can copy too; a hiker has no Copy week | Pass |
| Keyboard only: open the dialog, change week, Copy slots; the focus starts in the dialog, stays inside, and after an error moves to the message | Pass |
| 360 px: dialog and the week view after the copy, no horizontal scroll | Pass |

### Common base, sprint 2

| Check | Result |
|---|---|
| Navbar: hiker sees My bookings; employee and warden see New reservation; guest sees neither | Pass |
| Docker image (README, Docker section): `docker run` with an env file → the app opens, log in with the demo accounts works, a booking prints or sends its email | Pass |
| `npm run test:e2e` → all passing; minor axe violations printed, if any, copied in "Minor axe violations" above | Pass |

## Sprint 3 (C2)

Same setup as sprint 2: `npm run seed`, then `npm run dev`, browser on http://localhost:5173, no SMTP_* in `.env`.
Run `npm run seed` again before each story below: hikes and menus are placed relative to the moment of the seed (hike times rounded down to the quarter hour), and some checks complete hikes or change menus.
Days are relative to the day of the seed. "Keyboard only" and "360 px" as in sprint 2. Fill the Result column with Pass, or Fail plus a short note.
Checked by: Arad, on `dev` 5e8c153, 3 Dec 2026.

### MH-10 Define menus

| Check | Result |
|---|---|
| employee@example.com, Slots, this week: every slot card says "Menu set" or "No menu"; past slots are greyed out with "Past" | Pass |
| Yesterday's dinner (fondue, PO #59): open the card, "View menu" shows it formatted (bold, italic, list, sub-items); "Edit menu" is shown but unavailable, its tooltip says "This slot has started: its menu can no longer be changed or removed." and pressing it does nothing | Pass |
| Yesterday's lunch (past, no menu): open the card, "Add menu" is shown but unavailable, its tooltip says "This slot has started: a menu can no longer be added." and pressing it does nothing | Pass |
| Tomorrow's dinner, open the card, "Add menu": type three dishes on three lines; select one word → Bold, another → Italic; select the lines → List item, one line → Sub-item; the Preview under the field shows it as hikers will see it while you type; "Save menu" → the card says "Menu set", "View menu" shows the same formatting | Pass |
| Toolbar fixes (#120): select a whole list line ("- Fruit") → Bold gives "- **Fruit**" and the line stays a list item; on "**Apple** pie" select both words → Bold gives "**Apple pie**", no stars visible in View menu or on Meals | Pass |
| Save with an empty menu → "Enter the menu.", focus on the field, nothing saved; more than 2000 characters → "The menu must be 2000 characters or fewer." | Pass |
| Reuse (tomorrow's lunch, "Add menu"): "Reuse a previous menu", search "fondue" → listed once (it is on two past dinners); "Use this menu" → the text is copied and "Menu of …, … copied: change it if needed, then save." appears; save → menu set. A search with no match → "No previous menus contain this text." | Pass |
| "Edit menu" on that slot → "Remove menu" → "Remove the menu of this slot?": "Keep it" changes nothing; "Yes, remove" → the card says "No menu" again | Pass |
| warden@example.com can add and edit menus too; a hiker gets "Page not available" on /staff/slots | Pass |
| Keyboard only: open Add menu, toolbar buttons with Tab + Enter, Save menu; the focus starts in the dialog, stays inside, and after an error moves to the field | Pass. Minor: after saving a new menu or removing one the focus goes to the top of the page (the button that opened the dialog is replaced: Add menu ↔ View menu); after editing it goes back to View menu |
| 360 px: the editor with toolbar, preview and previous menus, and View menu, fit without horizontal scroll | Pass |

### MH-11 View meal details

| Check | Result |
|---|---|
| Guest: navbar "Meals" → /meals, heading "Meals"; this week's days with meals, each meal with its name, times and menu (formatted as written) or "No menu yet" | Pass |
| Past meals are greyed out with "Past" and have no link; the dinner in 3 days (full) says "Full: no seats left" and has no link; the other meals have "Check availability" | Pass |
| Week navigation: next week → its meals, the address gets `?week=`; "Today" goes back to this week; a week without slots → "No meals this week." | Pass |
| Guest: "Check availability" on the lunch in 2 days → Check availability with that day and meal already chosen; party 2 → "Check" → available, "Log in or register to book" → log in as hiker@example.com → Book a table with the same day, meal and party | Pass |
| hiker@example.com: Meals → "Check availability" on a dinner in 5 days → "Book this table" → Book a table prefilled → book → confirmation | Pass |
| Booking closing within 2 hours: between 17:00 and 19:00 today's dinner, otherwise `FAKE_NOW=<today>T10:30` in `.env` and restart for today's lunch: as guest or hiker it says "Bookings close 2 hours before the meal" without a link; as employee it still has the link (staff reserve until the meal starts). Remove FAKE_NOW afterwards | Pass (checked on today's dinner between 17:00 and 19:00, no FAKE_NOW) |
| Keyboard only: Meals, week buttons, each "Check availability" link (its name says which meal and day) | Pass |
| 360 px: the meals with long menus, no horizontal scroll | Pass |

### MH-20 Register a hike

| Check | Result |
|---|---|
| hiker@example.com: navbar "Hikes" → "Register a hike" → /hikes/register; "Choose a suggested hike" → "Lago Bianco" fills destination and route (both still editable) | Pass |
| Departure in 3 days 08:00, expected return the same day 12:00 → "Register hike" → My hikes, message "Hike registered: Lago Bianco, …" with the focus on it, the hike in "Upcoming" marked "Registered"; the dates show the year | Pass |
| Another hike in 3 days 10:00 – 14:00 → "This hike overlaps another of your hikes" under Departure, nothing registered (PO #62) | Pass |
| Departure earlier today → "Departure must be in the future"; return before departure → "Expected return must be after departure"; empty form → "Destination is required", "Route is required" and the two date errors, focus on the first wrong field | Pass |
| A hike over two days (in 4 days 07:00 → in 5 days 15:00) → shown as "<day> 07:00 → <day> 15:00" with both dates | Pass |
| My hikes of hiker@example.com after the seed: "Upcoming" (Colle delle Traversette, tomorrow), "In progress" (Rifugio Quintino Sella), "Completed" (Punta Gastaldi "Cancelled", Lago Grande di Viso "Completed") | Pass |
| marco.rossi@example.com sees only his own hike (Lago Fiorenza, Completed); a newly registered hiker sees "You have no hikes yet" and a "Register a hike" link | Pass |
| employee@example.com: no "Hikes" menu; /hikes/register and /my-hikes → "Page not available" | Pass |
| Keyboard only: the suggested hike select, every field, Register hike; after an error the focus goes to the wrong field | Pass |
| 360 px: form and My hikes, no horizontal scroll | Pass |

### MH-21 View active hikes

| Check | Result |
|---|---|
| employee@example.com: navbar "Active hikes" → /staff/hikes, "Hikers on a hike now, earliest expected return first · 5 hikes", in this order: Luca Verdi, Giulia Neri, Hannah Hiker, Paolo Russo, Anna Bianchi | Pass |
| Luca Verdi (back 1 h ago) is shown like the others, with no late mark (overdue hikers are MH-24) | Pass |
| Each card: expected return, destination, route, passage points, departure, phone, emergency contact, email, notes, dates with the year; missing values in words: Luca "No emergency contact" and "No notes", Paolo "No passage points"; Hannah's notes "Registered mountain guide" | Pass |
| Planned, cancelled and completed hikes are not listed: one card for Hannah, none for Marco | Pass |
| Refresh: in a private window log in as giulia.neri@example.com (hikerpass) and confirm her safe arrival on My hikes; back on Active hikes, "Refresh" → Giulia is gone, "4 hikes", "Updated at" shows the new time, the focus stays on Refresh | Pass (Giulia's arrival confirmed from a second session) |
| warden@example.com sees the same page; a hiker has no "Active hikes" and gets "Page not available" on /staff/hikes; a guest is sent to the login page | Pass |
| Keyboard only: navbar entry, Refresh, every card readable in order | Pass |
| 360 px: the cards (long routes, emails) fit, no horizontal scroll | Pass |

### MH-22 Confirm safe arrival

| Check | Result |
|---|---|
| hiker@example.com, My hikes: "I'm back safely" on the hike in progress, "Mark as completed" on the planned one, no button on completed or cancelled hikes | Pass |
| "I'm back safely" → dialog "Confirm your safe arrival?" with destination and times, focus on "Not yet"; "Not yet", Esc and the close button change nothing | Pass |
| "Yes, I'm back" → "Safe arrival confirmed: Rifugio Quintino Sella. Welcome back!", the hike moves to "Completed" marked "Completed", no button; after a page reload it is still completed; employee, Active hikes → Hannah is no longer listed | Pass |
| "Mark as completed" on Colle delle Traversette → dialog "Mark this hike as completed?" that says it will be marked as cancelled, red confirm button, focus on "Keep it"; "Keep it" changes nothing; "Yes, mark as completed" → "Hike cancelled: Colle delle Traversette.", the hike in "Completed" marked "Cancelled" | Pass |
| Two tabs as paolo.russo@example.com on My hikes: complete the hike in the first tab, then "I'm back safely" in the second → no dialog, "Rifugio Giacoletti is already completed." and the list is updated | Pass (the other tab done with a second request from the same login) |
| Two tabs again (after a new seed): open the dialog in the second tab, complete the hike in the first, then "Yes, I'm back" in the second → "The hike is already completed" as an error, the dialog closes, the list is updated | Pass (with Anna's hike instead of a new seed) |
| "Refresh" on My hikes reads the list again ("Updated at" changes) | Pass |
| Keyboard only: Tab to the button, Enter, the focus stays inside the dialog, Enter on the confirm button; afterwards the focus is on the message | Pass |
| 360 px: My hikes cards and both dialogs fit, buttons readable | Pass |

### Common base, sprint 3

| Check | Result |
|---|---|
| Navbar by role: guest (Meals, Check availability, Log in, Register); hiker (Meals, "Bookings" with Book a table and My bookings, "Hikes" with Register a hike and My hikes, name, Log out); employee and warden (Slots, New reservation, Active hikes, Meals, Check availability, name, Log out) | Pass |
| 360 px: "Open menu" shows the same entries; the "Bookings" and "Hikes" dropdowns open and work with the keyboard | Pass |
| Dates with the year on bookings and hikes (My bookings, Booking confirmed, the Cancel booking dialog, My hikes, Active hikes); slots, meals and menus keep the date without the year (the week header has it) | Pass |
| Register and Log in still accept normal email addresses after the email check change (TD1, #112); "name@" → an error under Email | Pass |
| `npm run test:e2e` → all passing; minor axe violations printed, if any, copied in "Minor axe violations" above | Pass: 126/126, no minor axe violations |
| Docker image of the release (README, Docker section): the app opens, the demo accounts log in, Meals and Active hikes show the demo data | Pass: `docker compose up --build` from `dev` 5e8c153 on a fresh volume, `node docker/smoke-test.js` 41/41; pages, the three demo accounts, Meals and Active hikes (5 hikes) as in the demo data |

## Sprint 4 (C2)

Same setup as sprint 3: `npm run seed`, then `npm run dev`, browser on http://localhost:5173, no SMTP_* in `.env` (emails are printed on the server console).
Days and times are relative to the moment of the seed (hike times rounded down to the quarter hour). Run `npm run seed` again before each story below: some checks book seats, create slots or complete hikes.
"Keyboard only" and "360 px" as in sprint 2. Fill the Result column with Pass, or Fail plus a short note.
Checked by: Arad, on `dev` 251e2f6 (all sprint 4 stories, TD1 and the U3 demo data), 17 Dec 2026.

### H1 Home page

| Check | Result |
|---|---|
| As a guest, the home page: photo with the name and the tagline, "Check availability" and "Meals", the key facts, the "Book a table" and "Meals and menus" cards, the points of interest with walking times, the footer with address and contacts | Pass |
| "Check availability" and "Meals", in the hero and in the cards, open their pages | Pass |
| The footer is on every page (also staff and hiker pages) | Pass |
| 360 px: the home page and the footer fit, no horizontal scroll | Pass |

### MH-12 Monitor occupancy

| Check | Result |
|---|---|
| employee@example.com, Slots, this week: every closed slot card shows "N booked · M free" and a bar; tomorrow's lunch "25 booked · 1 free" with "Almost full"; the dinner in 3 days "24 booked · 0 free" with "Full"; today's dinner "0 booked · 24 free" with no badge | Pass |
| Cancelled bookings are not counted: the lunch in 3 days (a cancelled booking of Anna in the seed) shows "13 booked · 13 free" | Pass |
| Open tomorrow's dinner card → "Tables and seats": one row per table with its seats, "X booked · Y free", badge and bar; T1 "2 booked · 0 free" Full, T2 "2 booked · 2 free", T5 "8 booked · 0 free" Full; the dialog says 24 seats in all | Pass |
| After a booking: hiker@example.com books 2 people for today's dinner; back as employee, Slots (reload) → today's dinner "2 booked · 22 free" | Pass: the booking of 2 made as hiker@example.com in another session; after reload "2 booked · 22 free" |
| warden@example.com sees the same numbers; a hiker has no Slots page ("Page not available" on /staff/slots) | Pass |
| Keyboard only: every slot card and "Tables and seats" reachable with Tab, the dialog closes with Esc and the focus goes back; a screen reader reads the numbers (the bar is hidden from it) | Pass: all 15 cards reached with Tab; Esc closes the dialog, focus back on "Tables and seats"; bars hidden from screen readers |
| 360 px: the week view with occupancy and the "Tables and seats" dialog fit, no horizontal scroll | Pass |

### I1 Menu in New slot (issue #123)

| Check | Result |
|---|---|
| employee@example.com, Slots, next week: "Add slot" on a day → the form has a "Menu (optional)" section after the tables, with the toolbar and the Preview (mockup UI-9) | Pass |
| Breakfast 08:00–09:00, T1 4 seats, a menu of two lines with one word in bold → "Create slot" → that week, "Slot created", the new card says "Menu set"; "View menu" shows it formatted | Pass |
| As a guest, Meals, that week: the breakfast with its menu formatted as written | Pass |
| Another slot (Snack 16:00–17:00, same day) with the menu left empty → created with "No menu" | Pass |
| A menu over 2000 characters → the error on the menu field, focus on it, nothing created; shortened → the error goes away and the slot is created | Pass: counter "You have 1 character too many" and "The menu must be 2000 characters or fewer." |
| "Reuse a previous menu" in the New slot form: search "fondue" → "Use this menu" copies it into the field | Pass: finds the dinner menu of Sun 20 Dec |
| Keyboard only: the menu field and its toolbar buttons with Tab + Enter, Create slot | Pass |
| 360 px: the New slot form with menu, toolbar and preview, no horizontal scroll | Pass |

### MH-24 Identify overdue hikers

Luca Verdi is out on a hike that was expected back 1 hour before the seed: he is overdue (2 hours late) one hour after the seed. Either wait for it, or set `FAKE_NOW=<seed day>T<seed time + 1 h>` in `.env` and restart the server (remove it afterwards).

| Check | Result |
|---|---|
| Right after the seed (Luca 1 h late): no popup on the staff pages; Active hikes shows Luca with no "Overdue" badge | Pass: checked at 14:37 (expected back 13:30) |
| Luca 2 hours late: within a minute the server console prints an email to warden@example.com, "Overdue hiker: Luca Verdi, 2 hours late", with destination (Monviso summit), route, departure, expected back, phone, emergency contact "not given", party "3 people, the hiker included", and when the next alert comes | Pass: email of 15:30 as described; then one each hour (3 h, 4 h) |
| employee@example.com on any staff page (Slots, New reservation): the popup "Hiker overdue": "Luca Verdi (party of 3) has not confirmed the safe arrival: 2 hours late (expected back <day>, <time>, Monviso summit). The warden has been emailed."; the focus is on "Open Active hikes" | Pass: checked at 4 hours late: "Luca Verdi (party of 3) has not confirmed the safe arrival: 4 hours late (…)" |
| "Dismiss" (and Esc) closes it, the focus goes back where it was; other staff pages and a reload do not show it again in the same hour | Pass |
| "Open Active hikes" → /staff/hikes: Luca first, with a red border and "Overdue 2 h · warden emailed" next to his name; the other hikes have no badge | Pass: "Overdue 4 h · warden emailed" (checked at 4 h) |
| warden@example.com (other browser or after logging out and in) gets the popup too; hiker@example.com and a guest never get it | Pass |
| In a private window luca.verdi@example.com (hikerpass), My hikes → "I'm back safely" → "Yes, I'm back": the console prints the "hiker returned" email to the warden (PO #69); in the employee window, within a minute, "Hiker back safely": "Luca Verdi has confirmed the safe arrival (Monviso summit, …). The alerts have stopped.", focus on "OK"; Luca is no longer in Active hikes | Pass: Luca confirmed from his own account (same request as the button); "Hiker back safely" after 50 s; "Hiker returned" email to the warden |
| Keyboard only: the popup buttons with Tab, Enter and Esc; the focus stays in the popup while it is open | Pass: Tab stays on the popup buttons (only the browser controls in between) |
| 360 px: the popup (also with two hikers) and the badge in Active hikes fit, no horizontal scroll | Pass: one hiker checked at 360 px; two hikers at phone size are covered by the E2E (overdueHikes, phone) |

### MH-23 Register party members

With the sprint 4 demo data (U3): parties on the seeded hikes.

| Check | Result |
|---|---|
| hiker@example.com, Register a hike: a "Your party" section with "Number of people, you included"; once a number is entered, "Party members" with "Add member" | Pass |
| 3 people, two members (Marta Bianchi with a mobile number, Luca Neri without) → registered; on My hikes the card shows "3 people · 2 of 2 members known", the members, the phone as people read it ("+39 347 …") and only the name for the other | Pass |
| Errors, each on its field with the focus on the first one: 2 people and two members → "Too many members: with 2 people you can add at most 1"; a member without last name → "Last name is required"; a wrong mobile number → "Enter a valid mobile number for the chosen country"; members but no number of people → "Enter the number of people to add party members" | Pass |
| No party at all → registered; the card says "Party not given"; 1 person → "Only you" | Pass |
| My hikes after the seed: the hike in progress "4 people · 3 of 3 members known" (Elisa Conti, Davide Ferri with no phone, Sara Galli); the planned one tomorrow "2 people · 0 of 1 member known" with "Edit party"; no "Edit party" on the hike in progress, the cancelled or the completed ones | Pass |
| "Edit party" on the planned hike: add a member, Save → the card shows the new party; Save again with no change → "Nothing to change"; Cancel and Esc change nothing; a reload with unsaved changes asks first | Pass |
| employee@example.com, Active hikes: Luca Verdi "3 people · 1 of 2 members known" with Marta Verdi and her phone; Hannah Hiker "4 people · 3 of 3 members known"; Anna Bianchi "Alone"; Giulia Neri and Paolo Russo "Party not given" | Pass |
| The overdue popup and the warden email of Luca (MH-24) give his party of 3 | Pass: popup "Luca Verdi (party of 3)", email "Party: 3 people, the hiker included" |
| Keyboard only: number of people, Add member, every member field, Save; the focus goes to the error after a wrong Save | Pass |
| 360 px: Register a hike with three members, My hikes cards, the Edit party dialog and Active hikes, no horizontal scroll | Pass |

### MH-13 Change a reservation

No Edit seating: dropped after the PO answer on #60. Changes are seated again by the allocation rule (PO #48).

| Check | Result |
|---|---|
| employee@example.com, Slots: a slot card, "Slot details" → the slot page (/staff/slots/…): booked and free seats, "Tables" (each table with its parties and free seats) and the reservations (hiker, phone or "Phone not provided", "Temporary", people, seats, requirements with the allergies mark, "Change") | Pass: no seeded reservation without phone, checked with a temporary hiker added without one (Pietro, Sat 19 lunch) |
| The lunch in 3 days: Giorgio Montano marked "Temporary", Luca Verdi with his allergies; Anna Bianchi's cancelled booking is not listed, her new one is | Pass |
| Tomorrow's dinner, Hannah Hiker (2 at T2) → "Change": number of people 5 → "Save changes" → back on the slot page with "Hannah Hiker was emailed about the reservation change. Tables: T4: 5."; Hannah at T4 with 5; the server console prints "Your booking at the mountain hut has been changed" to hiker@example.com | Pass. Minor: after "Save changes" the focus is on the page, not on the message, so a screen reader does not announce it |
| The same reservation with 15 people → "Not enough seats available for this party.", nothing changes (slot page and console) | Pass |
| Change "Date and time" to the lunch in 5 days → the message starts with "Moved from …"; the reservation leaves this slot page and is on the new one; email printed | Pass |
| Giorgio Montano (temporary): change his people → "Giorgio Montano's reservation was changed.", no email on the console | Pass |
| Party requirements changed with the requirements editor (add "1 nut allergy", tick allergies) → saved, the allergies mark on the slot page | Pass: checked on Marco Rossi |
| A slot that has started or is past (e.g. yesterday's lunch, "Slot details"): its reservations are shown with no "Change" | Pass |
| The change page opened from a saved link, in a new tab or after F5 shows the reservation (not an error) | Pass |
| warden@example.com does the same; a hiker gets "Page not available" on /staff/slots/… | Pass |
| Keyboard only: Slot details, Change, number of people (arrow keys), date and time, Save changes | Pass |
| 360 px: the slot page (tables and reservations) and the change page, no horizontal scroll | Pass |

### Common base, sprint 4

| Check | Result |
|---|---|
| Navbar by role, as in sprint 3; the overdue popup only on staff pages | Pass |
| `npm run test:e2e` on `dev` → all passing; minor axe violations printed, if any, copied in "Minor axe violations" above | Pass (one flaky run): 147/148 on `dev` 251e2f6; the failure (overdueHikes, phone) is the shared animation wait in e2e/helpers/animations.js, an animation cancelled while waiting; 3 more runs of that spec and Active hikes all pass; no minor axe violations |
