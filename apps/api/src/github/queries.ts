// GraphQL documents. Page sizes keep each query well under GitHub's node limits.

export const PULL_REQUESTS_QUERY = /* GraphQL */ `
  query RepoPullRequests($owner: String!, $name: String!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      pullRequests(first: 50, after: $cursor, orderBy: { field: CREATED_AT, direction: DESC }) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          number
          title
          createdAt
          mergedAt
          closedAt
          state
          authorAssociation
          author {
            login
            __typename
          }
          comments(first: 20) {
            nodes {
              author {
                login
                __typename
              }
              authorAssociation
              createdAt
              body
            }
          }
          reviews(first: 20) {
            nodes {
              author {
                login
                __typename
              }
              authorAssociation
              submittedAt
              body
            }
          }
        }
      }
    }
  }
`;

export const ISSUES_QUERY = /* GraphQL */ `
  query RepoIssues($owner: String!, $name: String!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      issues(first: 50, after: $cursor, orderBy: { field: CREATED_AT, direction: DESC }) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          number
          title
          createdAt
          closedAt
          state
          authorAssociation
          author {
            login
            __typename
          }
          comments(first: 20) {
            nodes {
              author {
                login
                __typename
              }
              authorAssociation
              createdAt
              body
            }
          }
        }
      }
    }
  }
`;

export const COMMITS_QUERY = /* GraphQL */ `
  query RepoCommits($owner: String!, $name: String!, $since: GitTimestamp!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, since: $since, after: $cursor) {
              pageInfo {
                hasNextPage
                endCursor
              }
              nodes {
                committedDate
                author {
                  name
                  user {
                    login
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const COUNTS_QUERY = /* GraphQL */ `
  query RepoCounts(
    $openPrs: String!
    $openIssues: String!
    $stalePrs: String!
    $staleIssues: String!
  ) {
    openPrs: search(query: $openPrs, type: ISSUE, first: 1) {
      issueCount
    }
    openIssues: search(query: $openIssues, type: ISSUE, first: 1) {
      issueCount
    }
    stalePrs: search(query: $stalePrs, type: ISSUE, first: 1) {
      issueCount
    }
    staleIssues: search(query: $staleIssues, type: ISSUE, first: 1) {
      issueCount
    }
  }
`;

/** One aliased search per author: "did this person have a merged PR before?" */
export function buildPriorMergedQuery(count: number): string {
  const indexes = Array.from({ length: count }, (_, i) => i);
  const vars = indexes.map((i) => `$q${i}: String!`).join(', ');
  const fields = indexes
    .map((i) => `a${i}: search(query: $q${i}, type: ISSUE, first: 1) { issueCount }`)
    .join('\n');
  return `query PriorMerged(${vars}) {\n${fields}\n}`;
}
