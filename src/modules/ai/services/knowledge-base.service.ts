import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeBase } from '../entities/knowledge-base.entity';
import { createLogger } from '../../../common/services/logger.service';

@Injectable()
export class KnowledgeBaseService {
  private readonly logger = createLogger('KnowledgeBaseService');

  constructor(
    @InjectRepository(KnowledgeBase, 'data')
    private readonly kbRepo: Repository<KnowledgeBase>,
  ) {}

  async list(sessionId?: string): Promise<KnowledgeBase[]> {
    const qb = this.kbRepo.createQueryBuilder('kb');
    if (sessionId) {
      qb.where('kb.sessionId = :sessionId OR kb.sessionId IS NULL', { sessionId });
    }
    qb.orderBy('kb.createdAt', 'DESC');
    return qb.getMany();
  }

  async getActiveKnowledgeContext(sessionId?: string): Promise<string> {
    const qb = this.kbRepo.createQueryBuilder('kb').where('kb.isActive = :active', { active: true });
    if (sessionId) {
      qb.andWhere('(kb.sessionId = :sessionId OR kb.sessionId IS NULL)', { sessionId });
    }
    const articles = await qb.getMany();
    if (articles.length === 0) return '';

    const lines: string[] = ['VERIFIED BUSINESS KNOWLEDGE BASE & FAQS:'];
    for (const art of articles) {
      lines.push(`\n[${art.category.toUpperCase()}] ${art.title}`);
      lines.push(art.content.trim());
    }
    lines.push('\nRULE: Use the verified business knowledge above when answering inquiries. Do not contradict it.');
    return lines.join('\n');
  }

  async create(data: Partial<KnowledgeBase>): Promise<KnowledgeBase> {
    const item = this.kbRepo.create(data);
    return this.kbRepo.save(item);
  }

  async update(id: string, data: Partial<KnowledgeBase>): Promise<KnowledgeBase> {
    const item = await this.kbRepo.findOne({ where: { id } });
    if (!item) {
      throw new Error(`Knowledge base article ${id} not found`);
    }
    Object.assign(item, data);
    return this.kbRepo.save(item);
  }

  async delete(id: string): Promise<void> {
    await this.kbRepo.delete({ id });
  }
}
