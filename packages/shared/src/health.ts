import { z } from 'zod';

// Shared so the API and any client (web, uptime checks) agree on the shape of /health.
export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  uptimeSeconds: z.number().nonnegative(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
