import 'dotenv/config';
import { parseRepoSlug } from '@reposcope/shared';
import { collectFacts } from '../github/collectFacts';

// Usage: npm run facts -- owner/name
// Needs GITHUB_TOKEN (e.g. from `gh auth token`). The app itself uses the logged-in user's
// token; this CLI is for development and debugging only.
async function main(): Promise<void> {
  const arg = process.argv[2];
  const slug = arg ? parseRepoSlug(arg) : null;
  if (!slug) {
    console.error('Usage: npm run facts -- owner/name');
    process.exit(1);
  }
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.error('Set GITHUB_TOKEN (for example: $env:GITHUB_TOKEN = (gh auth token))');
    process.exit(1);
  }
  const facts = await collectFacts({ token, owner: slug.owner, name: slug.name });
  console.log(JSON.stringify(facts, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
