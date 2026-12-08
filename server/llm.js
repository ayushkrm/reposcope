// llm.js — asks Gemini (AI) to give the repo a health score

export async function askGemini(repoData) {
  // 1. Write the question for the AI, and include the repo data
  const prompt = `You are an open-source expert. Look at this GitHub repo data:
${JSON.stringify(repoData)}

Give a health score from 0 to 100.
Reply ONLY in this JSON format:
{"score": 75, "summary": "two sentences", "good": ["..."], "bad": ["..."], "tips": ["..."]}`;

  // 2. Send it to Gemini
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
    process.env.GEMINI_API_KEY;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  // 3. Read Gemini's answer (it comes back as text, so we turn it into an object)
  const data = await response.json();
  if (!response.ok) {
    throw new Error("Gemini error: " + (data.error?.message || response.status));
  }
  const answerText = data.candidates[0].content.parts[0].text;
  return JSON.parse(answerText);
}