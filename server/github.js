// github.js — gets information about a repo from GitHub

// Step 1: get "owner" and "repo" out of the link
// "https://github.com/facebook/react" → split by "/" →
// ["https:", "", "github.com", "facebook", "react"]
export function getOwnerAndRepo(link) {
  const parts = link.split("/");
  const owner = parts[3];
  const repo = parts[4];
  return { owner, repo };
}

// Step 2: ask GitHub for data about the repo
export async function getRepoData(owner, repo) {
  const options = {
    headers: { Authorization: "Bearer " + process.env.GITHUB_TOKEN },
  };

  // Request 1: basic info (stars, forks, issues, dates)
  const infoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`, options);
  if (!infoResponse.ok) {
    throw new Error("Repo not found or GitHub token is wrong");
  }
  const info = await infoResponse.json();

  // Request 2: community files (README, LICENSE, CONTRIBUTING)
  const communityResponse = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/community/profile`,
    options
  );
  const community = await communityResponse.json();

  // Step 3: keep only what we need
  const lastPush = new Date(info.pushed_at);
  const today = new Date();
  const daysSinceLastPush = Math.floor((today - lastPush) / (1000 * 60 * 60 * 24));

  return {
    name: info.full_name,
    description: info.description,
    stars: info.stargazers_count,
    forks: info.forks_count,
    openIssues: info.open_issues_count,
    daysSinceLastPush: daysSinceLastPush,
    hasReadme: community.files.readme !== null,
    hasLicense: community.files.license !== null,
    hasContributing: community.files.contributing !== null,
  };
}