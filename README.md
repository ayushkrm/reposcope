# RepoScope

Paste a GitHub repo link and get an AI health score with tips to improve it.

## Tech stack

- **Frontend:** React + Vite
- **Backend:** Node.js + Express
- **Data:** GitHub API
- **AI:** Google Gemini

## How to run

Use two terminals: one for the server, one for the client.

**1. Server** (http://localhost:5000). Inside `server/`, run `npm install`, then create a `.env` file:

```
GEMINI_API_KEY=your_gemini_key
GITHUB_TOKEN=your_github_token
```

Then run `npm run dev`.

**2. Client** (http://localhost:5173). Inside `client/`, run `npm install`, then `npm run dev`.

Open http://localhost:5173, paste a repo link, and click **Analyze**.

## Folder structure

```
reposcope/
├── server/   Express API (server.js, github.js, llm.js)
└── client/   React app built with Vite
```
