// GET /functions/v1/get-messages?chatId=<id>&page=<n> — a page of messages for the admin app (docs/api/admin-api.md).
import {getMessagesUseCase} from "../../src/application/get-messages-use-case.ts";
import {adminHttp} from "../../src/presentation/admin-http.ts";
import {getMessagesPresenter} from "../../src/presentation/get-messages-presenter.ts";

Deno.serve((request) =>
    adminHttp.handle(request, async (params) => {
        const result = await getMessagesUseCase.execute({
            chatId: parseInteger(params.get("chatId")),
            page: parseInteger(params.get("page")),
        });
        return getMessagesPresenter.present(result);
    })
);

// No parameter → undefined; not an integer → NaN: the use case decides what is valid
function parseInteger(value: string | null): number | undefined {
    if (value === null) return undefined;
    return /^-?\d+$/.test(value) ? Number(value) : NaN;
}
