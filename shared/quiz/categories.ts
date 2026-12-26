// Las 25 categorías base de EL CLUB DE LA PELEA.
export interface SeedCategory {
  slug: string;
  name: string;
  color: string;
}

export const BASE_CATEGORIES: SeedCategory[] = [
  { slug: "futbol", name: "Fútbol", color: "#E63946" },
  { slug: "otros-deportes", name: "Otros deportes", color: "#F4A261" },
  { slug: "cine", name: "Cine", color: "#C8102E" },
  { slug: "series-television", name: "Series y televisión", color: "#9D0208" },
  { slug: "musica-internacional", name: "Música internacional", color: "#E85D04" },
  { slug: "musica-latina", name: "Música latina", color: "#DC2F02" },
  { slug: "cultura-general", name: "Cultura general", color: "#FFBA08" },
  { slug: "historia", name: "Historia", color: "#A4161A" },
  { slug: "geografia", name: "Geografía", color: "#D62828" },
  { slug: "ciencia", name: "Ciencia", color: "#06D6A0" },
  { slug: "tecnologia", name: "Tecnología", color: "#4EA8DE" },
  { slug: "videojuegos", name: "Videojuegos", color: "#7B2CBF" },
  { slug: "anime-animacion", name: "Anime y animación", color: "#FF70A6" },
  { slug: "farandula", name: "Farándula", color: "#FF006E" },
  { slug: "celebridades", name: "Celebridades", color: "#F15BB5" },
  { slug: "bolivia", name: "Bolivia", color: "#FCA311" },
  { slug: "gastronomia", name: "Gastronomía", color: "#FF9505" },
  { slug: "animales-naturaleza", name: "Animales y naturaleza", color: "#80B918" },
  { slug: "automoviles", name: "Automóviles", color: "#6C757D" },
  { slug: "literatura-arte", name: "Literatura y arte", color: "#B5838D" },
  { slug: "marcas-publicidad", name: "Marcas y publicidad", color: "#FFB703" },
  { slug: "logica-acertijos", name: "Lógica y acertijos", color: "#00B4D8" },
  { slug: "redes-internet", name: "Redes sociales e internet", color: "#3A86FF" },
  { slug: "mitologia", name: "Mitología", color: "#E9C46A" },
  { slug: "conocimientos-variados", name: "Conocimientos variados", color: "#D4A017" },
];
