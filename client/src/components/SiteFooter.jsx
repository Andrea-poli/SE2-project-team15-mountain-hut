// H1: footer of every page, under the main area (PageLayout): the hut, its only address and its social accounts.
// Small text and little padding, so it stays short also under the forms and on a phone.
// Plain text, nothing to click (no links: the hut and its accounts are invented). Texts in content/hut.js.
// From 768px each of the three blocks is centred in its column, so the three are balanced across the page;
// on a phone they are stacked and aligned on the left.
import { Globe, Mail, MapPin, Mountain, Phone } from 'lucide-react';
import Col from 'react-bootstrap/Col';
import Container from 'react-bootstrap/Container';
import Row from 'react-bootstrap/Row';
import { Facebook, Instagram, TwitterX } from 'react-bootstrap-icons';
import { hut } from '../content/hut.js';
import './SiteFooter.css';

// Icons of the social accounts (Bootstrap Icons, MIT): the icon stands for the name of the social.
const SOCIAL_ICONS = { Instagram, Facebook, X: TwitterX };

export default function SiteFooter() {
  const { contacts } = hut;
  return (
    <footer className="mh-site-footer">
      <Container className="py-3 py-md-4">
        <Row xs={1} md={3} className="g-3">
          <Col className="d-flex justify-content-md-center">
            <div>
              <p className="mh-site-footer-logo d-flex align-items-center gap-2 mb-2">
                <Mountain aria-hidden="true" size={26} />
                {hut.name}
              </p>
              <p className="mb-1 d-flex align-items-start gap-2">
                <Globe aria-hidden="true" size={16} className="mh-site-footer-icon" />
                {contacts.website}
              </p>
            </div>
          </Col>
          <Col className="d-flex justify-content-md-center">
            <div>
              {/* The name is already next to the logo. */}
              <p className="fw-bold mb-1">{contacts.area}</p>
              <p className="mb-1 d-flex align-items-start gap-2">
                <MapPin aria-hidden="true" size={16} className="mh-site-footer-icon" />
                {contacts.address}
              </p>
              <p className="mb-1 d-flex align-items-start gap-2">
                <Phone aria-hidden="true" size={16} className="mh-site-footer-icon" />
                Tel. {contacts.phone}
              </p>
              <p className="mb-0 d-flex align-items-start gap-2">
                <Mail aria-hidden="true" size={16} className="mh-site-footer-icon" />
                {contacts.email}
              </p>
            </div>
          </Col>
          <Col className="d-flex justify-content-md-center">
            <div>
              <p className="mh-site-footer-title mb-2">Follow us</p>
              <ul className="list-unstyled mb-0">
                {contacts.socials.map(({ label, value }) => {
                  const Icon = SOCIAL_ICONS[label];
                  return (
                    <li key={label} className="mb-1 d-flex align-items-start gap-2">
                      {/* Only the icon says which social it is, so it has the name for screen readers. */}
                      <Icon role="img" aria-label={label} size={16} className="mh-site-footer-icon" />
                      <span>{value}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Col>
        </Row>
      </Container>
    </footer>
  );
}
