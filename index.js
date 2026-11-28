
require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");

const {
    Client,
    Collection,
    GatewayIntentBits,
    PermissionsBitField,
    ChannelType,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const { db } = require("./database/database");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

client.commands = new Collection();
client.db = db;

const STAFF_ROLE_IDS = [
    process.env.FOUNDER_ROLE_ID,
    process.env.ADMIN_ROLE_ID,
    process.env.MODERATOR_ROLE_ID,
    process.env.SUPPORT_LEAD_ROLE_ID,
    process.env.SUPPORT_ROLE_ID,
    process.env.STAFF_ROLE_ID
].filter(Boolean);

const TYPES = {
    support: {
        name: "Contacter le support",
        emoji: "🎧",
        prefix: "support",
        order: 1
    },
    bug: {
        name: "Signaler un bug",
        emoji: "🐛",
        prefix: "bug",
        order: 2
    },
    email: {
        name: "Valider mon mail",
        emoji: "📧",
        prefix: "mail",
        order: 3
    },
    idea: {
        name: "Gestion d'idées",
        emoji: "💡",
        prefix: "idee",
        order: 4
    }
};

// CHARGEMENT DES COMMANDES
const commandsPath = path.join(__dirname, "commands");

for (const file of fs.readdirSync(commandsPath)) {
    if (!file.endsWith(".js")) continue;

    const command = require(path.join(commandsPath, file));

    client.commands.set(command.name, command);
}

// OUTILS
function isStaff(member) {
    return STAFF_ROLE_IDS.some(id =>
        member.roles.cache.has(id)
    );
}

function cleanName(name) {
    return name.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9-]/g, "-")
        .slice(0, 70);
}

// PANNEAU DES TICKETS
async function publishPanel(guild) {
    const channel = await guild.channels.fetch(
        process.env.TICKET_PANEL_CHANNEL_ID
    );

    if (!channel || !channel.isTextBased() || !channel.isSendable()) {
        throw new Error("Salon du panneau introuvable.");
    }

    const messages = await channel.messages.fetch({ limit: 100 });

    if (messages.some(m =>
        m.author.id === client.user.id &&
        m.content.includes("EUROLINK_TICKET_PANEL_V2")
    )) return;

    const embed = new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle("🎫 EUROLINK | CENTRE DE SUPPORT")
        .setDescription(
            "Bienvenue sur le support Eurolink !\n\n" +
            "🎧 Contacter le support\n" +
            "🐛 Signaler un bug\n" +
            "📧 Valider mon mail\n" +
            "💡 Gestion d'idées\n\n" +
            "Choisis une catégorie dans le menu ci-dessous."
        )
        .setTimestamp();

    const menu = new StringSelectMenuBuilder()
        .setCustomId("ticket_create")
        .setPlaceholder("Choisir une catégorie...")
        .addOptions(
            Object.entries(TYPES).map(([key, type]) => ({
                label: type.name,
                value: key,
                emoji: type.emoji
            }))
        );

    await channel.send({
        content: "||EUROLINK_TICKET_PANEL_V2||",
        embeds: [embed],
        components: [
            new ActionRowBuilder().addComponents(menu)
        ]
    });
}

// CRÉATION DES TICKETS
async function createTicket(interaction) {
    const typeKey = interaction.values[0];
    const type = TYPES[typeKey];

    if (!type) {
        return interaction.reply({
            content: "Catégorie invalide.",
            ephemeral: true
        });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
        const guild = interaction.guild;

        const category = await guild.channels.fetch(
            process.env.TICKET_PENDING_CATEGORY_ID
        );

        if (!category || category.type !== ChannelType.GuildCategory) {
            return interaction.editReply("Catégorie de tickets introuvable.");
        }

        const channels = await guild.channels.fetch();

        const existing = channels.find(c =>
            c?.type === ChannelType.GuildText &&
            c.topic?.includes(`ticket-owner:${interaction.user.id}`) &&
            c.topic?.includes("ticket-status:open")
        );

        if (existing) {
            return interaction.editReply(
                `Tu as déjà un ticket ouvert : ${existing}`
            );
        }

        const permissions = [
            {
                id: guild.id,
                deny: [PermissionsBitField.Flags.ViewChannel]
            },
            {
                id: interaction.user.id,
                allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ReadMessageHistory,
                    PermissionsBitField.Flags.AttachFiles
                ]
            },
            {
                id: client.user.id,
                allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ManageChannels,
                    PermissionsBitField.Flags.ReadMessageHistory
                ]
            }
        ];

        for (const roleId of STAFF_ROLE_IDS) {
            if (guild.roles.cache.has(roleId)) {
                permissions.push({
                    id: roleId,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory
                    ]
                });
            }
        }

        const channel = await guild.channels.create({
            name: `${type.prefix}-${cleanName(interaction.user.username)}`,
            type: ChannelType.GuildText,
            parent: category.id,
            topic:
                `ticket-owner:${interaction.user.id};` +
                `ticket-type:${typeKey};ticket-status:open`,
            permissionOverwrites: permissions
        });

        const closeButton = new ButtonBuilder()
            .setCustomId("ticket_close")
            .setLabel("Fermer le ticket")
            .setEmoji("🔒")
            .setStyle(ButtonStyle.Danger);

        const embed = new EmbedBuilder()
            .setColor("#5865F2")
            .setTitle(`${type.emoji} ${type.name}`)
            .setDescription(
                `Bonjour ${interaction.user} !\n\n` +
                "Explique ta demande en détail. Notre équipe te répondra dès que possible."
            );

        await channel.send({
            content: `${interaction.user}`,
            embeds: [embed],
            components: [
                new ActionRowBuilder().addComponents(closeButton)
            ]
        });

        await interaction.editReply(
            `Ton ticket a été créé : ${channel}`
        );

    } catch (error) {
        console.error("Erreur ticket :", error);
        await interaction.editReply("Impossible de créer ton ticket.");
    }
}

// FERMETURE DES TICKETS
async function closeTicket(interaction) {
    const channel = interaction.channel;

    const ownerId = channel.topic?.match(
        /ticket-owner:(\d+)/
    )?.[1];

    if (!ownerId) {
        return interaction.reply({
            content: "Ce salon n'est pas un ticket.",
            ephemeral: true
        });
    }

    if (
        interaction.user.id !== ownerId &&
        !isStaff(interaction.member)
    ) {
        return interaction.reply({
            content: "Tu ne peux pas fermer ce ticket.",
            ephemeral: true
        });
    }

    await interaction.deferReply();

    await channel.permissionOverwrites.edit(ownerId, {
        SendMessages: false
    });

    await channel.setTopic(
        channel.topic.replace(
            "ticket-status:open",
            "ticket-status:closed"
        )
    );

    await channel.setName(`ferme-${channel.name}`.slice(0, 100));

    await interaction.message.edit({
        components: [
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId("ticket_close")
                    .setLabel("Ticket fermé")
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(true)
            )
        ]
    });

    await interaction.editReply("🔒 Ticket fermé.");
}

// DÉMARRAGE
client.once("ready", async () => {
    console.log(`Eurolink connecté : ${client.user.tag}`);

    client.user.setActivity("Eurolink Support");

    const guild = await client.guilds.fetch(process.env.GUILD_ID);

    await guild.roles.fetch();
    await publishPanel(guild);

    console.log("Bot prêt !");
});

// COMMANDES ET INTERACTIONS
client.on("interactionCreate", async interaction => {
    try {
        if (interaction.isChatInputCommand()) {
            const command = client.commands.get(interaction.commandName);
            if (command) await command.execute(interaction, client);
        }

        if (
            interaction.isStringSelectMenu() &&
            interaction.customId === "ticket_create"
        ) {
            await createTicket(interaction);
        }

        if (
            interaction.isButton() &&
            interaction.customId === "ticket_close"
        ) {
            await closeTicket(interaction);
        }
    } catch (error) {
        console.error(error);

        const reply = {
            content: "Une erreur est survenue.",
            ephemeral: true
        };

        if (interaction.deferred || interaction.replied) {
            await interaction.followUp(reply).catch(() => {});
        } else {
            await interaction.reply(reply).catch(() => {});
        }
    }
});

// COMMANDES AVEC !
client.on("messageCreate", async message => {
    if (message.author.bot || !message.guild) return;

    const prefix = process.env.PREFIX || "!";

    if (!message.content.startsWith(prefix)) return;

    const args = message.content
        .slice(prefix.length)
        .trim()
        .split(/\s+/);

    const name = args.shift()?.toLowerCase();
    const command = client.commands.get(name);

    if (!command || !command.executePrefix) return;

    try {
        await command.executePrefix(message, args, client);
    } catch (error) {
        console.error(error);
        await message.reply("Erreur lors de l'exécution de la commande.");
    }
});

// BIENVENUE
client.on("guildMemberAdd", async member => {
    const channelId = process.env.WELCOME_CHANNEL_ID;
    if (!channelId) return;

    const channel = await member.guild.channels.fetch(channelId).catch(() => null);

    if (!channel?.isTextBased() || !channel.isSendable()) return;

    await channel.send(
        `👋 Bienvenue ${member} sur **Eurolink** !`
    );
});

client.on("error", console.error);

client.login(process.env.DISCORD_TOKEN);
