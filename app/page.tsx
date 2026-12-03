import Image from "next/image";

const currentSite = "https://www.iltrucking.org/";
const events = [
  {
    name: "Boxing Night",
    description: "Bring your team, host customers, and connect with the Illinois trucking community.",
    type: "Networking",
  },
  {
    name: "Annual Meeting",
    description: "Meet fellow members and hear what’s ahead for trucking in Illinois.",
    type: "Industry meeting",
  },
];

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container header-inner">
          <a className="wordmark" href="/" aria-label="Illinois Trucking Association home">
            <span className="wordmark-initials" aria-hidden="true">ITA</span>
            <span aria-hidden="true">Illinois Trucking<br />Association</span>
          </a>
          <nav aria-label="Main navigation">
            <a href="#events">Events</a>
            <a href="#membership">Membership</a>
            <a className="header-action" href={currentSite}>Visit iltrucking.org <span aria-hidden="true">↗</span></a>
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="hero" aria-labelledby="headline">
          <Image
            className="hero-image"
            src="/illinois-highway.webp"
            alt=""
            fill
            sizes="(max-width: 720px) 100vw, 65vw"
            preload
          />
          <div className="container hero-inner">
            <p className="eyebrow">Illinois Trucking Association</p>
            <h1 id="headline">Moving Illinois<br />forward.</h1>
            <p className="hero-description">Connect with the people who keep freight moving. Find industry events, a voice in state policy, and a community for your business.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#events">Explore events <span aria-hidden="true">→</span></a>
              <a className="button button-outline" href="#membership">Explore membership</a>
            </div>
          </div>
        </section>
        <section id="events" className="events-section" aria-labelledby="events-heading">
          <div className="container">
            <div className="section-heading">
              <h2 id="events-heading">Signature events</h2>
              <a href={currentSite}>Visit ITA for schedules and registration <span aria-hidden="true">↗</span></a>
            </div>
            <div className="event-grid">
              {events.map((event) => (
                <article className="event-card" key={event.name}>
                  <p className="eyebrow">{event.type}</p>
                  <h3>{event.name}</h3>
                  <p>{event.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="membership" className="membership-section" aria-labelledby="membership-heading">
          <div className="container membership-inner">
            <div>
              <h2 id="membership-heading">Membership</h2>
              <p>Find a statewide network of carriers and industry partners and support advocacy for Illinois trucking.</p>
            </div>
            <a className="button button-primary" href={currentSite}>Visit ITA to join <span aria-hidden="true">↗</span></a>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span>Illinois Trucking Association</span>
          <a href={currentSite}>iltrucking.org <span aria-hidden="true">↗</span></a>
        </div>
      </footer>
    </>
  );
}
