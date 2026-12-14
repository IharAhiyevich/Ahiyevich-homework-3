// Default reply: any message that is not a known command. The phrase «Рад буду помочь, выбери команду» is required.

export const showCommandsPresenter = {
    present(): string {
        return "Рад буду помочь, выбери команду:\n"
            + "/start - приветствие\n"
            + "/convert <сумма> <из валюты> <в валюту> - конвертация, например /convert 100 USD EUR\n"
            + "/weather <город> - погода сейчас, например /weather Минск\n"
            + "/joke [категория] - шутка, например /joke programming\n"
            + "/dog [порода] - фото собаки, например /dog husky\n"
            + "/fact - случайный факт";
    },
};
