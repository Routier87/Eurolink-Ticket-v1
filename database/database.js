
const Database = require("better-sqlite3");

const db = new Database("./database/eurolink.sqlite");

db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
    user_id TEXT NOT NULL,
    guild_id TEXT NOT NULL,
    xp INTEGER DEFAULT 0,
    level INTEGER DEFAULT 0,
    coins INTEGER DEFAULT 0,
    last_daily INTEGER DEFAULT 0,
    PRIMARY KEY (user_id, guild_id)
);

CREATE TABLE IF NOT EXISTS warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch())
);
`);

function ensureUser(userId, guildId) {
    db.prepare(`
        INSERT OR IGNORE INTO users (user_id, guild_id)
        VALUES (?, ?)
    `).run(userId, guildId);

    return db.prepare(`
        SELECT * FROM users
        WHERE user_id = ? AND guild_id = ?
    `).get(userId, guildId);
}

module.exports = {
    db,
    ensureUser
};
