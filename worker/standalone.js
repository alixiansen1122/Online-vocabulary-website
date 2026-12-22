import { dictionaryResponse } from "../app/api/examples/dictionary.js";
import { collectExamples } from "../app/api/examples/providers.js";

function json(data, cache = "no-store") {
  return Response.json(data, { headers: { "Cache-Control": cache } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/examples") {
      if (url.searchParams.get("mode")==="lookup") return dictionaryResponse(url.searchParams.get("word"));
      const word = (url.searchParams.get("word") || "").trim().slice(0, 80);
      if (!word) return json({ examples: [], partial: false });
      try {
        return json(await collectExamples(word), "public, max-age=3600");
      } catch {
        return json({ examples: [], partial: true });
      }
    }
    // Preserve the existing response for older tabs. No user data is stored on this Worker.
    if (url.pathname === "/api/state" || url.pathname === "/api/stats") {
      return json({ offline: true, hasState: false, state: null });
    }
    return env.ASSETS.fetch(request);
  },
};
