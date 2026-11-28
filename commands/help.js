
const {
    SlashCommandBuilder,
    EmbedBuilder
} = require("discord.js");

function helpEmbed() {
    return new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle("📖 EUROLINK TICKET | AIDE")
        .setDescription(
            "**📢 Annonces**\n" +
            "`!miseajour texte` — Publier une mise à jour\n\n" +
            "**🛠️ Utilitaires**\n" +
            "`!help` — Afficher les commandes\n" +
            "`!ping` — Latence du bot\n" +
            "`!serverinfo` — Informations du serveur\n" +
            "`!userinfo @membre` — Informations d'un membre\n\n" +
            "**🎫 Tickets**\n" +
            "Utilise le panneau de tickets."
        );
}

module.exports = {
    name: "help",

    data: new SlashCommandBuilder()
        .setName("help")
        .setDescription("Afficher les commandes du bot"),

    async execute(interaction) {
        await interaction.reply({
            embeds: [helpEmbed()],
            ephemeral: true
        });
    },

    async executePrefix(message) {
        await message.reply({
            embeds: [helpEmbed()]
        });
    }
};
