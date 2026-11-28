
require("dotenv").config();

const os = require("os");

const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  ChannelType,
  PermissionsBitField,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder
} = require("discord.js");

const commands = require("./commands");

const { db, ensureUser } = require("./database/database");

const {
  antiSpam,
  antiLink,
  antiRaid
} = require("./lib/protection");

// ==========================================
// CONFIGURATION
// ==========================================

const PREFIX = process.env.PREFIX || "!";

const GUILD_ID = process.env.GUILD_ID;

const TICKET_PANEL_CHANNEL_ID =
  process.env.TICKET_PANEL_CHANNEL_ID;

const TICKET_PENDING_CATEGORY_ID =
  process.env.TICKET_PENDING_CATEGORY_ID;

const FOUNDER_ROLE_ID = process.env.FOUNDER_ROLE_ID;
const ADMIN_ROLE_ID = process.env.ADMIN_ROLE_ID;
const MODERATOR_ROLE_ID = process.env.MODERATOR_ROLE_ID;
const SUPPORT_LEAD_ROLE_ID = process.env.SUPPORT_LEAD_ROLE_ID;
const SUPPORT_ROLE_ID = process.env.SUPPORT_ROLE_ID;
const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID;

// ==========================================
// CLIENT DISCORD
// ==========================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ],
  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.GuildMember
  ]
});

// ==========================================
// AFFICHAGE CONSOLE
// ==========================================

function ligne() {
  console.log("\x1b[36m━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\x1b[0m");
}

function afficherDemarrage() {
  console.clear();

  console.log("\x1b[36m");
  console.log("███████╗██╗   ██╗██████╗  ██████╗ ██╗     ██╗███╗   ██╗██╗  ██╗");
  console.log("██╔════╝██║   ██║██╔══██╗██╔═══██╗██║     ██║████╗  ██║██║ ██╔╝");
  console.log("█████╗  ██║   ██║██████╔╝██║   ██║██║     ██║██╔██╗ ██║█████╔╝");
  console.log("██╔══╝  ██║   ██║██╔══██╗██║   ██║██║     ██║██║╚██╗██║██╔═██╗");
  console.log("██║     ╚██████╔╝██║  ██║╚██████╔╝███████╗██║██║ ╚████║██║  ██╗");
  console.log("╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝╚═╝  ╚═══╝╚═╝  ╚═╝");
  console.log("\x1b[0m");

  ligne();
  console.log("\x1b[32m       EUROLINK TICKET • SYSTEM STARTING\x1b[0m");
  ligne();
}

// ==========================================
// PERMISSIONS STAFF
// ==========================================

function isStaff(member) {
  if (!member) return false;

  const roles = [
    FOUNDER_ROLE_ID,
    ADMIN_ROLE_ID,
    MODERATOR_ROLE_ID,
    SUPPORT_LEAD_ROLE_ID,
    SUPPORT_ROLE_ID,
    STAFF_ROLE_ID
  ].filter(Boolean);

  return (
    member.permissions.has(
      PermissionsBitField.Flags.Administrator
    ) ||
    roles.some(roleId =>
      member.roles.cache.has(roleId)
    )
  );
}

// ==========================================
// OUTILS
// ==========================================

function safeName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .slice(0, 20);
}

async function sendLog(guild, content) {
  if (!process.env.LOG_CHANNEL_ID) return;

  const channel = await guild.channels
    .fetch(process.env.LOG_CHANNEL_ID)
    .catch(() => null);

  if (!channel || !channel.isTextBased()) return;

  await channel.send({ content }).catch(() => {});
}

// ==========================================
// SYSTÈME XP
// ==========================================

function addXP(guildId, userId, amount) {
  ensureUser(guildId, userId);

  const user = db.prepare(`
    SELECT xp, level
    FROM users
    WHERE guild_id = ? AND user_id = ?
  `).get(guildId, userId);

  if (!user) return;

  const newXP = user.xp + amount;
  const newLevel = Math.floor(newXP / 100) + 1;

  db.prepare(`
    UPDATE users
    SET xp = ?, level = ?
    WHERE guild_id = ? AND user_id = ?
  `).run(newXP, newLevel, guildId, userId);

  if (newLevel > user.level) {
    const member = client.guilds.cache
      .get(guildId)?.members.cache.get(userId);

    if (member) {
      member.send(
        `🎉 Félicitations ! Tu passes niveau **${newLevel}** sur Eurolink !`
      ).catch(() => {});
    }
  }
}

// ==========================================
// TRANSCRIPT TICKET
// ==========================================

async function createTranscript(channel) {
  const messages = await channel.messages.fetch({
    limit: 100
  });

  const content = messages
    .sort((a, b) =>
      a.createdTimestamp - b.createdTimestamp
    )
    .map(message => {
      const date = new Date(
        message.createdTimestamp
      ).toLocaleString("fr-FR");

      const text = message.content || "[Message sans texte]";

      return `[${date}] ${message.author.tag} : ${text}`;
    })
    .join("\n");

  return new AttachmentBuilder(
    Buffer.from(content, "utf8"),
    {
      name: `transcript-${channel.id}.txt`
    }
  );
}

// ==========================================
// PANNEAU TICKET
// ==========================================

async function createTicketPanel(channel) {
  const embed = new EmbedBuilder()
    .setColor("#5865F2")
    .setTitle("🎫 Support Eurolink")
    .setDescription(
      "Bienvenue dans le support Eurolink !\n\n" +
      "Tu as une question ou tu rencontres un problème ?\n" +
      "Clique sur le bouton ci-dessous pour ouvrir un ticket.\n\n" +
      "Notre équipe te répondra dès que possible."
    )
    .setFooter({
      text: "Eurolink Ticket • Support officiel"
    })
    .setTimestamp();

  const button = new ButtonBuilder()
    .setCustomId("ticket_create")
    .setLabel("Créer un ticket")
    .setEmoji("🎫")
    .setStyle(ButtonStyle.Primary);

  const row = new ActionRowBuilder()
    .addComponents(button);

  await channel.send({
    embeds: [embed],
    components: [row]
  });
}

// ==========================================
// CRÉATION TICKET
// ==========================================

async function createTicket(interaction) {
  const guild = interaction.guild;
  const member = interaction.member;

  const existing = guild.channels.cache.find(channel =>
    channel.topic?.includes(`ticket-owner:${member.id}`)
  );

  if (existing) {
    return interaction.reply({
      content: `❌ Tu as déjà un ticket ouvert : ${existing}`,
      ephemeral: true
    });
  }

  const category = TICKET_PENDING_CATEGORY_ID
    ? guild.channels.cache.get(TICKET_PENDING_CATEGORY_ID)
    : null;

  const permissions = [
    {
      id: guild.roles.everyone.id,
      deny: [
        PermissionsBitField.Flags.ViewChannel
      ]
    },
    {
      id: member.id,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles
      ]
    }
  ];

  const staffRoles = [
    FOUNDER_ROLE_ID,
    ADMIN_ROLE_ID,
    SUPPORT_LEAD_ROLE_ID,
    SUPPORT_ROLE_ID,
    STAFF_ROLE_ID
  ].filter(Boolean);

  for (const roleId of staffRoles) {
    permissions.push({
      id: roleId,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory
      ]
    });
  }

  const channel = await guild.channels.create({
    name: `ticket-${safeName(member.user.username)}`,
    type: ChannelType.GuildText,
    parent: category || undefined,
    topic: `ticket-owner:${member.id}`,
    permissionOverwrites: permissions
  });

  const embed = new EmbedBuilder()
    .setColor("#57F287")
    .setTitle("🎫 Nouveau ticket")
    .setDescription(
      `Bonjour ${member} !\n\n` +
      "Explique ton problème le plus clairement possible.\n" +
      "Un membre du support viendra te répondre.\n\n" +
      "Merci de ne pas ouvrir plusieurs tickets pour le même problème."
    )
    .addFields({
      name: "Créé par",
      value: member.user.tag,
      inline: true
    })
    .setTimestamp();

  const closeButton = new ButtonBuilder()
    .setCustomId("ticket_close")
    .setLabel("Fermer")
    .setEmoji("🔒")
    .setStyle(ButtonStyle.Danger);

  const claimButton = new ButtonBuilder()
    .setCustomId("ticket_claim")
    .setLabel("Prendre en charge")
    .setEmoji("🛠️")
    .setStyle(ButtonStyle.Success);

  const row = new ActionRowBuilder()
    .addComponents(closeButton, claimButton);

  const staffMention = SUPPORT_ROLE_ID
    ? `<@&${SUPPORT_ROLE_ID}>`
    : STAFF_ROLE_ID
      ? `<@&${STAFF_ROLE_ID}>`
      : "";

  await channel.send({
    content: `${member} ${staffMention}`,
    embeds: [embed],
    components: [row]
  });

  await interaction.reply({
    content: `✅ Ton ticket a été créé : ${channel}`,
    ephemeral: true
  });

  await sendLog(
    guild,
    `🎫 Ticket créé : ${channel} par ${member.user.tag}`
  );
}

// ==========================================
// FERMETURE TICKET
// ==========================================

async function closeTicket(interaction) {
  const channel = interaction.channel;

  if (!channel.topic?.includes("ticket-owner:")) {
    return interaction.reply({
      content: "❌ Ce salon n'est pas un ticket.",
      ephemeral: true
    });
  }

  const ownerId = channel.topic
    .split("ticket-owner:")[1]
    ?.split(" ")[0];

  const isOwner = interaction.user.id === ownerId;

  if (!isOwner && !isStaff(interaction.member)) {
    return interaction.reply({
      content: "❌ Tu n'as pas la permission de fermer ce ticket.",
      ephemeral: true
    });
  }

  await interaction.reply({
    content: "🔒 Fermeture du ticket en cours..."
  });

  try {
    const transcript = await createTranscript(channel);

    if (process.env.LOG_CHANNEL_ID) {
      const logChannel = await interaction.guild.channels
        .fetch(process.env.LOG_CHANNEL_ID)
        .catch(() => null);

      if (
        logChannel?.isTextBased() &&
        logChannel.isSendable()
      ) {
        await logChannel.send({
          content: `📄 Transcription du ticket ${channel.name}`,
          files: [transcript]
        });
      }
    }
  } catch (error) {
    console.error("Erreur transcript :", error);
  }

  await sendLog(
    interaction.guild,
    `🔒 Ticket fermé : ${channel.name} par ${interaction.user.tag}`
  );

  setTimeout(async () => {
    await channel.delete("Ticket fermé").catch(() => {});
  }, 5000);
}

// ==========================================
// PRISE EN CHARGE TICKET
// ==========================================

async function claimTicket(interaction) {
  const channel = interaction.channel;

  if (!channel.topic?.includes("ticket-owner:")) {
    return interaction.reply({
      content: "❌ Ce salon n'est pas un ticket.",
      ephemeral: true
    });
  }

  if (!isStaff(interaction.member)) {
    return interaction.reply({
      content: "❌ Réservé au staff.",
      ephemeral: true
    });
  }

  await interaction.reply({
    content: `🛠️ Ticket pris en charge par ${interaction.user}.`
  });

  await sendLog(
    interaction.guild,
    `🛠️ ${interaction.user.tag} a pris en charge ${channel.name}`
  );
}

// ==========================================
// ÉVÉNEMENT READY - DÉMARRAGE PRO
// ==========================================

client.once(Events.ClientReady, async () => {
  afficherDemarrage();

  console.log("\x1b[32m[OK]\x1b[0m Connexion Discord réussie");
  console.log(`\x1b[32m[OK]\x1b[0m Bot : ${client.user.tag}`);
  console.log(`\x1b[32m[OK]\x1b[0m ID : ${client.user.id}`);
  console.log(`\x1b[32m[OK]\x1b[0m Serveurs : ${client.guilds.cache.size}`);
  console.log(`\x1b[32m[OK]\x1b[0m Commandes : ${commands.length}`);
  console.log(`\x1b[32m[OK]\x1b[0m Préfixe : ${PREFIX}`);
  console.log(`\x1b[32m[OK]\x1b[0m Node.js : ${process.version}`);
  console.log(`\x1b[32m[OK]\x1b[0m Système : ${os.platform()}`);

  // Vérification du panneau ticket
  if (TICKET_PANEL_CHANNEL_ID) {
    const panelChannel = await client.channels
      .fetch(TICKET_PANEL_CHANNEL_ID)
      .catch(() => null);

    if (panelChannel?.isTextBased()) {
      const messages = await panelChannel.messages
        .fetch({ limit: 50 })
        .catch(() => null);

      const alreadyExists = messages?.some(message =>
        message.author.id === client.user.id &&
        message.components.some(row =>
          row.components.some(component =>
            component.customId === "ticket_create"
          )
        )
      );

      if (!alreadyExists) {
        await createTicketPanel(panelChannel);
        console.log("\x1b[32m[OK]\x1b[0m Panneau de tickets créé");
      } else {
        console.log("\x1b[32m[OK]\x1b[0m Panneau de tickets déjà présent");
      }
    } else {
      console.log("\x1b[33m[WARN]\x1b[0m Salon du panneau introuvable");
    }
  }

  client.user.setActivity("Eurolink | !help", {
    type: 0
  });

  ligne();
  console.log("\x1b[32m       🚀 EUROLINK TICKET EST EN LIGNE !\x1b[0m");
  console.log("\x1b[36m       Tous les systèmes sont initialisés.\x1b[0m");
  ligne();
});

// ==========================================
// INTERACTIONS SLASH ET BOUTONS
// ==========================================

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      const command = commands.find(cmd =>
        cmd.data?.name === interaction.commandName
      );

      if (!command) {
        return interaction.reply({
          content: "❌ Commande introuvable.",
          ephemeral: true
        });
      }

      if (command.executeSlash) {
        return await command.executeSlash(interaction);
      }

      if (command.execute) {
        return await command.execute(interaction);
      }

      return interaction.reply({
        content: "❌ Cette commande n'a pas de fonction d'exécution.",
        ephemeral: true
      });
    }

    if (interaction.isButton()) {
      if (interaction.customId === "ticket_create") {
        return await createTicket(interaction);
      }

      if (interaction.customId === "ticket_close") {
        return await closeTicket(interaction);
      }

      if (interaction.customId === "ticket_claim") {
        return await claimTicket(interaction);
      }
    }
  } catch (error) {
    console.error("Erreur interaction :", error);

    const message = {
      content: "❌ Une erreur est survenue pendant cette action.",
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(message).catch(() => {});
    } else {
      await interaction.reply(message).catch(() => {});
    }
  }
});

// ==========================================
// COMMANDES PREFIX
// ==========================================

client.on(Events.MessageCreate, async message => {
  try {
    if (message.author.bot || !message.guild) return;

    // Anti-spam
    if (await antiSpam(message)) return;

    // Anti-liens suspects
    if (await antiLink(message)) return;

    // XP pour les messages normaux
    if (!message.content.startsWith(PREFIX)) {
      if (Math.random() < 0.25) {
        addXP(
          message.guild.id,
          message.author.id,
          5
        );
      }

      return;
    }

    const args = message.content
      .slice(PREFIX.length)
      .trim()
      .split(/\s+/);

    const commandName = args.shift()?.toLowerCase();

    if (!commandName) return;

    const command = commands.find(cmd =>
      cmd.prefix === commandName ||
      cmd.name === commandName ||
      cmd.aliases?.includes(commandName)
    );

    if (!command) return;

    if (command.executePrefix) {
      await command.executePrefix(message, args);
    } else if (command.run) {
      await command.run(message, args);
    } else {
      await message.reply(
        "❌ Cette commande ne possède pas de version préfixée."
      );
    }
  } catch (error) {
    console.error("Erreur commande préfixée :", error);

    message.reply(
      "❌ Une erreur est survenue pendant cette commande."
    ).catch(() => {});
  }
});

// ==========================================
// ARRIVÉE MEMBRE
// ==========================================

client.on(Events.GuildMemberAdd, async member => {
  try {
    await antiRaid(member);

    // Rôle automatique
    if (process.env.AUTO_ROLE_ID) {
      const role = member.guild.roles.cache.get(
        process.env.AUTO_ROLE_ID
      );

      if (role) {
        await member.roles.add(role).catch(console.error);
      }
    }

    // Bienvenue
    if (process.env.WELCOME_CHANNEL_ID) {
      const channel = await member.guild.channels
        .fetch(process.env.WELCOME_CHANNEL_ID)
        .catch(() => null);

      if (channel?.isTextBased()) {
        const embed = new EmbedBuilder()
          .setColor("#57F287")
          .setTitle("👋 Bienvenue sur Eurolink !")
          .setDescription(
            `Bienvenue ${member} !\n\n` +
            `Tu es notre ${member.guild.memberCount}e membre.\n` +
            "Nous sommes heureux de t'accueillir !"
          )
          .setThumbnail(
            member.user.displayAvatarURL({ size: 256 })
          )
          .setTimestamp();

        await channel.send({ embeds: [embed] });
      }
    }

    await sendLog(
      member.guild,
      `📥 ${member.user.tag} a rejoint le serveur.`
    );
  } catch (error) {
    console.error("Erreur arrivée membre :", error);
  }
});

// ==========================================
// DÉPART MEMBRE
// ==========================================

client.on(Events.GuildMemberRemove, async member => {
  try {
    if (process.env.LEAVE_CHANNEL_ID) {
      const channel = await member.guild.channels
        .fetch(process.env.LEAVE_CHANNEL_ID)
        .catch(() => null);

      if (channel?.isTextBased()) {
        const embed = new EmbedBuilder()
          .setColor("#ED4245")
          .setTitle("👋 Départ d'un membre")
          .setDescription(
            `**${member.user.tag}** a quitté Eurolink.`
          )
          .setTimestamp();

        await channel.send({ embeds: [embed] });
      }
    }

    await sendLog(
      member.guild,
      `📤 ${member.user.tag} a quitté le serveur.`
    );
  } catch (error) {
    console.error("Erreur départ membre :", error);
  }
});

// ==========================================
// GESTION DES ERREURS
// ==========================================

client.on("error", error => {
  console.error("Erreur Discord :", error);
});

process.on("unhandledRejection", error => {
  console.error("Erreur non gérée :", error);
});

process.on("uncaughtException", error => {
  console.error("Erreur critique :", error);
});

// ==========================================
// VÉRIFICATION TOKEN
// ==========================================

if (!process.env.DISCORD_TOKEN) {
  console.error(
    "\x1b[31m[ERREUR] DISCORD_TOKEN manquant dans le fichier .env\x1b[0m"
  );

  process.exit(1);
}

// ==========================================
// CONNEXION
// ==========================================

console.log("⏳ Démarrage de Eurolink Ticket...");

client.login(process.env.DISCORD_TOKEN)
  .catch(error => {
    console.error("❌ Impossible de connecter le bot :", error);
    process.exit(1);
  });
