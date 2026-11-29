import { Injectable, NotFoundException, BadRequestException, UnauthorizedException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { CrmTeamMember, CrmRole } from '../entities/crm-team-member.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { CrmBooking } from '../entities/crm-booking.entity';
import { CreateTeamMemberDto, UpdateMyProfileDto, UpdateTeamMemberDto } from '../dto/crm.dto';
import { AuthService } from '../../auth/auth.service';
import { ApiKey, ApiKeyRole } from '../../auth/entities/api-key.entity';

export const ROLE_DEFAULT_PERMISSIONS: Record<CrmRole, string[]> = {
  super_admin: ['*'],
  admin: ['contacts:*', 'packages:*', 'quotations:*', 'bookings:*', 'followups:*', 'analytics:read', 'team:*', 'settings:*'],
  sales_manager: ['contacts:*', 'packages:read', 'quotations:*', 'bookings:read', 'followups:*', 'analytics:read', 'team:read'],
  sales_agent: ['contacts:assigned', 'packages:read', 'quotations:*', 'followups:assigned'],
  operations: ['bookings:*', 'packages:read', 'followups:read', 'contacts:read'],
};

export const ROLE_DEFAULT_PAGES: Record<CrmRole, string[]> = {
  super_admin: ['*'],
  admin: ['*'],
  sales_manager: ['crmDashboard', 'crmInbox', 'crmContacts', 'crmPackages', 'crmAnalytics', 'crmFollowUps', 'crmBookings', 'crmQuotations'],
  sales_agent: ['crmDashboard', 'crmInbox', 'crmContacts', 'crmPackages', 'crmFollowUps', 'crmQuotations'],
  operations: ['crmDashboard', 'crmInbox', 'crmBookings', 'crmFollowUps', 'crmPackages', 'crmContacts'],
};

@Injectable()
export class CrmTeamService {
  constructor(
    @InjectRepository(CrmTeamMember, 'data')
    private readonly teamRepo: Repository<CrmTeamMember>,
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmBooking, 'data')
    private readonly bookingRepo: Repository<CrmBooking>,
    @Optional()
    private readonly authService?: AuthService,
  ) {}

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPassword(password: string, storedHash?: string | null): boolean {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  }

  private sanitize<T extends Partial<CrmTeamMember>>(member: T): Omit<T, 'passwordHash'> & { hasPassword: boolean } {
    const { passwordHash, ...rest } = member;
    return {
      ...rest,
      hasPassword: Boolean(passwordHash),
    };
  }

  async list() {
    const members = await this.teamRepo.find({ order: { createdAt: 'ASC' } });
    const contacts = await this.contactRepo.createQueryBuilder('c').where('c.deletedAt IS NULL').getMany();
    const bookings = await this.bookingRepo.find();

    return members.map(m => {
      const assignedLeads = contacts.filter(c => c.assignedAgentId === m.id).length;
      const memberBookings = bookings.filter(b => b.assignedAgentId === m.id && b.bookingStatus !== 'cancelled');
      const confirmedRevenue = memberBookings
        .filter(b => b.bookingStatus === 'confirmed' || b.bookingStatus === 'completed')
        .reduce((sum, b) => sum + (b.advancePayment || 0), 0);
      const totalBookingValue = memberBookings.reduce((sum, b) => sum + (b.totalAmount || 0), 0);
      return {
        ...this.sanitize(m),
        allowedPages: m.allowedPages?.length ? m.allowedPages : ROLE_DEFAULT_PAGES[m.role] || [],
        stats: {
          assignedLeads,
          bookingsCount: memberBookings.length,
          confirmedRevenue,
          totalBookingValue,
        },
      };
    });
  }

  private mapToApiKeyRole(role: CrmRole): ApiKeyRole {
    if (role === 'super_admin' || role === 'admin') return ApiKeyRole.ADMIN;
    return ApiKeyRole.OPERATOR;
  }

  async create(dto: CreateTeamMemberDto): Promise<Omit<CrmTeamMember, 'passwordHash'> & { hasPassword: boolean; loginKey?: string }> {
    const existing = await this.teamRepo.findOne({ where: { email: dto.email.toLowerCase().trim() } });
    if (existing) {
      throw new BadRequestException('A team member with this email already exists');
    }
    const permissions = dto.permissions?.length ? dto.permissions : ROLE_DEFAULT_PERMISSIONS[dto.role] || [];
    const allowedPages = dto.allowedPages?.length ? dto.allowedPages : ROLE_DEFAULT_PAGES[dto.role] || [];
    const passwordHash = dto.password?.trim() ? this.hashPassword(dto.password.trim()) : null;

    let loginKey: string | undefined;
    let apiKeyId: string | null = null;
    if (this.authService) {
      const createdKey = await this.authService.createApiKey({
        name: `CRM: ${dto.name} (${dto.email.toLowerCase().trim()})`,
        role: this.mapToApiKeyRole(dto.role),
      });
      loginKey = createdKey.rawKey;
      apiKeyId = createdKey.apiKey.id;
    }

    const saved = await this.teamRepo.save(
      this.teamRepo.create({
        name: dto.name,
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone,
        role: dto.role,
        department: dto.department,
        avatarUrl: dto.avatarUrl || null,
        permissions,
        allowedPages,
        passwordHash,
        apiKeyId,
        isActive: dto.isActive ?? true,
      }),
    );

    return { ...this.sanitize(saved), loginKey };
  }

  async generateLoginKey(id: string): Promise<{ loginKey: string; member: Omit<CrmTeamMember, 'passwordHash'> & { hasPassword: boolean } }> {
    const member = await this.teamRepo.findOne({ where: { id } });
    if (!member) throw new NotFoundException('Team member not found');
    if (!this.authService) {
      throw new BadRequestException('AuthService is unavailable');
    }
    const createdKey = await this.authService.createApiKey({
      name: `CRM: ${member.name} (${member.email})`,
      role: this.mapToApiKeyRole(member.role),
    });
    member.apiKeyId = createdKey.apiKey.id;
    await this.teamRepo.save(member);
    return { loginKey: createdKey.rawKey, member: this.sanitize(member) };
  }

  async update(id: string, dto: UpdateTeamMemberDto): Promise<Omit<CrmTeamMember, 'passwordHash'> & { hasPassword: boolean }> {
    const member = await this.teamRepo.findOne({ where: { id } });
    if (!member) throw new NotFoundException('Team member not found');
    const { password, ...rest } = dto;
    Object.assign(member, rest);
    if (password && password.trim()) {
      member.passwordHash = this.hashPassword(password.trim());
    }
    if (dto.role && !dto.permissions) {
      member.permissions = ROLE_DEFAULT_PERMISSIONS[dto.role] || member.permissions;
    }
    if (dto.role && !dto.allowedPages) {
      member.allowedPages = ROLE_DEFAULT_PAGES[dto.role] || member.allowedPages;
    }
    if (member.apiKeyId && this.authService && dto.role) {
      await this.authService.update(member.apiKeyId, { role: this.mapToApiKeyRole(member.role) }).catch(() => undefined);
    }
    const saved = await this.teamRepo.save(member);
    return this.sanitize(saved);
  }

  async loginWithEmailPassword(
    email: string,
    password: string,
  ): Promise<{ apiKey: ApiKey; member: Omit<CrmTeamMember, 'passwordHash'> & { hasPassword: boolean } }> {
    const cleanEmail = (email || '').toLowerCase().trim();
    const cleanPassword = (password || '').trim();
    if (!cleanEmail || !cleanPassword) {
      throw new UnauthorizedException('Email and password are required');
    }
    const member = await this.teamRepo.findOne({ where: { email: cleanEmail } });
    if (!member || !member.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!this.verifyPassword(cleanPassword, member.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!this.authService) {
      throw new BadRequestException('AuthService is unavailable');
    }

    let apiKey: ApiKey | null = null;
    if (member.apiKeyId) {
      apiKey = await this.authService.findOne(member.apiKeyId).catch(() => null);
    }
    if (!apiKey || !apiKey.isActive) {
      const created = await this.authService.createApiKey({
        name: `CRM: ${member.name} (${member.email})`,
        role: this.mapToApiKeyRole(member.role),
      });
      apiKey = created.apiKey;
      member.apiKeyId = apiKey.id;
      await this.teamRepo.save(member);
    }

    return { apiKey, member: this.sanitize(member) };
  }

  async getMyProfile(apiKey: ApiKey) {
    const member = await this.teamRepo.findOne({ where: { apiKeyId: apiKey.id } });
    if (member) {
      return {
        ...this.sanitize(member),
        allowedPages: member.allowedPages?.length ? member.allowedPages : ROLE_DEFAULT_PAGES[member.role] || [],
        isMasterKey: false,
      };
    }
    return {
      id: `key:${apiKey.id}`,
      name: apiKey.name || 'Administrator',
      email: 'admin@onetravels.local',
      phone: null,
      role: apiKey.role === ApiKeyRole.ADMIN ? ('super_admin' as CrmRole) : ('operations' as CrmRole),
      department: 'Management',
      avatarUrl: null,
      allowedPages: apiKey.role === ApiKeyRole.ADMIN ? ['*'] : ['crmDashboard', 'crmInbox', 'crmContacts', 'crmBookings'],
      isActive: true,
      hasPassword: false,
      isMasterKey: true,
    };
  }

  async updateMyProfile(apiKey: ApiKey, dto: UpdateMyProfileDto) {
    let member = await this.teamRepo.findOne({ where: { apiKeyId: apiKey.id } });
    if (!member) {
      // Create a linked profile row for this Master/API key so name & avatar persist
      member = this.teamRepo.create({
        name: dto.name?.trim() || apiKey.name || 'Administrator',
        email: dto.email?.trim().toLowerCase() || `admin-${apiKey.id.slice(0, 8)}@onetravels.local`,
        role: apiKey.role === ApiKeyRole.ADMIN ? 'super_admin' : 'operations',
        permissions: ['*'],
        allowedPages: ['*'],
        apiKeyId: apiKey.id,
        isActive: true,
      });
    }
    if (dto.name !== undefined && dto.name.trim()) member.name = dto.name.trim();
    if (dto.email !== undefined && dto.email.trim()) {
      const cleanEmail = dto.email.trim().toLowerCase();
      const existing = await this.teamRepo.findOne({ where: { email: cleanEmail } });
      if (existing && existing.id !== member.id) {
        throw new BadRequestException('Email is already registered with another account');
      }
      member.email = cleanEmail;
    }
    if (dto.phone !== undefined) member.phone = dto.phone?.trim() || null;
    if (dto.avatarUrl !== undefined) member.avatarUrl = dto.avatarUrl || null;

    if (dto.newPassword?.trim()) {
      if (member.passwordHash && !this.verifyPassword(dto.currentPassword || '', member.passwordHash)) {
        throw new BadRequestException('Current password is incorrect');
      }
      member.passwordHash = this.hashPassword(dto.newPassword.trim());
    }
    const saved = await this.teamRepo.save(member);
    return {
      ...this.sanitize(saved),
      allowedPages: saved.allowedPages?.length ? saved.allowedPages : ROLE_DEFAULT_PAGES[saved.role] || [],
      isMasterKey: false,
    };
  }

  async delete(id: string): Promise<void> {
    const member = await this.teamRepo.findOne({ where: { id } });
    if (!member) throw new NotFoundException('Team member not found');
    if (member.role === 'super_admin') {
      throw new BadRequestException('Super Admin account cannot be deleted');
    }
    await this.teamRepo.delete({ id });
  }
}
