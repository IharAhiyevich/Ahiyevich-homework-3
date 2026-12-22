import type {GetMessagesResult} from "../application/get-messages-use-case.ts";
import {adminHttp, type ApiResponse} from "./admin-http.ts";

// Result of getMessagesUseCase → HTTP status and JSON (docs/api/admin-api.md)
export const getMessagesPresenter = {
    present(result: GetMessagesResult): ApiResponse {
        switch (result.status) {
            case "ok": {
                const {page, pageSize, total, totalPages} = result;
                // Telegram ids may not fit into a JavaScript number: they go as strings
                const messages = result.messages.map((message) => ({
                    ...message,
                    id: String(message.id),
                    chatId: String(message.chatId),
                }));
                return {status: 200, body: {messages, page, pageSize, total, totalPages}};
            }
            case "invalid-page":
                return adminHttp.error(400, "invalid-page", "page must be an integer from 1 to 1000000");
            case "invalid-chat-id":
                return adminHttp.error(400, "invalid-chat-id", "chatId must be an integer");
            default:
                return adminHttp.error(503, "unavailable", "Message log is unavailable");
        }
    },
};
