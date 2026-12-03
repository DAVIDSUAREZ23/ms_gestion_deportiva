import { Fan } from '../../fans/entities/fan.entity';
import { Person } from '../../persons/entities/person.entity';
import { Player } from '../../players/entities/player.entity';

// Campos que pertenecen a la persona (clase padre) y no al perfil hijo
const PERSON_FIELDS = ['userId', 'documentNumber', 'firstName', 'lastName', 'birthDate', 'email', 'phone'] as const;

type Fields = Record<string, unknown>;

// Separa los datos planos de una prueba entre la persona y el perfil hijo (herencia Persona → Hincha / Jugador)
function split(fields: Fields): { person: Person; own: Fields } {
  const own: Fields = { ...fields };
  const personData: Fields = {};
  for (const key of PERSON_FIELDS) {
    if (key in own) {
      personData[key] = own[key];
      delete own[key];
    }
  }
  const base = (own.person as Person | undefined) ?? Object.assign(new Person(), { id: Number(own.id ?? 1) + 1000, lastName: '' });
  delete own.person;
  return { person: Object.assign(new Person(), base, personData), own };
}

export function playerWith(fields: Fields): Player {
  const { person, own } = split(fields);
  return Object.assign(new Player(), own, { person });
}

export function fanWith(fields: Fields): Fan {
  const { person, own } = split(fields);
  return Object.assign(new Fan(), own, { person });
}
