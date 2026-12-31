/** Every weigh-in of a finished plan's period. */
import type { GetMeasurementsResponse, MeasurementDto } from '@/api/generated';
import { getClientMeasurements } from '@/api/measurements';

/** The endpoint's page-size limit. */
const PAGE_SIZE = 100;

export interface PeriodRange {
  from: string;
  to: string;
}

/** Local start of `start` to local end of `end`, both calendar dates at UTC midnight; undefined for no period. */
export function periodRange(start: Date | undefined, end: Date | undefined): PeriodRange | undefined {
  if (!start || !end || end < start) {
    return undefined;
  }
  const local = (date: Date, ...time: [number, number, number, number]) =>
    new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), ...time).toISOString();
  return { from: local(start, 0, 0, 0, 0), to: local(end, 23, 59, 59, 999) };
}

export async function getPeriodMeasurements(clientId: string, { from, to }: PeriodRange): Promise<GetMeasurementsResponse> {
  const items: MeasurementDto[] = [];
  let totalCount = 0;
  for (let page = 1; page === 1 || items.length < totalCount; page += 1) {
    const response = await getClientMeasurements(clientId, page, PAGE_SIZE, from, to);
    const batch = response.items ?? [];
    items.push(...batch);
    totalCount = response.totalCount ?? 0;
    if (batch.length === 0) {
      break;
    }
  }
  return { items, totalCount, page: 1 };
}
