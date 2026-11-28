
const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { db, ensureUser } = require("../database/database");
const { isStaff } = require("../lib/utils");

const commands = [];

function add(name, description, options, execute, executePrefix) {
    const data = new SlashCommandBuilder()
        .setName(name)
        .setDescription(description);

    if (options) options(data);

    commands.push({
        name,
        data,
        execute,
        executePrefix
    });
}

// ANNIVERSAIRE
add(
    "birthday",
    "Enregistrer ton anniversaire",
    d => d.addStringOption(o =>
        o.setName("date")
            .setDescription("Format JJ/MM")
            .setRequired(true)
    ),
    async i => {
        const date = i.options.getString("date");

        if (!/^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[0-2])$/.test(date)) {
            return i.reply({
                content: "Format invalide. Exemple : 25/12",
                ephemeral: true
            });
        }

        ensureUser(i.guildId, i.user.id);

        db.prepare(`
            UPDATE users SET birthday = ?
            WHERE guild_id = ? AND user_id = ?
        `).run(date, i.guildId, i.user.id);

        return i.reply({
            content: `🎂 Ton anniversaire est enregistré : ${date}`,
            ephemeral: true
        });
    },
    async m => m.reply("Utilise `/birthday` pour enregistrer ta date.")
);

// STATISTIQUES
add(
    "stats",
    "Afficher les statistiques du serveur",
    null,
    async i => {
        const members = i.guild.memberCount;

        const tickets = (await i.guild.channels.fetch())
            .filter(c => c.topic?.includes("ticket-owner:"))
            .size;

        const users = db.prepare(`
            SELECT COUNT(*) AS total
            FROM users WHERE guild_id = ?
        `).get(i.guildId).total;

        return i.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor("#5865F2")
                    .setTitle("📊 Statistiques Eurolink")
                    .addFields(
                        { name: "Membres", value: String(members), inline: true },
                        { name: "Tickets", value: String(tickets), inline: true },
                        { name: "Utilisateurs enregistrés", value: String(users), inline: true }
                    )
                    .setTimestamp()
            ]
        });
    },
    async m => m.reply(`📊 Membres : ${m.guild.memberCount}`)
);

// CLASSEMENT ÉCONOMIQUE
add(
    "richest",
    "Classement des plus riches",
    null,
    async i => {
        const rows = db.prepare(`
            SELECT user_id, coins
            FROM users
            WHERE guild_id = ?
            ORDER BY coins DESC
            LIMIT 10
        `).all(i.guildId);

        const description = rows.length
            ? rows.map((u, n) =>
                `**${n + 1}.** <@${u.user_id}> — 🪙 ${u.coins}`
            ).join("\n")
            : "Aucun joueur enregistré.";

        return i.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor("#F1C40F")
                    .setTitle("💰 Classement économique")
                    .setDescription(description)
            ]
        });
    },
    async m => {
        const rows = db.prepare(`
            SELECT user_id, coins
            FROM users
            WHERE guild_id = ?
            ORDER BY coins DESC
            LIMIT 10
        `).all(m.guildId);

        m.reply(rows.map((u, n) =>
            `${n + 1}. <@${u.user_id}> — ${u.coins} pièces`
        ).join("\n") || "Classement vide.");
    }
);

// DONNER DES PIÈCES
add(
    "pay",
    "Donner des pièces à un membre",
    d => {
        d.addUserOption(o =>
            o.setName("membre")
                .setDescription("Destinataire")
                .setRequired(true)
        );
        d.addIntegerOption(o =>
            o.setName("montant")
                .setDescription("Montant à donner")
                .setMinValue(1)
                .setRequired(true)
        );
    },
    async i => {
        const target = i.options.getUser("membre");
        const amount = i.options.getInteger("montant");

        if (target.bot || target.id === i.user.id) {
            return i.reply({
                content: "Destinataire invalide.",
                ephemeral: true
            });
        }

        const sender = ensureUser(i.guildId, i.user.id);
        ensureUser(i.guildId, target.id);

        if (sender.coins < amount) {
            return i.reply({
                content: "Tu n'as pas assez de pièces.",
                ephemeral: true
            });
        }

        const transfer = db.transaction(() => {
            db.prepare(`
                UPDATE users SET coins = coins - ?
                WHERE guild_id = ? AND user_id = ?
            `).run(amount, i.guildId, i.user.id);

            db.prepare(`
                UPDATE users SET coins = coins + ?
                WHERE guild_id = ? AND user_id = ?
            `).run(amount, i.guildId, target.id);
        });

        transfer();

        return i.reply(
            `💸 ${i.user} a envoyé ${amount} pièces à ${target}.`
        );
    },
    async m => m.reply("Utilise `/pay` pour transférer des pièces.")
);

// AJOUTER DES PIÈCES AU JOUEUR
add(
    "addcoins",
    "Ajouter des pièces à un membre",
    d => {
        d.addUserOption(o =>
            o.setName("membre")
                .setDescription("Membre")
                .setRequired(true)
        );
        d.addIntegerOption(o =>
            o.setName("montant")
                .setDescription("Montant")
                .setMinValue(1)
                .setRequired(true)
        );
    },
    async i => {
        if (!isStaff(i.member)) {
            return i.reply({
                content: "Permission refusée.",
                ephemeral: true
            });
        }

        const user = i.options.getUser("membre");
        const amount = i.options.getInteger("montant");

        ensureUser(i.guildId, user.id);

        db.prepare(`
            UPDATE users SET coins = coins + ?
            WHERE guild_id = ? AND user_id = ?
        `).run(amount, i.guildId, user.id);

        return i.reply(`🪙 ${amount} pièces ajoutées à ${user}.`);
    },
    async m => {
        if (!isStaff(m.member)) {
            return m.reply("Permission refusée.");
        }

        const user = m.mentions.users.first();
        const amount = Number(m.content.split(/\s+/)[2]);

        if (!user || !Number.isInteger(amount) || amount < 1) {
            return m.reply("Utilisation : !addcoins @membre montant");
        }

        ensureUser(m.guildId, user.id);

        db.prepare(`
            UPDATE users SET coins = coins + ?
            WHERE guild_id = ? AND user_id = ?
        `).run(amount, m.guildId, user.id);

        m.reply(`${amount} pièces ajoutées à ${user.tag}.`);
    }
);

module.exports = commands;
