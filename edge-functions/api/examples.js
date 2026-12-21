import { collectExamples } from "../../app/api/examples/providers.js";

export async function onRequestGet({ request }) {
  const word = (new URL(request.url).searchParams.get("word") || "").trim().slice(0, 80);
  try {
    const result = word ? await collectExamples(word) : { examples: [], partial: false };
    return new Response(JSON.stringify(result), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });
  } catch {
    return new Response('{"examples":[],"partial":true}', { headers: { "Content-Type": "application/json" } });
  }
}
