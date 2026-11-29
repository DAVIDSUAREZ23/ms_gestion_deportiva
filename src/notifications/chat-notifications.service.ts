import { Injectable } from '@nestjs/common';
import { NotificationsClient } from './notifications.client';

const NOTIFICATION_COOLDOWN_MS = 5 * 60 * 1000;
const PREVIEW_MAX_LENGTH = 120;

type NewMessageNotification = {
  recipientEmail: string;
  recipientFanId: number;
  senderName: string;
  content: string;
  conversationId: number;
  // true cuando el receptor todavía debe aceptar la solicitud de mensaje
  isRequest: boolean;
};

// Decide cuándo avisar por correo un mensaje de chat. El envío real lo hace ms_notificaciones.
@Injectable()
export class ChatNotificationsService {
  private readonly lastNotificationAt = new Map<number, number>();

  constructor(private readonly notificationsClient: NotificationsClient) {}

  notifyNewMessage(input: NewMessageNotification): void {
    const now = Date.now();
    const lastSentAt = this.lastNotificationAt.get(input.recipientFanId);
    if (lastSentAt !== undefined && now - lastSentAt < NOTIFICATION_COOLDOWN_MS) {
      return;
    }
    this.lastNotificationAt.set(input.recipientFanId, now);

    // Una solicitud no incluye el contenido: el receptor aún no autorizó la conversación
    const subject = input.isRequest
      ? `Nueva solicitud de mensaje de ${input.senderName}`
      : `Nuevo mensaje de ${input.senderName}`;
    const message = input.isRequest
      ? `${input.senderName} quiere conversar contigo en la plataforma.`
      : `${input.senderName} te envió un mensaje en la plataforma.`;
    const details = input.isRequest
      ? ['Abre la sección de solicitudes del chat para aceptar o rechazar.']
      : [
          input.content.length > PREVIEW_MAX_LENGTH
            ? `${input.content.slice(0, PREVIEW_MAX_LENGTH)}…`
            : input.content,
          `Conversación #${input.conversationId}. Ingresa al chat para responder.`,
        ];

    // No se espera la respuesta: un fallo del correo nunca debe romper el envío del mensaje.
    void this.notificationsClient.sendChatNotification({
      recipients: [input.recipientEmail],
      subject,
      message,
      details,
    });
  }
}
