import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAiAutoReplyTables1792000000000 implements MigrationInterface {
  name = 'CreateAiAutoReplyTables1792000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.dataSource.options.type === 'postgres';

    // 1. ai_settings
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_settings" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "enabled" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'true' : '1'},
        "geminiApiKey" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "model" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL DEFAULT 'gemini-1.5-flash',
        "personality" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL DEFAULT 'friendly',
        "botName" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL DEFAULT 'AI Assistant',
        "systemInstructions" ${isPostgres ? 'TEXT' : 'TEXT'},
        "defaultLanguage" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL DEFAULT 'auto',
        "temperature" ${isPostgres ? 'REAL' : 'REAL'} NOT NULL DEFAULT 0.7,
        "maxTokens" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 500,
        "contextLength" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 10,
        "replyDelaySeconds" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 1,
        "rateLimitPerMinute" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 10,
        "dailyLimit" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 1000,
        "ignoreGroups" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'true' : '1'},
        "allowlistOnly" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'false' : '0'},
        "welcomeMessage" ${isPostgres ? 'TEXT' : 'TEXT'},
        "awayMessage" ${isPostgres ? 'TEXT' : 'TEXT'},
        "fallbackMessage" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL DEFAULT 'I am currently unable to process your request. A team member will assist you shortly.',
        "unsupportedTypeMessage" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL DEFAULT 'Thank you for your message. Currently, I can understand and reply to text messages best.',
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_ai_settings_sessionId" ON "ai_settings" ("sessionId")`,
    );

    // 2. ai_personalities
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_personalities" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "key" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL,
        "name" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL,
        "description" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL,
        "systemPrompt" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL,
        "isDefault" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'false' : '0'},
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_ai_personalities_key" ON "ai_personalities" ("key")`,
    );

    // 3. contact_ai_settings
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "contact_ai_settings" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "chatId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "contactName" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "enabled" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'true' : '1'},
        "aiPaused" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'false' : '0'},
        "pausedReason" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "pausedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'},
        "isAllowlisted" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'false' : '0'},
        "isBlocklisted" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'false' : '0'},
        "customPrompt" ${isPostgres ? 'TEXT' : 'TEXT'},
        "preferredLanguage" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "notes" ${isPostgres ? 'TEXT' : 'TEXT'},
        "lastRepliedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'},
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_contact_ai_sessionId_chatId" ON "contact_ai_settings" ("sessionId", "chatId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_contact_ai_chatId" ON "contact_ai_settings" ("chatId")`,
    );

    // 4. ai_conversations
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_conversations" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "chatId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "contactName" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "status" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL DEFAULT 'active',
        "totalMessages" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "totalTokensUsed" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "lastMessageAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'},
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_ai_conversations_sessionId_chatId" ON "ai_conversations" ("sessionId", "chatId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_conversations_lastMessageAt" ON "ai_conversations" ("lastMessageAt")`,
    );

    // 5. ai_conversation_messages
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_conversation_messages" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "conversationId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "chatId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "role" ${isPostgres ? 'VARCHAR(20)' : 'TEXT'} NOT NULL,
        "sender" ${isPostgres ? 'VARCHAR(20)' : 'TEXT'} NOT NULL,
        "text" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL,
        "waMessageId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "tokensUsed" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "latencyMs" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "language" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "isAiGenerated" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'false' : '0'},
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_conv_messages_conversationId" ON "ai_conversation_messages" ("conversationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_conv_messages_sessionId_chatId_createdAt" ON "ai_conversation_messages" ("sessionId", "chatId", "createdAt")`,
    );

    // 6. knowledge_base
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "knowledge_base" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "title" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "content" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL,
        "category" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL DEFAULT 'general',
        "tags" ${isPostgres ? 'TEXT' : 'TEXT'},
        "isActive" ${isPostgres ? 'BOOLEAN' : 'INTEGER'} NOT NULL DEFAULT ${isPostgres ? 'true' : '1'},
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_knowledge_base_sessionId" ON "knowledge_base" ("sessionId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_knowledge_base_category" ON "knowledge_base" ("category")`,
    );

    // 7. ai_reply_logs
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_reply_logs" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "chatId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "contactName" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "incomingText" ${isPostgres ? 'TEXT' : 'TEXT'} NOT NULL,
        "replyText" ${isPostgres ? 'TEXT' : 'TEXT'},
        "model" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'} NOT NULL,
        "tokensUsed" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "latencyMs" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "status" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL,
        "skipReason" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'},
        "errorMessage" ${isPostgres ? 'TEXT' : 'TEXT'},
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_reply_logs_sessionId_createdAt" ON "ai_reply_logs" ("sessionId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_reply_logs_chatId_createdAt" ON "ai_reply_logs" ("chatId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_reply_logs_status" ON "ai_reply_logs" ("status")`,
    );

    // 8. ai_usage_logs
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "sessionId" ${isPostgres ? 'VARCHAR(255)' : 'TEXT'} NOT NULL,
        "date" ${isPostgres ? 'VARCHAR(20)' : 'TEXT'} NOT NULL,
        "requestCount" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "tokenCount" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "errorCount" ${isPostgres ? 'INTEGER' : 'INTEGER'} NOT NULL DEFAULT 0,
        "createdAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_ai_usage_logs_sessionId_date" ON "ai_usage_logs" ("sessionId", "date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_usage_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_reply_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "knowledge_base"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_conversation_messages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_conversations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "contact_ai_settings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_personalities"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_settings"`);
  }
}
