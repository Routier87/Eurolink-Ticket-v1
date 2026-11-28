
const { PermissionsBitField } = require("discord.js");
const { log } = require("./utils");

const messageHistory = new Map();
const joins = new Map();
const warned = new Set();

const suspiciousDomains = [
    "discord-nitro-free",
    "steamcomunity",
    "discord-gift-free",
    "free-nitro",
    "discord-airdrop"
];

async function antiSpam(message) {
    if (!message.guild || message.author.bot) return false;

    if (
        message.member.permissions.has(
            PermissionsBitField.Flags.ManageMessages
        )
    ) return false;

    const enabled = process.env.ANTI_SPAM === "true";
    if (!enabled) return false;

    const key = `${message.guild.id}-${message.author.id}`;
    const now = Date.now();

    const history = (messageHistory.get(key) || [])
        .filter(time => now - time < Number(process.env.SPAM_INTERVAL || 5000));

    history.push(now);
    messageHistory.set(key, history);

    if (history.length >= Number(process.env.MAX_MESSAGES || 5)) {
        await message.member.timeout(60000, "Anti-spam automatique")
            .catch(() => {});

        await message.channel.send(
            `⚠️ ${message.author}, ralentis tes messages !`
        ).catch(() => {});

        await log(
            message.guild,
            `🚨 Anti-spam : ${message.author.tag} a été mis en timeout.`
        );

        messageHistory.delete(key);
        return true;
    }

    return false;
}

async function antiLink(message) {
    if (process.env.ANTI_LINK !== "true") return false;

    if (
        message.member.permissions.has(
            PermissionsBitField.Flags.ManageMessages
        )
    ) return false;

    const content = message.content.toLowerCase();

    const suspicious = suspiciousDomains.some(domain =>
        content.includes(domain)
    );

    if (!suspicious) return false;

    await message.delete().catch(() => {});

    if (!warned.has(message.author.id)) {
        warned.add(message.author.id);

        await message.channel.send(
            `🚨 ${message.author}, ce lien semble suspect.`
        ).catch(() => {});

        setTimeout(() => warned.delete(message.author.id), 30000);
    }

    await log(
        message.guild,
        `🚨 Lien suspect supprimé : ${message.author.tag}`
    );

    return true;
}

async function antiRaid(member) {
    if (process.env.ANTI_RAID !== "true") return;

    const guildId = member.guild.id;
    const now = Date.now();

    const history = (joins.get(guildId) || [])
        .filter(time => now - time < Number(process.env.RAID_INTERVAL || 10000));

    history.push(now);
    joins.set(guildId, history);

    if (history.length >= Number(process.env.RAID_LIMIT || 5)) {
        await log(
            member.guild,
            `🚨 ALERTE RAID : ${history.length} arrivées en peu de temps !`
        );
    }
}

module.exports = {
    antiSpam,
    antiLink,
    antiRaid
};
