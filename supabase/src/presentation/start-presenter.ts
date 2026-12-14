// Text of the /start greeting. Presenters only return strings: they send nothing and call nothing.

// The name from the Telegram profile may be missing
export type StartResult = {firstName?: string};

export const startPresenter = {
    present({firstName}: StartResult): string {
        const greeting = firstName ? `👋 Привет, ${firstName}!` : "👋 Привет!";

        return `${greeting} Я умею конвертировать валюты, показывать погоду, шутить, присылать фото собак и интересные факты.\n`
            + "Попробуй, например:\n"
            + "/convert 100 USD EUR\n"
            + "/weather Минск\n"
            + "/joke programming\n"
            + "/dog\n"
            + "/fact";
    },
};
