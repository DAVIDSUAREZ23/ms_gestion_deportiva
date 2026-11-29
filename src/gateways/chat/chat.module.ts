import { Module } from '@nestjs/common';
import { ConversationsModule } from '../../conversations/conversations.module';
import { FansModule } from '../../fans/fans.module';
import { FriendRequestsModule } from '../../friend-requests/friend-requests.module';
import { PresenceModule } from '../../presence/presence.module';
import { ChatAuthService } from './chat-auth.service';
import { ChatGateway } from './chat.gateway';

@Module({
  imports: [FansModule, PresenceModule, FriendRequestsModule, ConversationsModule],
  providers: [ChatAuthService, ChatGateway],
})
export class ChatModule {}
