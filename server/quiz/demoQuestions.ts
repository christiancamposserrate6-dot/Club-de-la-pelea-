// Preguntas de DEMOSTRACIÓN. Están marcadas como `isDemo` y se muestran con la etiqueta
// "DEMO" en pantalla. No forman parte del banco real: solo permiten probar el flujo
// completo de una partida hasta que se importen paquetes de preguntas verificadas.
import type { Difficulty, QuestionType } from "../../shared/quiz/types";

export interface DemoQuestion {
  slug: string;
  difficulty: Difficulty;
  type: QuestionType;
  prompt: string;
  correctAnswer: string;
  options?: string[];
  explanation?: string;
  source: string;
}

export const DEMO_QUESTIONS: DemoQuestion[] = [
  { slug: "futbol", difficulty: "facil", type: "multiple", prompt: "¿Cuántos jugadores de cada equipo están en el campo al inicio de un partido oficial de fútbol?", correctAnswer: "11", options: ["9", "10", "11", "12"], explanation: "Cada equipo juega con 11 jugadores, incluido el arquero.", source: "Reglas del juego (IFAB), demo" },
  { slug: "futbol", difficulty: "media", type: "multiple", prompt: "¿Qué país ganó la Copa Mundial de la FIFA 2022?", correctAnswer: "Argentina", options: ["Francia", "Argentina", "Brasil", "Croacia"], source: "FIFA World Cup Qatar 2022, demo" },
  { slug: "otros-deportes", difficulty: "facil", type: "multiple", prompt: "¿En qué deporte se juega el torneo de Wimbledon?", correctAnswer: "Tenis", options: ["Tenis", "Golf", "Cricket", "Squash"], source: "Wimbledon Championships, demo" },
  { slug: "otros-deportes", difficulty: "media", type: "multiple", prompt: "¿Cuántos jugadores por equipo tiene en cancha un partido de básquetbol FIBA?", correctAnswer: "5", options: ["4", "5", "6", "7"], source: "Reglamento oficial FIBA, demo" },
  { slug: "cine", difficulty: "facil", type: "multiple", prompt: "¿En qué película aparece la frase «Que la Fuerza te acompañe»?", correctAnswer: "Star Wars", options: ["Star Wars", "Star Trek", "Dune", "Alien"], source: "Star Wars (1977), demo" },
  { slug: "cine", difficulty: "media", type: "multiple", prompt: "¿Quién dirigió la película «Titanic» (1997)?", correctAnswer: "James Cameron", options: ["Steven Spielberg", "James Cameron", "Ridley Scott", "Christopher Nolan"], source: "20th Century Fox, demo" },
  { slug: "series-television", difficulty: "facil", type: "multiple", prompt: "¿Cómo se llama la familia protagonista de «Los Simpsons»?", correctAnswer: "Simpson", options: ["Griffin", "Simpson", "Smith", "Bundy"], source: "The Simpsons (FOX), demo" },
  { slug: "musica-internacional", difficulty: "facil", type: "verdadero_falso", prompt: "El grupo británico The Beatles estaba formado por cuatro integrantes.", correctAnswer: "Verdadero", source: "The Beatles, demo" },
  { slug: "musica-latina", difficulty: "media", type: "multiple", prompt: "¿Quién interpreta la canción «Ojalá que llueva café»?", correctAnswer: "Juan Luis Guerra", options: ["Marc Anthony", "Juan Luis Guerra", "Ricky Martin", "Carlos Vives"], source: "Álbum «Ojalá que llueva café» (1989), demo" },
  { slug: "cultura-general", difficulty: "facil", type: "multiple", prompt: "¿Cuántas horas tiene un día?", correctAnswer: "24", options: ["12", "20", "24", "36"], source: "Definición del día, demo" },
  { slug: "historia", difficulty: "facil", type: "multiple", prompt: "¿En qué año llegó el hombre a la Luna por primera vez?", correctAnswer: "1969", options: ["1959", "1965", "1969", "1972"], explanation: "La misión Apolo 11 alunizó el 20 de julio de 1969.", source: "NASA, demo" },
  { slug: "historia", difficulty: "media", type: "multiple", prompt: "¿Quién fue el primer presidente de los Estados Unidos?", correctAnswer: "George Washington", options: ["Thomas Jefferson", "George Washington", "Abraham Lincoln", "John Adams"], source: "Archivos nacionales de EE. UU., demo" },
  { slug: "geografia", difficulty: "facil", type: "multiple", prompt: "¿Cuál es la capital de Francia?", correctAnswer: "París", options: ["Lyon", "París", "Marsella", "Niza"], source: "Encyclopaedia Britannica, demo" },
  { slug: "geografia", difficulty: "media", type: "multiple", prompt: "¿Cuál es el río más largo de América del Sur?", correctAnswer: "Amazonas", options: ["Orinoco", "Paraná", "Amazonas", "Magdalena"], source: "Encyclopaedia Britannica, demo" },
  { slug: "ciencia", difficulty: "facil", type: "multiple", prompt: "¿Cuál es el planeta más cercano al Sol?", correctAnswer: "Mercurio", options: ["Venus", "Mercurio", "Marte", "Tierra"], source: "NASA Solar System Exploration, demo" },
  { slug: "ciencia", difficulty: "media", type: "multiple", prompt: "¿Qué gas absorben las plantas durante la fotosíntesis?", correctAnswer: "Dióxido de carbono", options: ["Oxígeno", "Dióxido de carbono", "Nitrógeno", "Hidrógeno"], source: "Encyclopaedia Britannica, demo" },
  { slug: "tecnologia", difficulty: "facil", type: "verdadero_falso", prompt: "«HTTP» significa «HyperText Transfer Protocol».", correctAnswer: "Verdadero", source: "IETF RFC 2616, demo" },
  { slug: "tecnologia", difficulty: "media", type: "multiple", prompt: "¿Qué empresa desarrolló el sistema operativo Android originalmente?", correctAnswer: "Android Inc.", options: ["Google", "Android Inc.", "Samsung", "Apple"], explanation: "Android Inc. fue fundada en 2003 y comprada por Google en 2005.", source: "Google, demo" },
  { slug: "videojuegos", difficulty: "facil", type: "multiple", prompt: "¿Cuál es el personaje principal de la saga «Super Mario»?", correctAnswer: "Un fontanero", options: ["Un soldado", "Un fontanero", "Un piloto", "Un arqueólogo"], source: "Nintendo, demo" },
  { slug: "anime-animacion", difficulty: "media", type: "multiple", prompt: "¿Quién es el creador del manga «Dragon Ball»?", correctAnswer: "Akira Toriyama", options: ["Eiichiro Oda", "Akira Toriyama", "Masashi Kishimoto", "Tite Kubo"], source: "Shueisha, demo" },
  { slug: "bolivia", difficulty: "facil", type: "multiple", prompt: "¿Cuál es la capital administrativa (sede del gobierno) de Bolivia?", correctAnswer: "La Paz", options: ["Sucre", "La Paz", "Santa Cruz", "Cochabamba"], explanation: "Sucre es la capital constitucional; La Paz es la sede de los poderes ejecutivo y legislativo.", source: "Constitución Política del Estado de Bolivia, demo" },
  { slug: "bolivia", difficulty: "media", type: "multiple", prompt: "¿En qué ciudad boliviana se encuentra el Salar de Uyuni?", correctAnswer: "Potosí", options: ["Potosí", "Oruro", "Tarija", "Chuquisaca"], explanation: "El salar se ubica en el departamento de Potosí.", source: "Gobierno Autónomo Departamental de Potosí, demo" },
  { slug: "gastronomia", difficulty: "facil", type: "multiple", prompt: "¿De qué país es originaria la pizza?", correctAnswer: "Italia", options: ["Francia", "Italia", "Grecia", "España"], source: "UNESCO (pizzaiuolo napolitano), demo" },
  { slug: "animales-naturaleza", difficulty: "facil", type: "multiple", prompt: "¿Cuál es el animal terrestre más grande del mundo?", correctAnswer: "Elefante africano", options: ["Jirafa", "Elefante africano", "Rinoceronte", "Hipopótamo"], source: "WWF, demo" },
  { slug: "automoviles", difficulty: "media", type: "multiple", prompt: "¿Qué marca alemana produce el modelo «911»?", correctAnswer: "Porsche", options: ["BMW", "Audi", "Porsche", "Mercedes-Benz"], source: "Porsche AG, demo" },
  { slug: "literatura-arte", difficulty: "facil", type: "multiple", prompt: "¿Quién escribió «Cien años de soledad»?", correctAnswer: "Gabriel García Márquez", options: ["Jorge Luis Borges", "Gabriel García Márquez", "Pablo Neruda", "Mario Vargas Llosa"], source: "Editorial Sudamericana, demo" },
  { slug: "marcas-publicidad", difficulty: "facil", type: "multiple", prompt: "¿Qué empresa es conocida por el eslogan «Just Do It»?", correctAnswer: "Nike", options: ["Adidas", "Nike", "Puma", "Reebok"], source: "Nike, Inc., demo" },
  { slug: "logica-acertijos", difficulty: "media", type: "multiple", prompt: "Si 5 máquinas fabrican 5 piezas en 5 minutos, ¿cuántos minutos tardan 100 máquinas en fabricar 100 piezas?", correctAnswer: "5", options: ["1", "5", "100", "20"], explanation: "Cada máquina hace 1 pieza cada 5 minutos.", source: "Acertijo clásico, demo" },
  { slug: "redes-internet", difficulty: "facil", type: "multiple", prompt: "¿Qué red social se identifica con el ícono de un ave azul?", correctAnswer: "Twitter", options: ["Facebook", "Instagram", "Twitter", "LinkedIn"], source: "Twitter, Inc., demo" },
  { slug: "mitologia", difficulty: "media", type: "multiple", prompt: "En la mitología griega, ¿quién es el dios del mar?", correctAnswer: "Poseidón", options: ["Zeus", "Hades", "Poseidón", "Apolo"], source: "Encyclopaedia Britannica, demo" },
  { slug: "conocimientos-variados", difficulty: "facil", type: "verdadero_falso", prompt: "Un triángulo tiene tres lados.", correctAnswer: "Verdadero", source: "Geometría elemental, demo" },
  { slug: "conocimientos-variados", difficulty: "media", type: "abierta", prompt: "¿Cuántos continentes existen según el modelo más usado en Latinoamérica?", correctAnswer: "5", explanation: "América, Europa, Asia, África y Oceanía.", source: "Modelo de 5 continentes, demo" },
];
