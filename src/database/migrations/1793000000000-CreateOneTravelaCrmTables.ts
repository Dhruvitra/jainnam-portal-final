import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOneTravelaCrmTables1793000000000 implements MigrationInterface {
  name = 'CreateOneTravelaCrmTables1793000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.dataSource.options.type === 'postgres';
    const ts = isPostgres ? 'TIMESTAMP' : 'DATETIME';
    const txtTs = isPostgres ? 'TIMESTAMP' : 'TEXT';
    const bool = isPostgres ? 'BOOLEAN' : 'INTEGER';
    const trueVal = isPostgres ? 'true' : '1';
    const falseVal = isPostgres ? 'false' : '0';

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_team_members" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "name" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "email" ${isPostgres ? 'VARCHAR(190)' : 'TEXT'} NOT NULL,
        "phone" ${isPostgres ? 'VARCHAR(30)' : 'TEXT'},
        "role" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'} NOT NULL DEFAULT 'sales_agent',
        "permissions" TEXT NOT NULL DEFAULT '[]',
        "department" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "isActive" ${bool} NOT NULL DEFAULT ${trueVal},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_crm_team_email" ON "crm_team_members" ("email")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_contacts" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "name" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "whatsappNumber" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'} NOT NULL,
        "chatId" ${isPostgres ? 'VARCHAR(190)' : 'TEXT'},
        "sessionId" ${isPostgres ? 'VARCHAR(190)' : 'TEXT'},
        "email" ${isPostgres ? 'VARCHAR(190)' : 'TEXT'},
        "destination" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'},
        "travelStartDate" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "returnDate" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "adults" INTEGER,
        "children" INTEGER,
        "childrenAges" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "rooms" INTEGER,
        "budget" REAL,
        "currency" ${isPostgres ? 'VARCHAR(10)' : 'TEXT'} NOT NULL DEFAULT 'INR',
        "tripDuration" ${isPostgres ? 'VARCHAR(80)' : 'TEXT'},
        "hotelPreference" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "transportPreference" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "specialRequirements" TEXT,
        "leadStatus" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'} NOT NULL DEFAULT 'new',
        "source" ${isPostgres ? 'VARCHAR(80)' : 'TEXT'} NOT NULL DEFAULT 'whatsapp',
        "campaign" ${isPostgres ? 'VARCHAR(120)' : 'TEXT'},
        "assignedAgentId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "nextFollowUpAt" ${txtTs},
        "lastContactAt" ${txtTs},
        "lastMessagePreview" TEXT,
        "internalNotes" TEXT,
        "aiEnabled" ${bool} NOT NULL DEFAULT ${trueVal},
        "optOut" ${bool} NOT NULL DEFAULT ${falseVal},
        "deletedAt" ${txtTs},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_whatsappNumber" ON "crm_contacts" ("whatsappNumber")`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_chatId" ON "crm_contacts" ("chatId")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_leadStatus" ON "crm_contacts" ("leadStatus")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_assignedAgentId" ON "crm_contacts" ("assignedAgentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contacts_destination" ON "crm_contacts" ("destination")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_lead_activities" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "contactId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} NOT NULL,
        "type" ${isPostgres ? 'VARCHAR(60)' : 'TEXT'} NOT NULL,
        "oldStatus" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'},
        "newStatus" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'},
        "description" TEXT NOT NULL,
        "performedById" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "metadata" TEXT,
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_lead_activities_contactId" ON "crm_lead_activities" ("contactId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_lead_activities_createdAt" ON "crm_lead_activities" ("createdAt")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "travel_packages" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "packageCode" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL,
        "name" ${isPostgres ? 'VARCHAR(200)' : 'TEXT'} NOT NULL,
        "destination" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "country" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "state" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "city" ${isPostgres ? 'VARCHAR(100)' : 'TEXT'},
        "category" ${isPostgres ? 'VARCHAR(80)' : 'TEXT'} NOT NULL DEFAULT 'Domestic Packages',
        "description" TEXT,
        "duration" ${isPostgres ? 'VARCHAR(80)' : 'TEXT'} NOT NULL,
        "days" INTEGER NOT NULL DEFAULT 1,
        "nights" INTEGER NOT NULL DEFAULT 0,
        "startingPrice" REAL NOT NULL DEFAULT 0,
        "pricePerPerson" REAL NOT NULL DEFAULT 0,
        "childPrice" REAL NOT NULL DEFAULT 0,
        "currency" ${isPostgres ? 'VARCHAR(10)' : 'TEXT'} NOT NULL DEFAULT 'INR',
        "availableDates" TEXT NOT NULL DEFAULT '[]',
        "hotelCategory" ${isPostgres ? 'VARCHAR(80)' : 'TEXT'},
        "accommodationDetails" TEXT,
        "transportationDetails" TEXT,
        "meals" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'},
        "sightseeing" TEXT,
        "activities" TEXT,
        "inclusions" TEXT NOT NULL DEFAULT '[]',
        "exclusions" TEXT NOT NULL DEFAULT '[]',
        "itinerary" TEXT NOT NULL DEFAULT '[]',
        "termsAndConditions" TEXT,
        "images" TEXT NOT NULL DEFAULT '[]',
        "featured" ${bool} NOT NULL DEFAULT ${falseVal},
        "availability" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL DEFAULT 'available',
        "isActive" ${bool} NOT NULL DEFAULT ${trueVal},
        "viewCount" INTEGER NOT NULL DEFAULT 0,
        "quoteCount" INTEGER NOT NULL DEFAULT 0,
        "bookingCount" INTEGER NOT NULL DEFAULT 0,
        "deletedAt" ${txtTs},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_travel_packages_packageCode" ON "travel_packages" ("packageCode")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_travel_packages_destination" ON "travel_packages" ("destination")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_travel_packages_category" ON "travel_packages" ("category")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_travel_packages_isActive" ON "travel_packages" ("isActive")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_quotations" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "quotationNumber" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL,
        "contactId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} NOT NULL,
        "packageId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "customerName" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "contactNumber" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'} NOT NULL,
        "destination" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "packageName" ${isPostgres ? 'VARCHAR(200)' : 'TEXT'} NOT NULL,
        "travelDate" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "travellers" INTEGER NOT NULL DEFAULT 2,
        "rooms" INTEGER NOT NULL DEFAULT 1,
        "packagePrice" REAL NOT NULL DEFAULT 0,
        "additionalServices" TEXT NOT NULL DEFAULT '[]',
        "discount" REAL NOT NULL DEFAULT 0,
        "taxes" REAL NOT NULL DEFAULT 0,
        "totalAmount" REAL NOT NULL DEFAULT 0,
        "currency" ${isPostgres ? 'VARCHAR(10)' : 'TEXT'} NOT NULL DEFAULT 'INR',
        "validUntil" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "termsAndConditions" TEXT,
        "status" ${isPostgres ? 'VARCHAR(30)' : 'TEXT'} NOT NULL DEFAULT 'draft',
        "sentAt" ${txtTs},
        "createdById" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_crm_quotations_quotationNumber" ON "crm_quotations" ("quotationNumber")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_quotations_contactId" ON "crm_quotations" ("contactId")`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_crm_quotations_status" ON "crm_quotations" ("status")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_follow_ups" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "contactId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} NOT NULL,
        "type" ${isPostgres ? 'VARCHAR(30)' : 'TEXT'} NOT NULL DEFAULT 'follow_up',
        "scheduledAt" ${txtTs} NOT NULL,
        "completedAt" ${txtTs},
        "status" ${isPostgres ? 'VARCHAR(30)' : 'TEXT'} NOT NULL DEFAULT 'pending',
        "assignedAgentId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "notes" TEXT,
        "reminderSent" ${bool} NOT NULL DEFAULT ${falseVal},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_follow_ups_contactId" ON "crm_follow_ups" ("contactId")`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_crm_follow_ups_status" ON "crm_follow_ups" ("status")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_follow_ups_scheduledAt" ON "crm_follow_ups" ("scheduledAt")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_bookings" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "bookingNumber" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL,
        "contactId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} NOT NULL,
        "packageId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "quotationId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "customerName" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "contactNumber" ${isPostgres ? 'VARCHAR(40)' : 'TEXT'} NOT NULL,
        "packageName" ${isPostgres ? 'VARCHAR(200)' : 'TEXT'} NOT NULL,
        "destination" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'} NOT NULL,
        "travelDate" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL,
        "returnDate" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "adults" INTEGER NOT NULL DEFAULT 2,
        "children" INTEGER NOT NULL DEFAULT 0,
        "rooms" INTEGER NOT NULL DEFAULT 1,
        "totalAmount" REAL NOT NULL DEFAULT 0,
        "advancePayment" REAL NOT NULL DEFAULT 0,
        "remainingPayment" REAL NOT NULL DEFAULT 0,
        "currency" ${isPostgres ? 'VARCHAR(10)' : 'TEXT'} NOT NULL DEFAULT 'INR',
        "paymentStatus" ${isPostgres ? 'VARCHAR(30)' : 'TEXT'} NOT NULL DEFAULT 'unpaid',
        "bookingStatus" ${isPostgres ? 'VARCHAR(30)' : 'TEXT'} NOT NULL DEFAULT 'pending',
        "assignedAgentId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "bookingDate" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL,
        "notes" TEXT,
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_crm_bookings_bookingNumber" ON "crm_bookings" ("bookingNumber")`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_crm_bookings_contactId" ON "crm_bookings" ("contactId")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_bookings_bookingStatus" ON "crm_bookings" ("bookingStatus")`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_crm_bookings_travelDate" ON "crm_bookings" ("travelDate")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_payments" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "bookingId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} NOT NULL,
        "amount" REAL NOT NULL,
        "method" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL DEFAULT 'bank_transfer',
        "reference" ${isPostgres ? 'VARCHAR(120)' : 'TEXT'},
        "paidAt" ${txtTs} NOT NULL,
        "recordedById" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "notes" TEXT,
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_crm_payments_bookingId" ON "crm_payments" ("bookingId")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "crm_notifications" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "title" ${isPostgres ? 'VARCHAR(180)' : 'TEXT'} NOT NULL,
        "message" TEXT NOT NULL,
        "type" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL DEFAULT 'info',
        "entityType" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'},
        "entityId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "recipientId" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'},
        "isRead" ${bool} NOT NULL DEFAULT ${falseVal},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_notifications_isRead" ON "crm_notifications" ("isRead")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "whatsapp_cloud_configs" (
        "id" ${isPostgres ? 'VARCHAR(36)' : 'TEXT'} PRIMARY KEY NOT NULL,
        "phoneNumberId" ${isPostgres ? 'VARCHAR(120)' : 'TEXT'},
        "wabaId" ${isPostgres ? 'VARCHAR(120)' : 'TEXT'},
        "accessTokenEncrypted" TEXT,
        "webhookVerifyToken" ${isPostgres ? 'VARCHAR(150)' : 'TEXT'},
        "isEnabled" ${bool} NOT NULL DEFAULT ${falseVal},
        "autoReply" ${bool} NOT NULL DEFAULT ${trueVal},
        "autoLeadCreation" ${bool} NOT NULL DEFAULT ${trueVal},
        "autoLeadClassification" ${bool} NOT NULL DEFAULT ${trueVal},
        "packageMatching" ${bool} NOT NULL DEFAULT ${trueVal},
        "followUpReminders" ${bool} NOT NULL DEFAULT ${trueVal},
        "connectionStatus" ${isPostgres ? 'VARCHAR(50)' : 'TEXT'} NOT NULL DEFAULT 'not_configured',
        "lastVerifiedAt" ${txtTs},
        "createdAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" ${ts} NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "whatsapp_cloud_configs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_notifications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_payments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_bookings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_follow_ups"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_quotations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "travel_packages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_lead_activities"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_contacts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_team_members"`);
  }
}
