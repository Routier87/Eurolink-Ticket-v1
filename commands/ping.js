
const { SlashCommandBuilder } = require("discord.js");

module.exports = {
    name: "ping",

    data: new SlashCommandBuilder()
        .setName("ping")
        .setDescription("Voir la latence du bot"),

    async execute(interaction, client) {
        await interaction.reply(
            `🏓 Pong ! ${client.ws.ping} ms`
        );
    },

    async executePrefix(message, args, client) {
        await message.reply(
            `🏓 Pong ! ${client.ws.ping} ms`
        );
    }
};
