import { z } from 'zod';
import { dateString } from '../utils/dates';

const homestayId = z.coerce.number().int().positive();

export const overviewQuery = z.object({ date: dateString.optional(), homestayId: homestayId.optional() });
export type OverviewQuery = z.infer<typeof overviewQuery>;
