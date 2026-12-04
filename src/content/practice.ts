// Banco de práctica: preguntas distintas a las del banco principal, nunca usadas en partidas reales.
// Puede ir en la build pública porque no compromete la partida.
import type { BankQuestion } from '../game/types';
import { mcq } from './bank/helpers';

export const PRACTICE: BankQuestion[] = mcq('general', 'pra', 'Práctica', [
  ['f', '¿Cuántas ruedas tiene una bicicleta?', 'Dos', 'Tres', 'Una', 'Cuatro', 'Bi significa dos.', 'n'],
  ['f', '¿Qué animal dice "muuu"?', 'La vaca', 'El perro', 'El gato', 'La oveja', 'La vaca muge.', 'n'],
  ['f', '¿De qué color es el cielo en un día despejado?', 'Azul', 'Verde', 'Rojo', 'Morado', 'La luz azul se dispersa más en la atmósfera.', 'n'],
  ['f', '¿Cuántos dedos hay en una mano?', 'Cinco', 'Cuatro', 'Seis', 'Diez', 'Cinco en cada mano.', 'n'],
  ['f', '¿Qué fruta es amarilla y alargada?', 'El banano', 'La fresa', 'La uva', 'La manzana', 'También se le dice guineo o cambur.', 'n'],
  ['f', '¿Qué estación del año asociamos con la nieve en el hemisferio norte?', 'Invierno', 'Verano', 'Primavera', 'Otoño', 'La Navidad en Europa suele ser con nieve.', 'n'],
  ['f', '¿Cuántos días tiene diciembre?', '31', '30', '28', '29', 'Diciembre tiene 31 días.', 'n'],
  ['f', '¿Qué se pone en lo alto del árbol de Navidad?', 'Una estrella', 'Una media', 'Un regalo', 'Un zapato', 'Recuerda la estrella de Belén.', 'n'],
  ['m', '¿Cuánto es 7 × 8?', '56', '54', '64', '48', 'Siete por ocho, cincuenta y seis.', 'n'],
  ['m', '¿Cuál es el planeta con anillos más famosos?', 'Saturno', 'Marte', 'Venus', 'Mercurio', 'Sus anillos son de hielo y roca.'],
  ['m', '¿Qué instrumento tiene seis cuerdas y suena en muchas parrandas?', 'La guitarra', 'La flauta', 'El tambor', 'La armónica', 'Las parrandas no son parrandas sin guitarra.'],
  ['m', '¿Qué número sigue? 5, 10, 15, 20, …', '25', '30', '22', '35', 'Se suma 5.'],
  ['m', '¿Qué ave no puede volar?', 'El pingüino', 'La paloma', 'El colibrí', 'El loro', 'Los pingüinos nadan en lugar de volar.'],
  ['m', '¿Cuál es el animal terrestre más rápido?', 'El guepardo', 'El león', 'El caballo', 'El avestruz', 'Puede superar los 100 km/h en carreras cortas.'],
  ['m', '¿En qué continente está Colombia?', 'América', 'Europa', 'Asia', 'África', 'Está en el noroccidente de Sudamérica.'],
  ['m', '¿Cuántos segundos tiene un minuto?', '60', '100', '30', '50', 'Un minuto son 60 segundos.', 'n'],
  ['d', '¿Qué número sigue? 3, 6, 12, 24, …', '48', '36', '30', '42', 'Cada número se duplica.'],
  ['d', '¿Cuál es el océano que baña la costa oeste de Colombia?', 'Pacífico', 'Atlántico', 'Índico', 'Ártico', 'Por el norte está el mar Caribe.'],
  ['d', '¿Cuántos lados tiene un octágono?', 'Ocho', 'Seis', 'Diez', 'Doce', 'Como las señales de PARE.'],
  ['d', '¿Qué gas usan los globos que flotan solos?', 'Helio', 'Oxígeno', 'Nitrógeno', 'Vapor', 'El helio es más liviano que el aire.'],
]).map((q) => ({ ...q, pool: 'practice' as const }));
