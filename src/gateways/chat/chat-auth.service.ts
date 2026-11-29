import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

const PERMISSIONS_VALIDATION_PATH = '/api/internal/security/permissions-validation';
const INTERNAL_KEY_HEADER = 'X-Internal-Key';
const REQUEST_TIMEOUT_MS = 5000;

type PermissionValidationResponse = {
  allowed: boolean;
  userId: number | null;
};

// Valida el JWT de una conexión WebSocket contra el ms de seguridad.
// Reutiliza el mismo endpoint de permisos con una ruta que todo aficionado autenticado puede consultar.
@Injectable()
export class ChatAuthService {
  private readonly logger = new Logger(ChatAuthService.name);

  constructor(private readonly configService: ConfigService) {}

  async validateToken(token: string): Promise<number> {
    const securityUrl = this.configService.get<string>('MS_SECURITY');
    const internalKey = this.configService.get<string>('INTERNAL_SERVICE_KEY');
    if (!securityUrl || !internalKey) {
      this.logger.error('MS_SECURITY o INTERNAL_SERVICE_KEY no están configuradas');
      throw new ServiceUnavailableException('El servicio de seguridad no está configurado');
    }

    const url = this.configService.get<string>('CHAT_AUTH_VALIDATION_URL') ?? '/api/fans/me';
    const method = this.configService.get<string>('CHAT_AUTH_VALIDATION_METHOD') ?? 'GET';

    try {
      const { data } = await axios.post<PermissionValidationResponse>(
        `${securityUrl}${PERMISSIONS_VALIDATION_PATH}`,
        { url, method },
        {
          headers: { Authorization: `Bearer ${token}`, [INTERNAL_KEY_HEADER]: internalKey },
          timeout: REQUEST_TIMEOUT_MS,
        },
      );
      if (!data.allowed || !data.userId) {
        throw new UnauthorizedException('No tienes permiso para conectarte al chat');
      }
      return data.userId;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 401) {
        throw new UnauthorizedException('Tu sesión no es válida o expiró');
      }
      this.logger.error(`No se pudo validar la conexión WebSocket: ${(error as Error).message}`);
      throw new ServiceUnavailableException('No se pudo contactar al servicio de seguridad');
    }
  }
}
