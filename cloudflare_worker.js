/* =========================================================================
   CLOUDFLARE WORKER  —  proxy between Qualtrics and the Claude API
   -------------------------------------------------------------------------
   Why this exists: the API key stays here as an encrypted secret instead of
   sitting in the Qualtrics page source where participants can read it.

   Edit ALLOWED_ORIGINS and STUDY_TOKEN below, then deploy.
   Setup instructions in README.md.
   ========================================================================= */

// Only these origins may call the Worker. Take the value from the address
// bar of your survey preview, scheme included, no trailing slash.
const ALLOWED_ORIGINS = [
  "https://YOURBRAND.qualtrics.com",       // EDIT THIS
  "https://YOURBRAND.co1.qualtrics.com"    // EDIT THIS
];

// A second lock. The Qualtrics script must send the same value in the
// x-study-token header. Stops anyone who copies your Worker URL from a
// browser devtools panel and tries to use it from their own page.
const STUDY_TOKEN = "YOUR-STUDY-TOKEN";

// Server-side limits. The browser cannot raise these, whatever it sends.
const MODEL = "claude-sonnet-5";
const INFERENCE_GEO = "us";     // pins inference to US infrastructure
const MAX_TOKENS_CAP = 3000;
const MAX_BODY_BYTES = 400000;  // rejects absurdly long conversations

export default {
  async fetch(request, env) {

    const origin = request.headers.get("Origin") || "";
    const originAllowed = ALLOWED_ORIGINS.includes(origin);

    const corsHeaders = {
      "Access-Control-Allow-Origin": originAllowed ? origin : "null",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type, x-study-token",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };

    const reject = (status, message) =>
      new Response(message, { status, headers: corsHeaders });

    // The browser sends this before the real request. Answer it first.
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!originAllowed)          return reject(403, "Origin not allowed");
    if (request.method !== "POST") return reject(405, "Method not allowed");
    if (STUDY_TOKEN && request.headers.get("x-study-token") !== STUDY_TOKEN) {
      return reject(403, "Invalid study token");
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return reject(413, "Request too large");

    let body;
    try {
      body = JSON.parse(raw);
    } catch (err) {
      return reject(400, "Malformed JSON");
    }

    // Overwrite the cost-relevant fields regardless of what arrived.
    body.model = MODEL;
    body.inference_geo = INFERENCE_GEO;
    body.max_tokens = Math.min(body.max_tokens || 2000, MAX_TOKENS_CAP);

    let upstream;
    try {
      upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify(body)
      });
    } catch (err) {
      // Network failure reaching Anthropic. 502 is retried by the client.
      return reject(502, "Upstream unreachable");
    }

    // Pass the response through untouched, including error bodies, so the
    // Qualtrics script can tell a rate limit from a bad request.
    // Note: nothing is logged here on purpose. Adding console.log(raw) would
    // write participant text into Cloudflare's log storage.
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { ...corsHeaders, "content-type": "application/json" }
    });
  }
};
