import {
  ButtonLink,
  Card,
  formatDate,
  Icon,
  WarrantyProgress,
} from '@/components/ui';
import type { Item } from '@/lib/validations/item';
import {
  getClaimPhone,
  phoneHref,
  WARRANTY_TYPES,
  type Warranty,
} from '@/lib/validations/warranty';

/** Time left, what is covered and who to call, for one item. */
export function WarrantyCard({ item }: { item: Item }) {
  const { warranties, warrantyEnd } = item;
  const path = `/dashboard/items/${item.id}/warranties`;
  const hasBoth = warranties.length > 1;
  const claimPhone = getClaimPhone(item);

  const editLink = (warranty: Warranty) => (
    <ButtonLink
      variant="quiet"
      icon="pencil"
      href={`${path}/${warranty.id}`}
      aria-label={`Edit ${WARRANTY_TYPES[warranty.type].toLowerCase()} warranty`}
    >
      Edit
    </ButtonLink>
  );

  if (!warrantyEnd) {
    return (
      <Card icon="shield-check" title="Warranty">
        <div className="cv-stack">
          <p>Add the warranty to see how long this item is covered.</p>
          <ButtonLink variant="secondary" icon="plus" block href={`${path}/new`}>
            Add warranty
          </ButtonLink>
        </div>
      </Card>
    );
  }
  return (
    <Card
      icon="shield-check"
      title="Warranty"
      action={!hasBoth && editLink(warranties[0])}
    >
      <WarrantyProgress
        startDate={warranties[0].startDate}
        endDate={warrantyEnd}
      />
      {warranties.map((warranty) => (
        <div key={warranty.id} className="cv-cover">
          <p>
            {WARRANTY_TYPES[warranty.type]} warranty from {warranty.provider}
            {hasBoth && `, until ${formatDate(warranty.endDate)}`}.
            {warranty.coverage && ` ${warranty.coverage}`}
          </p>
          {hasBoth && editLink(warranty)}
        </div>
      ))}
      <div className="cv-stack">
        {claimPhone && (
          <a
            className="cv-btn cv-btn--primary cv-btn--block"
            href={phoneHref(claimPhone)}
          >
            <Icon name="phone" />
            Call to claim
          </a>
        )}
        {!hasBoth && (
          <ButtonLink variant="secondary" icon="plus" block href={`${path}/new`}>
            {warranties[0].type === 'STANDARD'
              ? 'Add extended warranty'
              : 'Add standard warranty'}
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
