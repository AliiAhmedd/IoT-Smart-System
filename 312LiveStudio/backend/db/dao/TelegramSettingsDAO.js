const { executeQuery, executeStatement } = require("../db");

const DEFAULT_TELEGRAM_SETTINGS = {
  adminChatId: null,
  staffChatId: null,
  monitorChatId: null,
};

class TelegramSettingsDAO {
  static async getSettings() {
    const rows = await executeQuery(
      "SELECT adminChatId, staffChatId, monitorChatId FROM telegram_settings WHERE id = 1",
    );
    if (rows.length) {
      return {
        adminChatId: rows[0].adminChatId || null,
        staffChatId: rows[0].staffChatId || null,
        monitorChatId: rows[0].monitorChatId || null,
      };
    }

    await executeStatement(
      `
      INSERT OR REPLACE INTO telegram_settings
        (id, adminChatId, staffChatId, monitorChatId, updatedAt)
      VALUES (1, ?, ?, ?, ?)
    `,
      [
        DEFAULT_TELEGRAM_SETTINGS.adminChatId,
        DEFAULT_TELEGRAM_SETTINGS.staffChatId,
        DEFAULT_TELEGRAM_SETTINGS.monitorChatId,
        new Date().toISOString(),
      ],
    );

    return { ...DEFAULT_TELEGRAM_SETTINGS };
  }

  static async updateSettings({ adminChatId, staffChatId, monitorChatId }) {
    await executeStatement(
      `
      INSERT OR REPLACE INTO telegram_settings
        (id, adminChatId, staffChatId, monitorChatId, updatedAt)
      VALUES (1, ?, ?, ?, ?)
    `,
      [
        adminChatId || null,
        staffChatId || null,
        monitorChatId || null,
        new Date().toISOString(),
      ],
    );
    return { adminChatId, staffChatId, monitorChatId };
  }
}

module.exports = TelegramSettingsDAO;
