// Kakao verification worker retired to comply with Kakao Local API data-retention policy.
// Live search remains available through search-studios-kakao; this worker must not
// persist API-derived names, addresses, coordinates, scores, or matching metadata.
Deno.serve((req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-crawl-secret",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }
  return new Response(
    JSON.stringify({ error: "Kakao verification persistence has been retired." }),
    {
      status: 410,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
});
