import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiSettings } from './entities/ai-settings.entity';
import { AiPersonality } from './entities/ai-personality.entity';
import { ContactAiSettings } from './entities/contact-ai-settings.entity';
import { AiConversation } from './entities/ai-conversation.entity';
import { AiConversationMessage } from './entities/ai-conversation-message.entity';
import { KnowledgeBase } from './entities/knowledge-base.entity';
import { AiReplyLog } from './entities/ai-reply-log.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import { Session } from '../session/entities/session.entity';
import { Message } from '../message/entities/message.entity';
import { LidMapping } from '../../engine/identity/lid-mapping.entity';
import { EventsModule } from '../events/events.module';
import { CrmModule } from '../crm/crm.module';
import { GeminiService } from './services/gemini.service';
import { AiPersonalityService } from './services/ai-personality.service';
import { AiSettingsService } from './services/ai-settings.service';
import { AiConversationService } from './services/ai-conversation.service';
import { KnowledgeBaseService } from './services/knowledge-base.service';
import { AiAutoReplyService } from './services/ai-auto-reply.service';
import { AiController } from './ai.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature(
      [
        AiSettings,
        AiPersonality,
        ContactAiSettings,
        AiConversation,
        AiConversationMessage,
        KnowledgeBase,
        AiReplyLog,
        AiUsageLog,
        Session,
        Message,
        LidMapping,
      ],
      'data',
    ),
    EventsModule,
    forwardRef(() => CrmModule),
  ],
  controllers: [AiController],
  providers: [
    GeminiService,
    AiPersonalityService,
    AiSettingsService,
    AiConversationService,
    KnowledgeBaseService,
    AiAutoReplyService,
  ],
  exports: [
    AiAutoReplyService,
    GeminiService,
    AiSettingsService,
    AiConversationService,
    KnowledgeBaseService,
  ],
})
export class AiModule {}
