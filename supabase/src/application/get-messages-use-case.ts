import {type LoggedMessage, messageLogClient} from "../adapters/message-log-client.ts";

export type GetMessagesResult =
    | {status: "ok"; messages: LoggedMessage[]; page: number; pageSize: number; total: number; totalPages: number}
    | {status: "invalid-page"}
    | {status: "invalid-chat-id"}
    | {status: "unavailable"};

const PAGE_SIZE = 5;
const MAX_PAGE = 1_000_000;

export const getMessagesUseCase = {
    // A page of messages, newest first (spec 06, FR-3). Without chatId — of all dialogs, without page — the first one.
    // Malformed parameters come as NaN: validity is decided here.
    async execute({chatId, page = 1}: {chatId?: number; page?: number}): Promise<GetMessagesResult> {
        if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return {status: "invalid-page"};
        if (chatId !== undefined && !Number.isSafeInteger(chatId)) return {status: "invalid-chat-id"};

        const result = await messageLogClient.getMessages({chatId, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE});
        if (result.status !== "ok") return {status: "unavailable"};

        const {messages, total} = result;
        return {status: "ok", messages, page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE)};
    },
};
