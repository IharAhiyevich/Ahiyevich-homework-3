import type {GetDialogsResult} from "../application/get-dialogs-use-case.ts";
import {adminHttp, type ApiResponse} from "./admin-http.ts";

const PREVIEW_LENGTH = 100;

// Result of getDialogsUseCase → HTTP status and JSON (docs/api/admin-api.md)
export const getDialogsPresenter = {
    present(result: GetDialogsResult): ApiResponse {
        if (result.status !== "ok") return adminHttp.error(503, "unavailable", "Message log is unavailable");

        const dialogs = result.dialogs.map(({chatId, firstName, lastName, username, lastMessage}) => ({
            // Telegram ids may not fit into a JavaScript number: they go as strings
            chatId: String(chatId),
            firstName,
            lastName,
            username,
            lastMessage: {...lastMessage, text: preview(lastMessage.text)},
        }));
        return {status: 200, body: {dialogs}};
    },
};

// By characters, not UTF-16 units, so that an emoji is never cut in half
function preview(text: string): string {
    const characters = Array.from(text);
    return characters.length <= PREVIEW_LENGTH ? text : `${characters.slice(0, PREVIEW_LENGTH - 1).join("")}…`;
}
