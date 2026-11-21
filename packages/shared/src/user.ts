import { z } from 'zod';

// Response of GET /me. Deliberately excludes anything sensitive (tokens, github_id).
export const MeResponseSchema = z.object({
  id: z.number().int().positive(),
  username: z.string().min(1),
  avatarUrl: z.string().url().nullable(),
});

export type MeResponse = z.infer<typeof MeResponseSchema>;
