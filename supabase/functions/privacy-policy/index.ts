Deno.serve((req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return Response.redirect("https://dlehdrb554-netizen.github.io/balletmate/privacy-policy.html", 302);
});
