import {config} from "../config.ts";

// messageId and sentAt come from the message Telegram returns after sending it
export type SendResult = {status: "ok"; messageId: number; sentAt: Date} | {status: "failed"};

// Raw Telegram answer to setWebhook
export type SetWebhookAnswer = {ok: boolean; result?: unknown; description?: string};

// Telegram Bot API. The token is part of the URL, so URLs are never written to the logs.
export const telegramApiClient = {
    baseUrl: `https://api.telegram.org/bot${config.TELEGRAM_TOKEN}`,
    timeoutMs: 10000,

    // Returns {status: "ok", messageId, sentAt} | {status: "failed"}; never throws
    sendMessage(chatId: number, text: string): Promise<SendResult> {
        return this.call("sendMessage", {chat_id: chatId, text});
    },

    // Telegram downloads the photo from photoUrl itself, the user sees a picture, not a link.
    // caption is optional. Returns {status: "ok", messageId, sentAt} | {status: "failed"} (e.g. Telegram could not download the picture);
    // never throws
    sendPhoto(chatId: number, photoUrl: string, caption?: string): Promise<SendResult> {
        return this.call("sendPhoto", {chat_id: chatId, photo: photoUrl, caption});
    },

    // Returns the raw Telegram answer: {ok, result, description}. Calling it again with the same url is safe.
    async setWebhook(webhookUrl: string): Promise<SetWebhookAnswer> {
        try {
            const response = await fetch(`${this.baseUrl}/setWebhook`, {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({url: webhookUrl, secret_token: config.WEBHOOK_SECRET}),
                signal: AbortSignal.timeout(this.timeoutMs),
            });
            return await response.json() as SetWebhookAnswer;
        } catch (error) {
            console.error("Telegram setWebhook failed:", errorName(error));
            return {ok: false, description: "Telegram is unreachable"};
        }
    },

    async call(method: string, body: Record<string, unknown>): Promise<SendResult> {
        try {
            const response = await fetch(`${this.baseUrl}/${method}`, {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(this.timeoutMs),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok || !data.ok) {
                console.error(`Telegram ${method} failed:`, response.status, data.description);
                return {status: "failed"};
            }
            // Telegram gives the date in seconds
            return {status: "ok", messageId: data.result.message_id, sentAt: new Date(data.result.date * 1000)};
        } catch (error) {
            console.error(`Telegram ${method} failed:`, errorName(error));
            return {status: "failed"};
        }
    },
};

function errorName(error: unknown): string {
    return error instanceof Error ? error.name : String(error);
}
