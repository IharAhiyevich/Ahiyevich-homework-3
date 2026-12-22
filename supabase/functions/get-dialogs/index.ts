// GET /functions/v1/get-dialogs — dialogs of the bot for the admin app (docs/api/admin-api.md).
import {getDialogsUseCase} from "../../src/application/get-dialogs-use-case.ts";
import {adminHttp} from "../../src/presentation/admin-http.ts";
import {getDialogsPresenter} from "../../src/presentation/get-dialogs-presenter.ts";

Deno.serve((request) =>
    adminHttp.handle(request, async () => getDialogsPresenter.present(await getDialogsUseCase.execute()))
);
