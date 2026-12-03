import { ForbiddenException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

const PERMISSIONS_VALIDATION_PATH = '/api/internal/security/permissions-validation';
const INTERNAL_KEY_HEADER = 'X-Internal-Key';
const REQUEST_TIMEOUT_MS = 5000;

type PermissionValidationResponse = { allowed: boolean; userId: number | null };

/**
 * Pregunta al ms de seguridad si el dueño de un JWT puede ejecutar "método + URL".
 * Lo usan los canales WebSocket, que no pasan por el SecurityGuard HTTP: cada evento se autoriza
 * con el mismo permiso que tendría su endpoint REST equivalente.
 */
@Injectable()
export class SecurityPermissionsClient {
  private readonly logger = new Logger(SecurityPermissionsClient.name);

  constructor(private readonly configService: ConfigService) {}

  // Devuelve el id del usuario si está autorizado; si no, lanza 401 o 403
  async authorize(token: string, method: string, url: string): Promise<number> {
    const securityUrl = this.configService.get<string>('MS_SECURITY');
    const internalKey = this.configService.get<string>('INTERNAL_SERVICE_KEY');
    if (!securityUrl || !internalKey) {
      this.logger.error('MS_SECURITY o INTERNAL_SERVICE_KEY no están configuradas');
      throw new ServiceUnavailableException('El servicio de seguridad no está configurado');
    }
    let data: PermissionValidationResponse;
    try {
      ({ data } = await axios.post<PermissionValidationResponse>(
        `${securityUrl}${PERMISSIONS_VALIDATION_PATH}`,
        { url, method },
        { headers: { Authorization: `Bearer ${token}`, [INTERNAL_KEY_HEADER]: internalKey }, timeout: REQUEST_TIMEOUT_MS },
      ));
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 401) throw new UnauthorizedException('Tu sesión no es válida o expiró');
      this.logger.error(`No se pudo validar el permiso ${method} ${url}: ${(error as Error).message}`);
      throw new ServiceUnavailableException('No se pudo contactar al servicio de seguridad');
    }
    if (!data.allowed || !data.userId) {
      throw new ForbiddenException('No tienes permiso para realizar esta acción');
    }
    return data.userId;
  }
}
