import { z } from 'zod';

export const CLICK_QUEUE = 'clicks';
export const CLICK_POISON_QUEUE = 'clicks-poison';

export const clickEventSchema = z.object({
  eventId: z.uuid(),
  code: z.string().min(1),
  clickedAt: z.iso.datetime(),
});

export type ClickEvent = z.infer<typeof clickEventSchema>;
