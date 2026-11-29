// Datos públicos de un aficionado para búsqueda, amigos y conversaciones.
export class FanPublicDto {
  id!: number;
  displayName!: string;
  city!: string | null;
  online!: boolean;
  lastSeenAt!: string | null;
}

// Resultado de búsqueda con el estado de la relación con el aficionado actual.
export class FanSearchResultDto extends FanPublicDto {
  isFriend!: boolean;
  friendRequestPending!: boolean;
}
