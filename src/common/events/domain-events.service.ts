import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';

export type DomainEventListener = (payload: unknown) => void;

// Bus interno de eventos: los servicios de negocio publican y el gateway de chat reacciona.
// Evita que los módulos de dominio dependan directamente del gateway.
@Injectable()
export class DomainEventsService {
  private readonly emitter = new EventEmitter();

  constructor() {
    // Varios gateways/servicios pueden escuchar el mismo evento
    this.emitter.setMaxListeners(50);
  }

  emit(event: string, payload: unknown): void {
    this.emitter.emit(event, payload);
  }

  on(event: string, listener: DomainEventListener): () => void {
    this.emitter.on(event, listener);
    return () => this.emitter.off(event, listener);
  }
}
