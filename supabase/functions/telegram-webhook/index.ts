// POST /functions/v1/telegram-webhook — Telegram delivers every update here.
// The function owns the HTTP part: the secret header, the JSON body, mapping an update to a message.
// Everything after that is the shared code in supabase/src.
import {config} from "../../src/config.ts";
import {telegramMessageRouter} from "../../src/presentation/telegram-message-router.ts";

Deno.serve(async (request) => {
    if (request.method !== "POST") {
        return Response.json({message: "Method Not Allowed"}, {status: 405});
    }

    // Telegram sends back the secret_token given to setWebhook; anything else is not Telegram
    if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== config.WEBHOOK_SECRET) {
        return Response.json({message: "Unauthorized"}, {status: 401});
    }

    const update = await request.json().catch(() => null);
    const message = update?.message;

    // Edited messages, reactions and other updates carry no "message": ignore them without a reply
    if (!message) return Response.json({});

    try {
        // Stickers and photos have no text and get the default reply
        await telegramMessageRouter.route({
            chatId: message.chat.id,
            messageId: message.message_id,
            sentAt: new Date(message.date * 1000), // Telegram gives seconds
            text: message.text,
            firstName: message.from?.first_name,
            lastName: message.from?.last_name,
            username: message.from?.username,
        });
    } catch (error) {
        console.error("Telegram update handling failed:", error);
    }

    // Always 200: otherwise Telegram keeps re-delivering the same update
    return Response.json({});
});
