import type {
  ClientRequestProposalDiscountDto,
  ClientRequestProposalPackageDto,
  PublicProfilePackageDto,
} from '@/api/generated';
import { PackageCard } from '@/components/coach/PackageCard';
import { priceAfterDiscount } from '@/components/payments/format';

type ProposalPackageCardProps = {
  pack: ClientRequestProposalPackageDto;
  /** The discount the coach added; the card then shows only the price after it, highlighted. */
  discount: ClientRequestProposalDiscountDto | undefined;
  /**
   * The same package on the coach's profile, which holds what the proposal does not carry: the
   * description and how many payments it runs for. Undefined when the profile does not list it.
   */
  profilePackage: PublicProfilePackageDto | undefined;
  /** False while payments are hidden: the price and its period unit are left out. */
  showPrices: boolean;
};

/** The package a coach proposes: the profile's package card with the final price after any discount. */
export function ProposalPackageCard({ pack, discount, profilePackage, showPrices }: ProposalPackageCardProps) {
  const discountName = discount?.name?.trim();

  return (
    <PackageCard
      pack={{
        ...pack,
        price: priceAfterDiscount(pack.price ?? 0, discount),
        description: profilePackage?.description?.trim() || undefined,
        runsForPayments: profilePackage?.runsForPayments,
      }}
      showPrices={showPrices}
      discountLabel={discountName || undefined}
      hideRuns={profilePackage === undefined}
    />
  );
}
