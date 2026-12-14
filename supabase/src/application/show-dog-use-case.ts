import {telegramApiClient} from "../adapters/telegram-api-client.ts";
import {dogApiClient} from "../adapters/dog-api-client.ts";
// Temporary exception application → presentation: the use case takes its texts from its presenter (AGENTS.md)
import {type ShowDogResult, showDogPresenter} from "../presentation/show-dog-presenter.ts";

// Breed and sub-breed are words of Latin letters, as Dog CEO names them: "husky", "hound afghan"
const BREED_WORD_PATTERN = /^[a-z]+$/i;

export const showDogUseCase = {
    // breed: everything the user wrote after the command, "" when nothing.
    // On success the reply is the photo itself (sendPhoto) with the breed as a caption;
    // on any failure — a text message, so the user never gets silence.
    async execute({chatId, breed}: {chatId: number; breed: string}): Promise<void> {
        const result = await this.getDog({breed});

        if (result.status === "ok") {
            const sent = await telegramApiClient.sendPhoto(chatId, result.imageUrl, showDogPresenter.present(result));
            if (sent.status === "ok") return;

            await telegramApiClient.sendMessage(chatId, showDogPresenter.present({status: "photo-not-sent"})!);
            return;
        }

        await telegramApiClient.sendMessage(chatId, showDogPresenter.present(result)!);
    },

    async getDog({breed}: {breed: string}): Promise<ShowDogResult> {
        const requested = (breed ?? "").trim();
        const words = requested.split(/\s+/).filter(Boolean);

        // More than breed + sub-breed — the request format is wrong
        if (words.length > 2) return {status: "invalid-request"};

        // Not Latin letters (Cyrillic, "pit-bull") — no such breed, the service is not asked
        if (!words.every((word) => BREED_WORD_PATTERN.test(word))) return {status: "breed-not-found", breed: requested};

        const [mainBreed, subBreed] = words;
        const image = await dogApiClient.getRandomImage(mainBreed ? {breed: mainBreed, subBreed} : {});

        if (image.status === "breed-not-found") return {status: "breed-not-found", breed: requested};
        if (image.status !== "ok") return {status: "unavailable"};

        return {status: "ok", imageUrl: image.imageUrl, breed: image.breed};
    },
};
