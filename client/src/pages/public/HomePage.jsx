// Home page (U7, step 9b): static information about the hut, texts in content/hut.js.
// H1 (final video): the layout common to real mountain hut sites – a hero with a photo, the key facts, two cards
// to book a table and see the meals, the hut with its location and access, the points of interest with photos.
// The footer with the address and contacts is on every page (SiteFooter). Same texts and links as before.
import { Binoculars, CalendarSearch, Footprints, Info, MapPin, Route, Soup } from 'lucide-react';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Row from 'react-bootstrap/Row';
import { Link } from 'react-router';
import { hut } from '../../content/hut.js';
import { routes } from '../../routes.js';
import './HomePage.css';

/** Minutes on foot as "15 min" or "1 h 45 min". */
function walkingTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "2 hours", "1 minute": a number and its unit in words. */
function inWords(count, unit) {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** The same time for screen readers, in words ("1 hour 45 minutes"): "h" and "min" may be read letter by letter. */
function walkingTimeInWords(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return inWords(rest, 'minute');
  return rest === 0 ? inWords(hours, 'hour') : `${inWords(hours, 'hour')} ${inWords(rest, 'minute')}`;
}

/** A photo of the page: width and height keep its place while it loads. */
function Photo({ photo, className, lazy = true }) {
  return (
    <img
      src={photo.src}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      loading={lazy ? 'lazy' : 'eager'}
      className={className}
    />
  );
}

// One section of the home page as a card: decorative icon, h2 and content.
function InfoCard({ id, icon: Icon, title, children }) {
  return (
    <Card as="section" aria-labelledby={id} className="h-100">
      <Card.Body>
        <div className="d-flex align-items-center gap-2 mb-2">
          <Icon aria-hidden="true" size={24} className="mh-card-icon" />
          <h2 id={id} className="h5 mb-0">
            {title}
          </h2>
        </div>
        <p className="mb-0">{children}</p>
      </Card.Body>
    </Card>
  );
}

// A card with a photo, a text and a link styled as a button (it opens a page, so it is a link). The link has the
// same name and icon as the hero button and the navbar link to the same page, so it is recognised at once.
function ActionCard({ id, photo, title, text, to, linkText, icon: Icon }) {
  return (
    <Col>
      <Card as="section" aria-labelledby={id} className="mh-home-action h-100">
        <Row className="g-0 h-100">
          <Col md={5}>
            <Photo photo={photo} className="mh-home-action-photo" />
          </Col>
          <Col md={7}>
            <Card.Body className="d-flex flex-column align-items-start h-100">
              <h2 id={id} className="h4">
                {title}
              </h2>
              <p>{text}</p>
              <Link to={to} className="btn btn-primary mt-auto d-inline-flex align-items-center">
                <Icon aria-hidden="true" size={20} className="me-2" />
                {linkText}
              </Link>
            </Card.Body>
          </Col>
        </Row>
      </Card>
    </Col>
  );
}

export default function HomePage() {
  return (
    <>
      <title>Mountain Hut</title>
      <section className="mh-home-hero mb-0">
        <Photo photo={hut.photos.hero} className="mh-home-hero-photo" lazy={false} />
        <div className="mh-home-hero-text p-4 p-md-5">
          <h1 className="display-5 fw-bold">{hut.name}</h1>
          <p className="fs-5 mb-4">{hut.tagline}</p>
          {/* Side by side from 576px, stacked on a phone; "Check availability" stays the main action. */}
          <div className="d-flex flex-column flex-sm-row align-items-stretch align-items-sm-start gap-3">
            <Link to={routes.checkAvailability} className="btn btn-primary btn-lg mh-home-hero-btn mh-home-hero-btn-main">
              <CalendarSearch aria-hidden="true" size={24} className="me-2" />
              Check availability
            </Link>
            {/* MH-11: meal times and menus. */}
            <Link to={routes.meals} className="btn btn-light btn-lg mh-home-hero-btn">
              <Soup aria-hidden="true" size={24} className="me-2" />
              Meals
            </Link>
          </div>
        </div>
      </section>

      <dl className="mh-home-facts mb-4">
        {hut.facts.map((fact) => (
          <div key={fact.label} className="mh-home-fact">
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>

      {/* One column on phones and tablets, two from 992px. */}
      <Row xs={1} lg={2} className="g-4 mb-4">
        <ActionCard
          id="book-a-table"
          photo={hut.photos.book}
          title="Book a table"
          text="Meals are served in turns at lunch and dinner: check the free seats for your party and book ahead."
          to={routes.checkAvailability}
          linkText="Check availability"
          icon={CalendarSearch}
        />
        <ActionCard
          id="meals-and-menus"
          photo={hut.photos.meals}
          title="Meals and menus"
          text="See the times of lunch and dinner and the menu of each meal."
          to={routes.meals}
          linkText="Meals"
          icon={Soup}
        />
      </Row>

      <section aria-labelledby="about" className="mb-3">
        <div className="d-flex align-items-center gap-2 mb-2">
          <Info aria-hidden="true" size={28} className="mh-card-icon" />
          <h2 id="about" className="h3 mb-0">
            About the hut
          </h2>
        </div>
        <p className="mb-0">{hut.description}</p>
      </section>

      {/* Under "About the hut": Location and How to get there side by side from 768px, stacked on a phone. */}
      <Row xs={1} md={2} className="g-3 mb-4">
        <Col>
          <InfoCard id="location" icon={MapPin} title="Location">
            {hut.location}
          </InfoCard>
        </Col>
        <Col>
          <InfoCard id="getting-there" icon={Route} title="How to get there">
            {hut.gettingThere}
          </InfoCard>
        </Col>
      </Row>

      <section aria-labelledby="points-of-interest" className="mb-4">
        <div className="d-flex align-items-center gap-2 mb-3">
          <Binoculars aria-hidden="true" size={28} className="mh-card-icon" />
          <h2 id="points-of-interest" className="h3 mb-0">
            Points of interest
          </h2>
        </div>
        {hut.pointsOfInterest.length === 0 ? (
          <p className="mb-0">Points of interest – coming soon.</p>
        ) : (
          /* One card per row on phones, two on tablets, four on large screens. */
          <Row as="ul" xs={1} md={2} xl={4} className="g-3 list-unstyled mb-0">
            {hut.pointsOfInterest.map((poi) => (
              <Col as="li" key={poi.name}>
                <Card className="h-100">
                  {poi.photo && <Photo photo={poi.photo} className="card-img-top mh-home-poi-photo" />}
                  <Card.Body>
                    <div className="d-flex flex-column align-items-start gap-1 mb-2">
                      <h3 className="h5 mb-0">{poi.name}</h3>
                      <span className="mh-home-walk badge rounded-pill">
                        <Footprints aria-hidden="true" size={14} className="me-1" />
                        <span aria-hidden="true">{walkingTime(poi.walkingTimeMin)} walk</span>
                        <span className="visually-hidden">{walkingTimeInWords(poi.walkingTimeMin)} walk</span>
                      </span>
                    </div>
                    <p className="mb-0">{poi.description}</p>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </section>
    </>
  );
}
