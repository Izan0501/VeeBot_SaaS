// Datos de muestra de la landing (del prototipo). Los candidatos del hero los usan la pantalla del teléfono y las
// hojas de CV. Nombres y puestos no se traducen.
export const SAMPLE_CANDIDATES = [
  { name: 'Sofia Rodriguez', role: 'Senior Full Stack Dev', score: 98, file: 'cv_sofia_rodriguez.pdf', size: '1.24 MB' },
  { name: 'María González', role: 'Senior Frontend Engineer', score: 91, file: 'cv_maria_gonzalez.pdf', size: '0.86 MB' },
  { name: 'Carlos Reyes', role: 'Full Stack Developer', score: 84, file: 'cv_carlos_reyes.pdf', size: '1.02 MB' },
] as const;

export type Band = 'hi' | 'mid' | 'lo';

/**
 * Los seis candidatos del prototipo: filas de la exportación (sección Data) y del dashboard de la Mac (M3).
 * `skills` es la columna de la hoja; `tags`, las habilidades completas. El estado se traduce por banda.
 */
export const EXPORT_ROWS: { id: string; name: string; role: string; score: number; date: string; skills: string; tags: string[]; band: Band }[] = [
  { id: '1', name: 'Sofia Rodriguez', role: 'Senior Full Stack Dev', score: 98, date: '02/11 09:14', skills: 'React | Node.js', tags: ['React', 'Node.js', 'AWS', 'TypeScript'], band: 'hi' },
  { id: '2', name: 'María González', role: 'Senior Frontend Engineer', score: 91, date: '02/11 09:14', skills: 'React | TypeScript', tags: ['React', 'TypeScript', 'Three.js', 'GraphQL'], band: 'hi' },
  { id: '3', name: 'Carlos Reyes', role: 'Full Stack Developer', score: 84, date: '02/11 09:13', skills: 'Node.js | React', tags: ['Node.js', 'React', 'AWS', 'Docker'], band: 'hi' },
  { id: '4', name: 'Ana Beltrán', role: 'Data Analyst', score: 72, date: '30/10 16:42', skills: 'SQL | Python', tags: ['SQL', 'Python', 'React'], band: 'mid' },
  { id: '5', name: 'Diego Ferrer', role: 'QA Automation Engineer', score: 61, date: '30/10 16:40', skills: 'Python | Docker', tags: ['Python', 'Docker'], band: 'mid' },
  { id: '6', name: 'Lucía Prieto', role: 'Product Designer', score: 38, date: '28/10 11:05', skills: 'Figma', tags: ['Figma'], band: 'lo' },
];

/** Los dos candidatos que enfrenta el comparador (María y Carlos de la tabla de Data). El ganador es el primero. */
export const COMPARE_PAIR = [EXPORT_ROWS[1], EXPORT_ROWS[2]] as const;
