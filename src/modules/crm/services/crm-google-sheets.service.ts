import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmContact } from '../entities/crm-contact.entity';
import { CrmBooking } from '../entities/crm-booking.entity';
import { WhatsAppCloudConfig } from '../entities/whatsapp-cloud-config.entity';

@Injectable()
export class CrmGoogleSheetsService {
  private readonly logger = new Logger(CrmGoogleSheetsService.name);

  constructor(
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmBooking, 'data')
    private readonly bookingRepo: Repository<CrmBooking>,
    @InjectRepository(WhatsAppCloudConfig, 'data')
    private readonly configRepo: Repository<WhatsAppCloudConfig>,
  ) {}

  private async getConfig(): Promise<WhatsAppCloudConfig> {
    let cfg = await this.configRepo.findOne({ where: { isDefault: true } });
    if (!cfg) {
      cfg = await this.configRepo.findOne({ where: {}, order: { createdAt: 'ASC' } });
    }
    if (!cfg) {
      cfg = await this.configRepo.save(
        this.configRepo.create({
          accountName: 'ONE TRAVELA – MAIN',
          businessName: 'One Travela',
          isDefault: true,
          isEnabled: false,
        }),
      );
    }
    return cfg;
  }

  /**
   * Test connection to the Google Apps Script Webhook URL.
   */
  async testConnection(targetUrl?: string): Promise<{ ok: boolean; status: string; message: string }> {
    const cfg = await this.getConfig();
    const url = targetUrl?.trim() || cfg?.googleSheetWebhookUrl?.trim();

    if (!url) {
      return {
        ok: false,
        status: 'not_configured',
        message: 'Google Sheet Webhook URL is not configured.',
      };
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', timestamp: new Date().toISOString() }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          ok: false,
          status: 'http_error',
          message: `Google Sheets returned HTTP ${res.status}: ${text.slice(0, 150)}`,
        };
      }

      const json = await res.json().catch(() => ({}));
      if (json.status === 'error') {
        return {
          ok: false,
          status: 'error',
          message: json.error || 'Google Sheet script returned error status',
        };
      }

      cfg.googleSheetLastStatus = 'connected';
      cfg.googleSheetLastSyncAt = new Date();
      await this.configRepo.save(cfg);

      return {
        ok: true,
        status: 'connected',
        message: 'Google Sheet connected and verified successfully!',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Google Sheet test connection failed: ${msg}`);
      return {
        ok: false,
        status: 'network_error',
        message: `Failed to reach Google Sheet: ${msg}`,
      };
    }
  }

  /**
   * Sync a single lead to Google Sheets asynchronously (non-blocking).
   */
  async syncLead(lead: CrmContact): Promise<void> {
    try {
      const cfg = await this.getConfig();
      if (!cfg || !cfg.googleSheetWebhookUrl || !cfg.googleSheetAutoSync) return;

      const payload = {
        action: 'lead',
        data: this.formatLead(lead),
      };

      fetch(cfg.googleSheetWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      }).catch(err => {
        this.logger.warn(`Failed to auto-sync lead ${lead.id} to Google Sheet: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(`Error in syncLead: ${String(err)}`);
    }
  }

  /**
   * Sync a single booking to Google Sheets asynchronously (non-blocking).
   */
  async syncBooking(booking: CrmBooking): Promise<void> {
    try {
      const cfg = await this.getConfig();
      if (!cfg || !cfg.googleSheetWebhookUrl || !cfg.googleSheetAutoSync) return;

      const payload = {
        action: 'booking',
        data: this.formatBooking(booking),
      };

      fetch(cfg.googleSheetWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      }).catch(err => {
        this.logger.warn(`Failed to auto-sync booking ${booking.bookingNumber} to Google Sheet: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(`Error in syncBooking: ${String(err)}`);
    }
  }

  /**
   * Bulk export/sync all existing leads and bookings to Google Sheets.
   */
  async syncAllData(): Promise<{ ok: boolean; leadsCount: number; bookingsCount: number; message: string }> {
    const cfg = await this.getConfig();
    if (!cfg || !cfg.googleSheetWebhookUrl) {
      throw new Error('Google Sheet Webhook URL is not configured.');
    }

    const [leads, bookings] = await Promise.all([
      this.contactRepo.find({ order: { createdAt: 'DESC' } }),
      this.bookingRepo.find({ order: { createdAt: 'DESC' } }),
    ]);

    const payload = {
      action: 'bulk_sync',
      leads: leads.map(l => this.formatLead(l)),
      bookings: bookings.map(b => this.formatBooking(b)),
    };

    try {
      const res = await fetch(cfg.googleSheetWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(60000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        cfg.googleSheetLastStatus = 'error';
        await this.configRepo.save(cfg);
        throw new Error(`Google Sheets responded with HTTP ${res.status}: ${text.slice(0, 150)}`);
      }

      cfg.googleSheetLastSyncAt = new Date();
      cfg.googleSheetLastStatus = 'success';
      await this.configRepo.save(cfg);

      return {
        ok: true,
        leadsCount: leads.length,
        bookingsCount: bookings.length,
        message: `Successfully synced ${leads.length} leads and ${bookings.length} bookings to Google Sheet!`,
      };
    } catch (err) {
      cfg.googleSheetLastStatus = 'error';
      await this.configRepo.save(cfg);
      throw err;
    }
  }

  /**
   * Returns the exact Google Apps Script code for the user to copy-paste.
   */
  getAppsScriptTemplate(): string {
    return `/**
 * Jainam CRM & Tours - Google Sheets Automation Script
 *
 * HOW TO SET UP:
 * 1. In your Google Sheet, go to Extensions > Apps Script.
 * 2. Delete any code in the editor and paste this ENTIRE code.
 * 3. Click 'Deploy' > 'New deployment'.
 * 4. Select type: 'Web app'.
 * 5. Set Description: 'Jainam CRM Sync'.
 * 6. Execute as: 'Me' (your Google account).
 * 7. Who has access: 'Anyone'. (IMPORTANT!)
 * 8. Click 'Deploy' and copy the 'Web app URL'.
 * 9. Paste that URL in CRM Settings > Google Sheet Webhook URL.
 */

function doPost(e) {
  try {
    var rawData = e.postData.contents;
    var payload = JSON.parse(rawData);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Health check test
    if (payload.action === 'test') {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'success',
        message: 'Google Sheet connected successfully!'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 2. Single Lead Add/Update
    if (payload.action === 'lead') {
      var sheet = getOrCreateSheet(ss, 'Leads', [
        'Lead ID', 'Date & Time', 'Customer Name', 'WhatsApp Number', 'Email',
        'Destination', 'Travel Date', 'Adults', 'Children', 'Budget', 'Status', 'Source', 'Notes'
      ]);
      appendOrUpdateRow(sheet, payload.data.id, [
        payload.data.id || '',
        payload.data.createdAt || new Date().toISOString(),
        payload.data.name || '',
        payload.data.whatsappNumber || '',
        payload.data.email || '',
        payload.data.destination || '',
        payload.data.travelStartDate || '',
        payload.data.adults || '',
        payload.data.children || '',
        payload.data.budget || '',
        payload.data.leadStatus || '',
        payload.data.source || '',
        payload.data.notes || ''
      ]);
    }

    // 3. Single Booking Add/Update
    if (payload.action === 'booking') {
      var sheet = getOrCreateSheet(ss, 'Bookings', [
        'Booking No', 'Date & Time', 'Customer Name', 'Phone Number', 'Package Name',
        'Destination', 'Travel Date', 'Adults', 'Children', 'Total Amount', 'Booking Status', 'Payment Status'
      ]);
      appendOrUpdateRow(sheet, payload.data.bookingNumber, [
        payload.data.bookingNumber || '',
        payload.data.createdAt || new Date().toISOString(),
        payload.data.customerName || '',
        payload.data.contactNumber || '',
        payload.data.packageName || '',
        payload.data.destination || '',
        payload.data.travelDate || '',
        payload.data.adults || '',
        payload.data.children || '',
        payload.data.totalAmount || '',
        payload.data.bookingStatus || '',
        payload.data.paymentStatus || ''
      ]);
    }

    // 4. Bulk Sync All Data
    if (payload.action === 'bulk_sync') {
      if (payload.leads && payload.leads.length > 0) {
        var leadsSheet = getOrCreateSheet(ss, 'Leads', [
          'Lead ID', 'Date & Time', 'Customer Name', 'WhatsApp Number', 'Email',
          'Destination', 'Travel Date', 'Adults', 'Children', 'Budget', 'Status', 'Source', 'Notes'
        ]);
        payload.leads.forEach(function(l) {
          appendOrUpdateRow(leadsSheet, l.id, [
            l.id || '',
            l.createdAt || '',
            l.name || '',
            l.whatsappNumber || '',
            l.email || '',
            l.destination || '',
            l.travelStartDate || '',
            l.adults || '',
            l.children || '',
            l.budget || '',
            l.leadStatus || '',
            l.source || '',
            l.notes || ''
          ]);
        });
      }

      if (payload.bookings && payload.bookings.length > 0) {
        var bookingsSheet = getOrCreateSheet(ss, 'Bookings', [
          'Booking No', 'Date & Time', 'Customer Name', 'Phone Number', 'Package Name',
          'Destination', 'Travel Date', 'Adults', 'Children', 'Total Amount', 'Booking Status', 'Payment Status'
        ]);
        payload.bookings.forEach(function(b) {
          appendOrUpdateRow(bookingsSheet, b.bookingNumber, [
            b.bookingNumber || '',
            b.createdAt || '',
            b.customerName || '',
            b.contactNumber || '',
            b.packageName || '',
            b.destination || '',
            b.travelDate || '',
            b.adults || '',
            b.children || '',
            b.totalAmount || '',
            b.bookingStatus || '',
            b.paymentStatus || ''
          ]);
        });
      }
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'success' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getOrCreateSheet(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#D4AF37').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function appendOrUpdateRow(sheet, key, rowData) {
  if (!key) {
    sheet.appendRow(rowData);
    return;
  }
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(key)) {
      sheet.getRange(i + 1, 1, 1, rowData.length).setValues([rowData]);
      return;
    }
  }
  sheet.appendRow(rowData);
}
`;
  }

  private formatLead(lead: CrmContact) {
    return {
      id: lead.id,
      createdAt: lead.createdAt ? new Date(lead.createdAt).toLocaleString() : '',
      name: lead.name || '',
      whatsappNumber: lead.whatsappNumber || '',
      email: lead.email || '',
      destination: lead.destination || '',
      travelStartDate: lead.travelStartDate || '',
      adults: lead.adults ?? '',
      children: lead.children ?? '',
      budget: lead.budget ? `${lead.currency || 'INR'} ${lead.budget}` : '',
      leadStatus: lead.leadStatus || 'new',
      source: lead.source || '',
      notes: lead.internalNotes || lead.specialRequirements || '',
    };
  }

  private formatBooking(booking: CrmBooking) {
    return {
      bookingNumber: booking.bookingNumber,
      createdAt: booking.createdAt ? new Date(booking.createdAt).toLocaleString() : '',
      customerName: booking.customerName || '',
      contactNumber: booking.contactNumber || '',
      packageName: booking.packageName || '',
      destination: booking.destination || '',
      travelDate: booking.travelDate || '',
      adults: booking.adults ?? '',
      children: booking.children ?? '',
      totalAmount: `${booking.currency || 'INR'} ${booking.totalAmount || 0}`,
      bookingStatus: booking.bookingStatus || 'pending',
      paymentStatus: booking.paymentStatus || 'unpaid',
    };
  }
}
