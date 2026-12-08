// server.js — starts the backend. Run: npm run dev
import "dotenv/config";
import express from "express";
import cors from "cors";
import { getOwnerAndRepo, getRepoData } from "./github.js";
import { askGemini } from "./llm.js";

const app = express();
app.use(cors());          // allow the React app to talk to this server
app.use(express.json());  // understand JSON sent by React

// Test page: open http://localhost:5000
app.get("/", (req, res) => {
  res.send("RepoScope server is running");
});

// Main feature: React sends a repo link, we send back data + AI score
app.post("/analyze", async (req, res) => {
  try {
    const link = req.body.link;
    const { owner, repo } = getOwnerAndRepo(link);
    const repoData = await getRepoData(owner, repo);
    const aiReport = await askGemini(repoData);
    res.json({ repoData, aiReport });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(5000, () => {
  console.log("Server running on http://localhost:5000");
});