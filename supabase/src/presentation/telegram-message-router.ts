import {startUseCase} from "../application/start-use-case.ts";
import {showCommandsUseCase} from "../application/show-commands-use-case.ts";
import {convertCurrencyUseCase} from "../application/convert-currency-use-case.ts";
import {getWeatherUseCase} from "../application/get-weather-use-case.ts";
import {showJokeUseCase} from "../application/show-joke-use-case.ts";
import {showDogUseCase} from "../application/show-dog-use-case.ts";
import {showFactUseCase} from "../application/show-fact-use-case.ts";
import {logUserMessageUseCase} from "../application/log-user-message-use-case.ts";

// What the telegram-webhook function takes out of a Telegram update.
// text is undefined for stickers, photos and other messages without text.
export type IncomingMessage = {
    chatId: number;
    messageId: number;
    sentAt: Date;
    text?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
};

type RouteInput = {chatId: number; args: string[]; firstName?: string; hasText: boolean};

// The only place that knows the text command syntax. It parses the message and calls a use case
// with typed input; whether the input makes sense is decided by the use case.
// The first word picks the route; a new command is one more line here.
const commandRoutes = new Map<string, (input: RouteInput) => Promise<void>>([
    ["/start", ({chatId, firstName}) => startUseCase.execute({chatId, firstName})],
    // "/convert 12,5 eur rub" → {amount: 12.5, from: "eur", to: "rub"}
    ["/convert", ({chatId, args}) => convertCurrencyUseCase.execute({chatId, ...parseConvertArgs(args)})],
    // The whole text after the command is the city: "New York", "Нижний Новгород"
    ["/weather", ({chatId, args}) => getWeatherUseCase.execute({chatId, city: args.join(" ")})],
    // Everything after the command goes as the category: the use case checks that it is one word
    ["/joke", ({chatId, args}) => showJokeUseCase.execute({chatId, category: args.join(" ")})],
    // Everything after the command goes as the breed: "husky", "hound afghan"; the use case checks it
    ["/dog", ({chatId, args}) => showDogUseCase.execute({chatId, breed: args.join(" ")})],
    // Words after /fact are ignored
    ["/fact", ({chatId}) => showFactUseCase.execute({chatId})],
]);

// Plain text, an unknown command (/foo), a sticker or a photo
const fallbackRoute = ({chatId, hasText}: RouteInput) => showCommandsUseCase.execute({chatId, hasText});

const AMOUNT_PATTERN = /^\d+(?:[.,]\d+)?$/;

export const telegramMessageRouter = {
    async route(message: IncomingMessage): Promise<void> {
        const {chatId, text, firstName} = message;

        // The message is saved before the reply (spec 05, FR-1.3); a failure to save does not stop the reply
        await logUserMessageUseCase.execute(message);

        const {command, args} = parseCommand(text);
        const route = (command && commandRoutes.get(command)) || fallbackRoute;

        await route({chatId, args, firstName, hasText: text !== undefined});
    },
};

function parseCommand(text: string | undefined): {command: string | null; args: string[]} {
    // Extra spaces anywhere do not matter
    const words = (text ?? "").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return {command: null, args: []};

    // "/Joke@MyBot" in a group means the same as "/joke"
    const command = words[0].toLowerCase().split("@")[0];

    return {command, args: words.slice(1)};
}

// Malformed input is passed on as missing or NaN fields: the use case decides what is valid
function parseConvertArgs(args: string[]): {amount?: number; from?: string; to?: string} {
    if (args.length !== 3) return {};

    const [rawAmount, from, to] = args;
    const amount = AMOUNT_PATTERN.test(rawAmount) ? Number(rawAmount.replace(",", ".")) : NaN;

    return {amount, from, to};
}
