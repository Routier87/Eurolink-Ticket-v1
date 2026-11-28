
const {
    SlashCommandBuilder,
    PermissionsBitField
} = require("discord.js");

const roles = [
    process.env.FOUNDER_ROLE_ID,
    process.env.ADMIN_ROLE_ID,
    process.env.MODERATOR_ROLE_ID,
    process.env.SUPPORT_LEAD_ROLE_ID,
    process.env.SUPPORT_ROLE_ID,
    process.env.STAFF_ROLE_ID
].filter(Boolean);

function authorized(member) {
    return member.permissions.has(PermissionsBitField.Flags.ManageGuild) ||
        roles.some(id => member.roles.cache.has(id));
}

async function publish(guild, text) {
    const channel = await guild.channels.fetch(
        process.env.UPDATE_CHANNEL_ID
    );

    if (!channel?.isTextBased() || !channel.isSendable()) {
        throw new Error("Salon Mise à jour introuvable.");
    }

    await channel.send({
        content: text,
        allowedMentions: { parse: [] }
    });

    return channel;
}

module.exports = {
    name: "miseajour",

    data: new SlashCommandBuilder()
        .setName("miseajour")
        .setDescription("Publier une mise à jour")
        .addStringOption(option =>
            option.setName("message")
                .setDescription("Texte de la mise à jour")
                .setRequired(true)
                .setMaxLength(1900)
        ),

    async execute(interaction) {
        if (!authorized(interaction.member)) {
            return interaction.reply({
                content: "Tu n'as pas la permission.",
                ephemeral: true
            });
        }

        await interaction.deferReply({ ephemeral: true });

        const text = interaction.options.getString("message");
        const channel = await publish(interaction.guild, text);

        await interaction.editReply(`Annonce envoyée dans ${channel}.`);
    },

    async executePrefix(message, args) {
        if (!authorized(message.member)) {
            return message.reply("Tu n'as pas la permission.");
        }

        const text = args.join(" ");

        if (!text) {
            return message.reply("Utilisation : `!miseajour ton message`");
        }

        const channel = await publish(message.guild, text);

        await message.reply(`Annonce envoyée dans ${channel}.`);
    }
};
