import {messageLogClient} from "../adapters/message-log-client.ts";
import {type SendResult, telegramApiClient} from "../adapters/telegram-api-client.ts";

// Shared by the use cases: sends a reply of the bot and logs it (spec 05, FR-2).
// Only a reply Telegram has accepted is logged. The result is the result of sending: a failure to save
// is written to the console by the adapter and changes nothing for the user (FR-3).
export const replySender = {
    async sendText(chatId: number, text: string, {log = true}: {log?: boolean} = {}): Promise<SendResult> {
        const sent = await telegramApiClient.sendMessage(chatId, text);
        if (log) await logReply(chatId, text, sent);
        return sent;
    },

    // The log keeps the address of the picture, not the caption (FR-2.2). The mark is a data format, not a text for the user.
    async sendPhoto(chatId: number, photoUrl: string, caption?: string): Promise<SendResult> {
        const sent = await telegramApiClient.sendPhoto(chatId, photoUrl, caption);
        await logReply(chatId, messageLogClient.photoText(photoUrl), sent);
        return sent;
    },
};

async function logReply(chatId: number, text: string, sent: SendResult): Promise<void> {
    if (sent.status !== "ok") return;
    await messageLogClient.save({chatId, messageId: sent.messageId, role: "assistant", text, sentAt: sent.sentAt});
}
