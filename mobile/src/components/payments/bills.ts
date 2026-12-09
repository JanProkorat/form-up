import type { PaymentCoach, PaymentItem } from '@/api/payments';

/** One bill with the coach it belongs to, flattened across coaches. */
export type Bill = {
  payment: PaymentItem;
  coachId: string;
  coachName: string;
  collaborationEnded: boolean;
};

const flatten = (coaches: readonly PaymentCoach[], pick: (coach: PaymentCoach) => PaymentItem[] | undefined): Bill[] =>
  coaches.flatMap((coach) =>
    (pick(coach) ?? []).map((payment) => ({
      payment,
      coachId: coach.coachId ?? '',
      coachName: coach.coachName ?? '',
      collaborationEnded: coach.collaborationEnded === true,
    })),
  );

const byDay = (a: string | undefined, b: string | undefined): number => (a ?? '').localeCompare(b ?? '');

/** Unpaid bills across all coaches, oldest due date first. */
export function toPayBills(coaches: readonly PaymentCoach[]): Bill[] {
  return flatten(coaches, (coach) => coach.requested).sort((a, b) => byDay(a.payment.dueDate, b.payment.dueDate));
}

/** Paid bills across all coaches, most recently paid first. */
export function paidBills(coaches: readonly PaymentCoach[]): Bill[] {
  return flatten(coaches, (coach) => coach.paid).sort((a, b) =>
    byDay(b.payment.paidOn ?? b.payment.dueDate, a.payment.paidOn ?? a.payment.dueDate),
  );
}

/** Stable id of a bill for the open/closed state. */
export function billKey(bill: Bill, index: number): string {
  return bill.payment.paymentId ?? `${bill.coachId}-${index}`;
}
