import {messageLogClient} from "../adapters/message-log-client.ts";

type UserMessage = {
    chatId: number;
    messageId: number;
    sentAt: Date;
    text?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
};

// Logs a message of the user (spec 05, FR-1). It never fails: the bot answers even when nothing is saved (FR-3).
export const logUserMessageUseCase = {
    async execute({text, ...message}: UserMessage): Promise<void> {
        // Stickers, photos and voice messages are not logged
        if (text === undefined) return;

        await messageLogClient.save({...message, role: "user", text});
    },
};
