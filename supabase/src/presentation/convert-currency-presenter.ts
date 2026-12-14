// Texts of /convert: result, errors and the format hint. Number formatting is display, so it lives here.

// What convertCurrencyUseCase got. Declared next to the presenter while the use case imports it
// (temporary exception application → presentation, AGENTS.md)
export type ConvertCurrencyResult =
    | {status: "ok"; amount: number; from: string; to: string; converted: number; rate: number; date: string}
    | {status: "invalid-request"}
    | {status: "unknown-currency"; currency?: string; from: string; to: string}
    | {status: "unavailable"};

const FORMAT_HINT = "Формат: /convert <сумма> <из валюты> <в валюту>\nНапример: /convert 100 USD EUR";

const amountFormat = new Intl.NumberFormat("en-US", {maximumFractionDigits: 10});
const convertedFormat = new Intl.NumberFormat("en-US", {maximumFractionDigits: 4});

export const convertCurrencyPresenter = {
    present(result: ConvertCurrencyResult): string {
        switch (result.status) {
            case "ok":
                return `💱 ${amountFormat.format(result.amount)} ${result.from} = `
                    + `${convertedFormat.format(result.converted)} ${result.to}\n`
                    + `Курс на ${result.date}: 1 ${result.from} = ${result.rate} ${result.to}`;
            case "invalid-request":
                return `🤔 Не понял запрос.\n${FORMAT_HINT}`;
            case "unknown-currency":
                return `❌ Не знаю такую валюту (${result.currency ?? `${result.from}, ${result.to}`}).\n${FORMAT_HINT}`;
            default:
                return "⚠️ Сервис курсов сейчас недоступен, попробуй позже.";
        }
    },
};
