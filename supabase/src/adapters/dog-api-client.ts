import {config} from "../config.ts";

export type DogImageResult =
    | {status: "ok"; imageUrl: string; breed: string | null}
    | {status: "breed-not-found"}
    | {status: "unavailable"};

// Dog CEO: free API with dog photos, no API key required. https://dog.ceo/dog-api/
export const dogApiClient = {
    baseUrl: config.DOG_API_BASE_URL,
    timeoutMs: 5000,

    // getRandomImage() — any dog; getRandomImage({breed: "hound", subBreed: "afghan"}) — that breed (case-insensitive).
    // Returns
    //   {status: "ok", imageUrl: "https://images.dog.ceo/breeds/hound-afghan/x.jpg", breed: "hound afghan" | null}
    //   | {status: "breed-not-found"}  — HTTP 404 "Breed not found (...)"
    //   | {status: "unavailable"}      — network, timeout, other non-2xx (a wrong address is 404 "Not found"),
    //                                    status !== "success", no image URL
    async getRandomImage({breed, subBreed}: {breed?: string; subBreed?: string} = {}): Promise<DogImageResult> {
        const path = breed
            ? `/breed/${[breed, subBreed].filter((part): part is string => Boolean(part)).map((part) => encodeURIComponent(part.toLowerCase())).join("/")}/images/random`
            : "/breeds/image/random";

        try {
            const response = await fetch(`${this.baseUrl}${path}`, {signal: AbortSignal.timeout(this.timeoutMs)});
            const data = await response.json().catch(() => null);

            if (response.status === 404 && /^breed not found/i.test(data?.message ?? "")) {
                return {status: "breed-not-found"};
            }

            if (!response.ok) {
                console.error("Dog CEO failed:", response.status);
                return {status: "unavailable"};
            }

            if (data?.status !== "success" || typeof data.message !== "string" || !data.message.startsWith("https://")) {
                console.error("Dog CEO failed: unexpected response", data?.status);
                return {status: "unavailable"};
            }

            return {status: "ok", imageUrl: data.message, breed: breedFromImageUrl(data.message)};
        } catch (error) {
            console.error("Dog CEO failed:", error instanceof Error ? error.name : error);
            return {status: "unavailable"};
        }
    },
};

// ".../breeds/hound-afghan/n02088094_1003.jpg" → "hound afghan"; null when the URL has another shape
function breedFromImageUrl(imageUrl: string): string | null {
    return imageUrl.match(/\/breeds\/([^/]+)\//)?.[1].replaceAll("-", " ") ?? null;
}
