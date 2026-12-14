// GET /functions/v1/health → 200 {"status":"ok"}.
// Shows only that the bot is running on Supabase: no secrets, no config, no calls to external services.

Deno.serve((request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
        return Response.json({message: "Method Not Allowed"}, {status: 405});
    }
    return Response.json({status: "ok"});
});
