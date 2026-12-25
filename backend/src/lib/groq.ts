import Groq from "groq-sdk";

const apiKey = process.env.GROQ_API_KEY;

if (!apiKey) {
  throw new Error(
    "GROQ_API_KEY is not configured in the backend environment."
  );
}

export const groq = new Groq({ apiKey });

export const GROQ_MODEL = "openai/gpt-oss-20b";