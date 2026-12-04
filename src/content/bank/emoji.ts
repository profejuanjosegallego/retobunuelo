import { mcq, text } from './helpers';

const SRC = 'Títulos oficiales de películas y canciones';
const e = (emoji: string) => ({ emoji });

export const EMOJI = [
  ...mcq('emoji', 'emo', SRC, [
    ['f', '¿Qué película es?', 'Frozen', 'Enredados', 'La Bella y la Bestia', 'Moana', 'Una reina de hielo, una princesa y un muñeco de nieve.', 'n', e('❄️👸⛄')],
    ['f', '¿Qué película es?', 'Buscando a Nemo', 'Tiburón', 'La Sirenita', 'Luca', 'Un pez payaso perdido… y su papá buscándolo.', 'n', e('🤡🐟🔍')],
    ['f', '¿Qué película es?', 'Kung Fu Panda', 'Red', 'Madagascar', 'Bolt', 'Po, el panda guerrero dragón.', 'n', e('🐼🥋')],
    ['f', '¿Qué película es?', 'Rudolph, el reno de la nariz roja', 'El Grinch', 'Elf', 'El expreso polar', 'Papá Noel, un reno y una nariz roja brillante.', 'n', e('🎅🦌🔴👃')],
    ['m', '¿Qué película es?', 'Charlie y la fábrica de chocolate', 'Matilda', 'Ratatouille', 'Mary Poppins', 'Chocolate, fábrica y un sombrero de copa.', 't', e('🍫🏭🎩')],
    ['m', '¿Qué película es?', 'Coco', 'Encanto', 'Luca', 'Soul', 'Música, calaveras y Día de Muertos en México.', 't', e('💀🎸👦🇲🇽')],
    ['m', '¿Qué película es?', 'El Señor de los Anillos', 'Las Crónicas de Narnia', 'Juego de Tronos', 'Harry Potter', 'Un anillo, un volcán y un elfo.', 't', e('💍🌋🧝')],
    ['m', '¿Qué álbum de Bad Bunny es?', 'Un verano sin ti', 'Despacito', 'Tusa', 'Provenza', 'Sol, playa… y sin ti.', 'j', e('☀️🏖️🚫👤')],
    ['m', '¿Qué canción de "KPop Demon Hunters" es?', 'Soda Pop', 'Golden', 'Takedown', 'Dynamite', 'Una gaseosa que explota.', 'j', e('🥤💥')],
    ['m', '¿Qué canción es?', 'Golden', 'Soda Pop', 'Butter', 'APT.', 'Brillante como una medalla de oro.', 'j', e('🥇✨🎤')],
    ['m', '¿Qué canción de BTS es?', 'Butter', 'Dynamite', 'Golden', 'Permission to Dance', 'Suave como la mantequilla.', 'j', e('🧈🕺')],
    ['m', '¿Qué película es?', 'La princesa y el sapo', 'Shrek', 'Enredados', 'La Cenicienta', 'Una princesa, un sapo y un beso en Nueva Orleans.', 't', e('👸🐸💋🎺')],
    ['m', '¿Qué película es?', 'Moana', 'Lilo y Stitch', 'Luca', 'La Sirenita', 'Una joven navegante, el océano y una flor en el pelo.', 'n', e('🌊🛶👧🌺')],
    ['d', '¿Qué película es?', 'Cómo entrenar a tu dragón', 'Mulán', 'Raya y el último dragón', 'Shrek', 'Un vikingo joven y un dragón negro amigo.', 't', e('🐉🛠️👦⚔️')],
    ['d', '¿Qué película es?', 'La dama y el vagabundo', '101 dálmatas', 'Bolt', 'Oliver y su pandilla', 'Dos perritos y un plato de espaguetis.', 'a', e('🍝🐶❤️🐶')],
  ]),
  ...text('emoji', 'emt', SRC, [
    ['f', 'Escribe la película', ['El Rey León', 'Rey Leon', 'The Lion King'], 'Simba, el futuro rey de la sabana.', 'n', e('🦁👑')],
    ['f', 'Escribe la película', ['Titanic'], 'Un barco, un iceberg y un corazón roto.', 't', e('🚢🧊💔')],
    ['f', 'Escribe la película', ['Up', 'Up una aventura de altura'], 'Una casa voladora con globos y un abuelo aventurero.', 'n', e('🏠🎈🎈👴')],
    ['f', 'Escribe la película', ['Shrek'], 'Un ogro verde que ama las capas… como las cebollas.', 'n', e('🧅🟢👹')],
    ['f', 'Escribe la saga', ['Harry Potter'], 'Rayo en la frente, gafas y varita.', 't', e('⚡👓🧙‍♂️')],
    ['f', 'Escribe el superhéroe', ['Spider-Man', 'Spiderman', 'Hombre Araña', 'El Hombre Araña'], 'Una araña, un muchacho y la ciudad.', 'n', e('🕷️🧑🏙️')],
    ['f', 'Escribe el superhéroe', ['Batman'], 'Un murciélago que protege la ciudad de noche.', 'n', e('🦇🦸‍♂️🌃')],
    ['m', 'Escribe la película', ['Jurassic Park', 'Parque Jurásico'], 'Dinosaurios vivos en una isla.', 't', e('🦖🏝️🚙')],
    ['m', 'Escribe la película', ['Ratatouille', 'Ratatui'], 'Una rata chef en París.', 't', e('🐀👨‍🍳🇫🇷')],
    ['m', 'Escribe la película', ['Mi pobre angelito', 'Solo en casa', 'Home Alone'], 'Navidad, una casa y un niño solo.', 't', e('🎄🏠👦😱')],
    ['d', 'Escribe la película', ['Cazafantasmas', 'Los Cazafantasmas', 'Ghostbusters'], 'Prohibidos los fantasmas.', 'a', e('👻🚫👨‍🔬')],
    ['d', 'Escribe la película', ['Matrix', 'The Matrix'], 'Pastilla roja o azul, y gafas oscuras.', 'a', e('🔴💊🔵💊🕶️')],
    ['d', 'Escribe la película', ['E.T.', 'ET', 'E.T. el extraterrestre', 'ET el extraterrestre'], 'Un extraterrestre quiere llamar a casa.', 'a', e('👽📞🏠')],
  ]),
];
