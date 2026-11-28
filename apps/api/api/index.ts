// Vercel entry point: one serverless function serves the whole Express API (vercel.json
// rewrites every path here). Analyses run after the response, kept alive with waitUntil.
import { waitUntil } from '@vercel/functions';
import { createRuntime } from '../src/bootstrap';

const { app } = createRuntime(process.env, { mode: 'serverless', track: waitUntil });

export default app;
