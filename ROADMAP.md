# Roadmap

Ideas, roughly in priority order. Open an issue before starting on one.

## Next

- [ ] Integration tests against real Postgres/Redis in CI (service containers)
- [ ] Share ETag cache across workers via Redis instead of per-process memory
- [ ] OpenGraph image for share pages (score card rendered with `next/og`)
- [ ] Re-score old snapshots when a new prompt version ships (facts are kept, so no re-fetch)
- [ ] Per-repo "why did the score change?" diff between two snapshots

## Later

- [ ] Organization view: health of every repo in an org
- [ ] Email/Slack digest when a watched repo's score drops
- [ ] More facts: release cadence, CI pass rate, security policy, funding
- [ ] Second LLM provider behind `LLM_PROVIDER`, plus an eval set to compare scoring quality
- [ ] Public API with API keys

## Maybe

- [ ] GitHub App instead of OAuth App (finer-grained permissions, higher rate limits)
- [ ] Self-hosting guide with Docker Compose for all services
