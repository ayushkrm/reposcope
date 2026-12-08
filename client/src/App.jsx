// App.jsx — the web page the user sees
import { useState } from "react";
import "./App.css";

function App() {
  // State = variables that update the page when they change
  const [link, setLink] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Runs when the button is clicked
  async function analyze() {
    setLoading(true);
    setError("");
    setResult(null);

    const response = await fetch("http://localhost:5000/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ link: link }),
    });
    const data = await response.json();

    if (data.error) {
      setError(data.error);
    } else {
      setResult(data);
    }
    setLoading(false);
  }

  return (
    <div className="container">
      <h1>RepoScope</h1>
      <p>Check the health of any GitHub repo with AI</p>

      <input
        value={link}
        onChange={(e) => setLink(e.target.value)}
        placeholder="https://github.com/owner/repo"
      />
      <button onClick={analyze}>{loading ? "Checking..." : "Analyze"}</button>

      {error && <p className="error">{error}</p>}

      {result && (
        <div className="card">
          <h2>{result.repoData.name}</h2>
          <p>{result.repoData.description}</p>

          <div className="score">{result.aiReport.score}/100</div>
          <p>{result.aiReport.summary}</p>

          <h3>Good</h3>
          <ul>
            {result.aiReport.good.map((item) => <li key={item}>{item}</li>)}
          </ul>

          <h3>Bad</h3>
          <ul>
            {result.aiReport.bad.map((item) => <li key={item}>{item}</li>)}
          </ul>

          <h3>Tips</h3>
          <ul>
            {result.aiReport.tips.map((item) => <li key={item}>{item}</li>)}
          </ul>

          <h3>Raw numbers</h3>
          <p>⭐ Stars: {result.repoData.stars}</p>
          <p>🍴 Forks: {result.repoData.forks}</p>
          <p>🐞 Open issues: {result.repoData.openIssues}</p>
          <p>📅 Days since last update: {result.repoData.daysSinceLastPush}</p>
          <p>📄 README: {result.repoData.hasReadme ? "Yes" : "No"}</p>
          <p>⚖️ License: {result.repoData.hasLicense ? "Yes" : "No"}</p>
          <p>🤝 Contributing guide: {result.repoData.hasContributing ? "Yes" : "No"}</p>
        </div>
      )}
    </div>
  );
}

export default App;