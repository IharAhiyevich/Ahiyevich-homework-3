// GET or POST /functions/v1/set-webhook — registers <PUBLIC_URL>/functions/v1/telegram-webhook in Telegram
// together with WEBHOOK_SECRET. Safe to call again: Telegram just replaces the webhook with the same one.
// Any other method gets 405 and changes nothing. The answer never contains the token or the secret.
import {config} from "../../src/config.ts";
import {telegramApiClient} from "../../src/adapters/telegram-api-client.ts";

Deno.serve(async (request) => {
    if (request.method !== "GET" && request.method !== "POST") {
        return Response.json({message: "Method Not Allowed"}, {status: 405});
    }

    if (!config.PUBLIC_URL) {
        return Response.json({ok: false, description: "PUBLIC_URL is not set"}, {status: 500});
    }

    const webhookUrl = new URL("/functions/v1/telegram-webhook", config.PUBLIC_URL).toString();
    const answer = await telegramApiClient.setWebhook(webhookUrl);
    console.log("setWebhook:", webhookUrl, answer.ok, answer.description);

    return Response.json(
        {ok: answer.ok, webhookUrl, description: answer.description},
        {status: answer.ok ? 200 : 502},
    );
});
