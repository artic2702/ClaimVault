import Link from 'next/link';
import {
  ButtonLink,
  Card,
  ItemThumb,
  ListRow,
  WarrantyProgress,
} from '@/components/ui';

const EXAMPLE = [
  ['Price', '₹38,990'],
  ['Bought on', '06 Jan 2026'],
  ['Shop', 'Vijay Sales, Andheri'],
  ['Tonnage', '1.5 ton'],
  ['Serial number', '4503214A21B00817'],
];

export default function HomePage() {
  return (
    <div className="cv-app min-h-dvh">
      <header className="cv-landing cv-landing__top">
        <p className="cv-wordmark">ClaimVault</p>
        <ButtonLink variant="quiet" href="/login">
          Sign in
        </ButtonLink>
      </header>

      <main className="cv-landing">
        <section className="cv-landing__hero">
          <div className="cv-landing__pitch">
            <h1>Never miss a warranty claim</h1>
            <p>
              When the AC stops cooling, the service centre asks what you bought,
              when and where. ClaimVault keeps the answers for everything in your
              home.
            </p>
            <ButtonLink href="/register">Create your account</ButtonLink>
          </div>

          <figure className="cv-landing__example">
            <div className="cv-title">
              <ItemThumb category="AC" />
              <div>
                <h2>Voltas 1.5 ton split AC</h2>
                <p className="cv-muted">Voltas, air conditioner</p>
              </div>
            </div>
            <Card icon="shield-check" title="Warranty">
              <WarrantyProgress
                startDate="2026-01-06"
                endDate="2027-01-05"
                today="2026-12-24"
              />
            </Card>
            <Card icon="receipt-indian-rupee" title="Details">
              <dl className="cv-dl">
                {EXAMPLE.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <figcaption className="cv-muted">An example item</figcaption>
          </figure>
        </section>

        <Card flush>
          <ListRow
            icon="plus"
            title="Add it once"
            detail="Name, category and purchase date are enough. Add the rest when you have the bill in hand."
          />
          <ListRow
            icon="camera"
            title="Keep the bill"
            detail="Photograph the bill and warranty card before they fade or get lost."
          />
          <ListRow
            icon="shield-check"
            title="See the time left"
            detail="Know which warranties end soon, and who to call for a claim."
          />
          <ListRow
            icon="search"
            title="Find it in seconds"
            detail="Search by name, brand, shop or serial number."
          />
          <ListRow
            icon="lock"
            title="Private to you"
            detail="Only you can see what is in your personal vault."
          />
          <ListRow
            icon="house"
            title="Share with family"
            detail="Invite them to a family vault with a code. You decide who can delete."
          />
        </Card>
      </main>

      <footer className="cv-landing cv-muted">
        <Link href="/status" className="cv-link">
          Service status
        </Link>
      </footer>
    </div>
  );
}
