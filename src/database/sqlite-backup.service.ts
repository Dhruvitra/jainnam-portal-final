import { Injectable, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { createLogger } from '../common/services/logger.service';
import { tightenSqliteFilePermissions } from './sqlite-file-permissions';

@Injectable()
export class SqliteBackupService implements OnApplicationBootstrap {
  private readonly logger = createLogger('SqliteBackup');
  private backupTimer?: NodeJS.Timeout;

  constructor(
    private readonly config: ConfigService,
    @Optional() @InjectDataSource('main') private readonly mainDataSource?: DataSource,
    @Optional() @InjectDataSource('data') private readonly dataDataSource?: DataSource,
  ) {}

  onApplicationBootstrap(): void {
    // Schedule periodic safe backups every 24 hours
    const intervalHours = parseInt(process.env.SQLITE_BACKUP_INTERVAL_HOURS || '24', 10);
    const intervalMs = Math.max(1, intervalHours) * 60 * 60 * 1000;

    // Trigger first backup 2 minutes after boot to ensure clean startup
    setTimeout(() => {
      this.createBackupSafe().catch(err => {
        this.logger.warn(`Initial automated backup failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    }, 2 * 60 * 1000).unref?.();

    this.backupTimer = setInterval(() => {
      this.createBackupSafe().catch(err => {
        this.logger.warn(`Scheduled automated backup failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    }, intervalMs);
    this.backupTimer.unref?.();
  }

  /**
   * Perform an atomic, consistent VACUUM INTO snapshot of both main and data SQLite databases.
   */
  async createBackupSafe(): Promise<{ success: boolean; backups: string[] }> {
    const backupPaths: string[] = [];
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    const sources = [
      { name: 'main', ds: this.mainDataSource, defaultPath: './data/main.sqlite' },
      { name: 'data', ds: this.dataDataSource, defaultPath: './data/openwa.sqlite' },
    ];

    for (const source of sources) {
      if (!source.ds || !source.ds.isInitialized) continue;
      const dbType = String(source.ds.options.type);
      if (dbType !== 'better-sqlite3' && dbType !== 'sqlite') continue;

      const dbFile = (source.ds.options as any).database as string;
      if (!dbFile || dbFile === ':memory:') continue;

      const dir = path.dirname(path.resolve(dbFile));
      const backupDir = path.join(dir, 'backups');
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
      }

      const backupFilename = `${path.basename(dbFile, path.extname(dbFile))}_backup_${timestamp}.sqlite`;
      const targetPath = path.join(backupDir, backupFilename);

      try {
        // SQLite safe online backup via VACUUM INTO
        await source.ds.query(`VACUUM INTO '${targetPath.replace(/'/g, "''")}'`);
        tightenSqliteFilePermissions([targetPath], msg => this.logger.warn(msg));
        backupPaths.push(targetPath);
        this.logger.log(`Created automated SQLite backup: ${targetPath}`);

        // Purge old backups keeping the most recent 7 snapshots
        this.rotateOldBackups(backupDir, path.basename(dbFile, path.extname(dbFile)), 7);
      } catch (err) {
        this.logger.error(`Failed to create VACUUM INTO backup for ${dbFile}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return { success: backupPaths.length > 0, backups: backupPaths };
  }

  private rotateOldBackups(dir: string, prefix: string, keepCount: number): void {
    try {
      const files = fs.readdirSync(dir)
        .filter(f => f.startsWith(`${prefix}_backup_`) && f.endsWith('.sqlite'))
        .map(f => ({
          name: f,
          path: path.join(dir, f),
          time: fs.statSync(path.join(dir, f)).mtimeMs,
        }))
        .sort((a, b) => b.time - a.time);

      if (files.length > keepCount) {
        const toDelete = files.slice(keepCount);
        for (const file of toDelete) {
          try {
            fs.unlinkSync(file.path);
            this.logger.log(`Pruned old backup snapshot: ${file.name}`);
          } catch (e) {
            // ignore cleanup failure
          }
        }
      }
    } catch {
      // ignore rotation listing error
    }
  }
}
