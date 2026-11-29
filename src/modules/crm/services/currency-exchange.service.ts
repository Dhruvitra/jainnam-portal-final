import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
  CrmCurrencySettings,
  CurrencyConversionLog,
  ExchangeRateCache,
} from '../entities/exchange-rate-cache.entity';
import { createLogger } from '../../../common/services/logger.service';

export const DEFAULT_SUPPORTED_CURRENCIES = ['INR', 'USD', 'AED', 'GBP', 'EUR', 'SGD', 'CAD', 'AUD', 'THB'];

export const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  AED: 'AED ',
  GBP: '£',
  EUR: '€',
  SGD: 'S$',
  CAD: 'C$',
  AUD: 'A$',
  THB: '฿',
  SAR: 'SAR ',
  QAR: 'QAR ',
};

export interface ConvertedPriceResult {
  baseCurrency: 'INR';
  baseAmount: number;
  targetCurrency: string;
  convertedAmount: number;
  exchangeRate: number;
  rateTimestamp: string | null;
  provider: string;
  isStale: boolean;
}

@Injectable()
export class CurrencyExchangeService {
  private readonly logger = createLogger('CurrencyExchangeService');
  private memoryCache = new Map<string, { rate: number; provider: string; fetchedAt: Date; isStale: boolean }>();

  constructor(
    @InjectRepository(ExchangeRateCache, 'data')
    private readonly rateRepo: Repository<ExchangeRateCache>,
    @InjectRepository(CrmCurrencySettings, 'data')
    private readonly settingsRepo: Repository<CrmCurrencySettings>,
    @InjectRepository(CurrencyConversionLog, 'data')
    private readonly logRepo: Repository<CurrencyConversionLog>,
  ) {}

  private getEncryptionKey(): Buffer {
    const rawSecret = process.env.WA_CLOUD_ENCRYPTION_KEY || process.env.API_KEY_SECRET || 'onetravela-default-secret-key-32';
    return crypto.createHash('sha256').update(rawSecret).digest();
  }

  private encryptKey(token: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptKey(payload?: string | null): string {
    if (!payload) return '';
    const [ivHex, tagHex, encHex] = payload.split(':');
    if (!ivHex || !tagHex || !encHex) return '';
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', this.getEncryptionKey(), Buffer.from(ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      return Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  }

  async getOrCreateSettings(): Promise<CrmCurrencySettings> {
    let settings = await this.settingsRepo.findOne({ where: {} });
    if (!settings) {
      settings = await this.settingsRepo.save(
        this.settingsRepo.create({
          provider: 'open_er_api',
          supportedCurrencies: [...DEFAULT_SUPPORTED_CURRENCIES],
          cacheTtlMinutes: 360,
          autoDetectFromPhone: true,
          enabled: true,
        }),
      );
    }
    return settings;
  }

  async getPublicSettings() {
    const s = await this.getOrCreateSettings();
    const { apiKeyEncrypted, ...rest } = s;
    return {
      ...rest,
      apiKeyConfigured: Boolean(apiKeyEncrypted || process.env.EXCHANGE_RATE_API_KEY),
    };
  }

  async updateSettings(dto: {
    provider?: string;
    apiKey?: string;
    supportedCurrencies?: string[];
    cacheTtlMinutes?: number;
    autoDetectFromPhone?: boolean;
    enabled?: boolean;
  }) {
    const s = await this.getOrCreateSettings();
    if (dto.provider !== undefined) s.provider = dto.provider;
    if (dto.apiKey?.trim()) s.apiKeyEncrypted = this.encryptKey(dto.apiKey.trim());
    if (dto.supportedCurrencies?.length) {
      s.supportedCurrencies = Array.from(new Set(['INR', ...dto.supportedCurrencies.map(c => c.toUpperCase().trim())]));
    }
    if (typeof dto.cacheTtlMinutes === 'number') s.cacheTtlMinutes = Math.max(15, dto.cacheTtlMinutes);
    if (typeof dto.autoDetectFromPhone === 'boolean') s.autoDetectFromPhone = dto.autoDetectFromPhone;
    if (typeof dto.enabled === 'boolean') s.enabled = dto.enabled;
    await this.settingsRepo.save(s);
    return this.getPublicSettings();
  }

  async listRates() {
    const settings = await this.getOrCreateSettings();
    const rows = await this.rateRepo.find({ where: { baseCurrency: 'INR' }, order: { targetCurrency: 'ASC' } });
    return {
      baseCurrency: 'INR',
      provider: settings.provider,
      supportedCurrencies: settings.supportedCurrencies,
      rates: rows,
    };
  }

  async listConversionLogs(limit = 50) {
    return this.logRepo.find({ order: { createdAt: 'DESC' }, take: Math.min(200, Math.max(1, limit)) });
  }

  async refreshRates(): Promise<{ updated: number; provider: string; fetchedAt: string; error?: string }> {
    const settings = await this.getOrCreateSettings();
    const provider = settings.provider || 'open_er_api';
    const apiKey = this.decryptKey(settings.apiKeyEncrypted) || process.env.EXCHANGE_RATE_API_KEY || '';
    const now = new Date();

    let ratesMap: Record<string, number> | null = null;
    try {
      ratesMap = await this.fetchProviderRates(provider, apiKey);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn('Primary exchange rate provider failed; attempting fallback', { provider, error: msg });
      if (provider !== 'open_er_api') {
        try {
          ratesMap = await this.fetchProviderRates('open_er_api', '');
        } catch {
          ratesMap = null;
        }
      }
      if (!ratesMap) {
        return { updated: 0, provider, fetchedAt: now.toISOString(), error: msg };
      }
    }

    let updated = 0;
    for (const [code, rateVal] of Object.entries(ratesMap)) {
      const upper = code.toUpperCase();
      if (typeof rateVal !== 'number' || !Number.isFinite(rateVal) || rateVal <= 0) continue;
      let existing = await this.rateRepo.findOne({ where: { baseCurrency: 'INR', targetCurrency: upper } });
      if (!existing) {
        existing = this.rateRepo.create({
          baseCurrency: 'INR',
          targetCurrency: upper,
          rate: rateVal,
          provider,
          isStale: false,
          fetchedAt: now,
        });
      } else {
        existing.rate = rateVal;
        existing.provider = provider;
        existing.isStale = false;
        existing.fetchedAt = now;
      }
      await this.rateRepo.save(existing);
      this.memoryCache.set(upper, { rate: rateVal, provider, fetchedAt: now, isStale: false });
      updated++;
    }

    return { updated, provider, fetchedAt: now.toISOString() };
  }

  private async fetchProviderRates(provider: string, apiKey: string): Promise<Record<string, number>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      let url = 'https://open.er-api.com/v6/latest/INR';
      if (provider === 'frankfurter') {
        url = 'https://api.frankfurter.app/latest?from=INR';
      } else if (provider === 'exchangerate_api_v6' && apiKey) {
        url = `https://v6.exchangerate-api.com/v6/${encodeURIComponent(apiKey)}/latest/INR`;
      }

      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${provider}`);
      }
      const data: any = await res.json();
      const map = data?.rates || data?.conversion_rates;
      if (!map || typeof map !== 'object') {
        throw new Error('Invalid exchange rate response payload');
      }
      return { INR: 1, ...map };
    } finally {
      clearTimeout(timer);
    }
  }

  async getRateFromInr(targetCurrency: string): Promise<{
    rate: number;
    provider: string;
    fetchedAt: Date | null;
    isStale: boolean;
    available: boolean;
  }> {
    const target = (targetCurrency || 'INR').toUpperCase().trim();
    if (target === 'INR') {
      return { rate: 1, provider: 'base', fetchedAt: new Date(), isStale: false, available: true };
    }

    const settings = await this.getOrCreateSettings();
    const ttlMs = (settings.cacheTtlMinutes || 360) * 60 * 1000;
    const now = Date.now();

    const mem = this.memoryCache.get(target);
    if (mem && now - mem.fetchedAt.getTime() < ttlMs) {
      return { rate: mem.rate, provider: mem.provider, fetchedAt: mem.fetchedAt, isStale: mem.isStale, available: true };
    }

    const dbRow = await this.rateRepo.findOne({ where: { baseCurrency: 'INR', targetCurrency: target } });
    if (dbRow && dbRow.fetchedAt && now - new Date(dbRow.fetchedAt).getTime() < ttlMs) {
      const fetchedAt = new Date(dbRow.fetchedAt);
      this.memoryCache.set(target, { rate: dbRow.rate, provider: dbRow.provider, fetchedAt, isStale: false });
      return { rate: dbRow.rate, provider: dbRow.provider, fetchedAt, isStale: false, available: true };
    }

    // Refresh from provider
    await this.refreshRates();
    const refreshed = await this.rateRepo.findOne({ where: { baseCurrency: 'INR', targetCurrency: target } });
    if (refreshed) {
      const fetchedAt = refreshed.fetchedAt ? new Date(refreshed.fetchedAt) : new Date();
      return { rate: refreshed.rate, provider: refreshed.provider, fetchedAt, isStale: false, available: true };
    }

    // Fallback to stale DB row if refresh failed
    if (dbRow) {
      return {
        rate: dbRow.rate,
        provider: dbRow.provider,
        fetchedAt: dbRow.fetchedAt ? new Date(dbRow.fetchedAt) : null,
        isStale: true,
        available: true,
      };
    }

    return { rate: 1, provider: 'fallback_inr', fetchedAt: null, isStale: true, available: false };
  }

  /**
   * Converts a base INR amount into the requested target currency.
   * Never modifies the original INR amount and rounds cleanly for customer display.
   */
  async convertFromInr(
    inrAmount: number,
    targetCurrency: string,
    options?: { contactId?: string; source?: string; log?: boolean },
  ): Promise<ConvertedPriceResult> {
    const cleanBase = Math.max(0, Number(inrAmount) || 0);
    const target = (targetCurrency || 'INR').toUpperCase().trim();

    if (target === 'INR') {
      return {
        baseCurrency: 'INR',
        baseAmount: cleanBase,
        targetCurrency: 'INR',
        convertedAmount: cleanBase,
        exchangeRate: 1,
        rateTimestamp: new Date().toISOString(),
        provider: 'base',
        isStale: false,
      };
    }

    const settings = await this.getOrCreateSettings();
    if (!settings.enabled) {
      return {
        baseCurrency: 'INR',
        baseAmount: cleanBase,
        targetCurrency: 'INR',
        convertedAmount: cleanBase,
        exchangeRate: 1,
        rateTimestamp: null,
        provider: 'disabled',
        isStale: false,
      };
    }

    const rateInfo = await this.getRateFromInr(target);
    if (!rateInfo.available) {
      return {
        baseCurrency: 'INR',
        baseAmount: cleanBase,
        targetCurrency: 'INR',
        convertedAmount: cleanBase,
        exchangeRate: 1,
        rateTimestamp: null,
        provider: 'unavailable_fallback_inr',
        isStale: true,
      };
    }

    const rawConverted = cleanBase * rateInfo.rate;
    const convertedAmount = Math.round(rawConverted * 100) / 100;

    if (options?.log) {
      await this.logRepo
        .save(
          this.logRepo.create({
            contactId: options.contactId || null,
            source: options.source || 'ai_quote',
            baseCurrency: 'INR',
            targetCurrency: target,
            baseAmount: cleanBase,
            convertedAmount,
            exchangeRate: rateInfo.rate,
            provider: rateInfo.provider,
          }),
        )
        .catch(() => undefined);
    }

    return {
      baseCurrency: 'INR',
      baseAmount: cleanBase,
      targetCurrency: target,
      convertedAmount,
      exchangeRate: rateInfo.rate,
      rateTimestamp: rateInfo.fetchedAt ? rateInfo.fetchedAt.toISOString() : null,
      provider: rateInfo.provider,
      isStale: rateInfo.isStale,
    };
  }
}
