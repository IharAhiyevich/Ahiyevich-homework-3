import {type Dialog, messageLogClient} from "../adapters/message-log-client.ts";

export type GetDialogsResult = {status: "ok"; dialogs: Dialog[]} | {status: "unavailable"};

// PostgREST returns at most 1000 rows per request, so the limit is explicit (docs/api/admin-api.md)
const MAX_DIALOGS = 1000;

export const getDialogsUseCase = {
    // Dialogs of the admin app, the freshest first (spec 06, FR-1)
    execute(): Promise<GetDialogsResult> {
        return messageLogClient.getDialogs({limit: MAX_DIALOGS});
    },
};
