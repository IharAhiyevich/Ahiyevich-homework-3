// HTTP rules shared by the admin functions (docs/api/admin-api.md): CORS headers in every answer, OPTIONS,
// GET only, JSON, one shape of errors.

export type ApiResponse = {status: number; body: unknown};

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const adminHttp = {
    async handle(request: Request, route: (params: URLSearchParams) => Promise<ApiResponse>): Promise<Response> {
        // Preflight request of the browser
        if (request.method === "OPTIONS") return new Response(null, {status: 204, headers: CORS_HEADERS});

        const {status, body} = await respond(request, route);
        return Response.json(body, {status, headers: CORS_HEADERS});
    },

    error(status: number, code: string, message: string): ApiResponse {
        return {status, body: {error: {code, message}}};
    },
};

async function respond(request: Request, route: (params: URLSearchParams) => Promise<ApiResponse>): Promise<ApiResponse> {
    if (request.method !== "GET") return adminHttp.error(405, "method-not-allowed", "Only GET is allowed");

    try {
        return await route(new URL(request.url).searchParams);
    } catch (error) {
        console.error("Admin API failed:", error);
        return adminHttp.error(500, "internal-error", "Unexpected error");
    }
}
