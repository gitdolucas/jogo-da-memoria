// Dados dos casais: cor, ícone (SVG path desenhado no rodapé da carta) e curiosidade.
export const ANIMALS = [
  {
    id: 'pato',
    nome: 'Pato',
    cor: '#FFD95A',
    curiosidade: 'Os patos conseguem dormir com metade do cérebro acordada!',
    icone: `<path d="M35 8 C20 22 16 40 20 55 C24 48 30 44 35 43 C33 50 34 58 38 62 C40 54 46 48 50 46 C48 34 44 18 35 8 Z" fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round"/><line x1="35" y1="14" x2="30" y2="52" stroke="#111" stroke-width="3"/>`
  },
  {
    id: 'ganso',
    nome: 'Ganso',
    cor: '#AFC6DA',
    curiosidade: 'Os gansos voam em "V" para economizar energia.',
    icone: `<path d="M35 10 L15 45 Q15 58 35 60 Q55 58 55 45 Z" fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round"/><line x1="35" y1="18" x2="35" y2="58" stroke="#111" stroke-width="3"/><line x1="26" y1="30" x2="30" y2="56" stroke="#111" stroke-width="3"/><line x1="44" y1="30" x2="40" y2="56" stroke="#111" stroke-width="3"/>`
  },
  {
    id: 'egua',
    nome: 'Égua',
    cor: '#C99B72',
    curiosidade: 'As éguas conseguem dormir em pé!',
    icone: `<path d="M35 12 C50 12 58 26 58 38 C58 48 52 56 46 58 L43 50 C48 47 51 43 51 38 C51 29 44 19 35 19 C26 19 19 29 19 38 C19 43 22 47 27 50 L24 58 C18 56 12 48 12 38 C12 26 20 12 35 12 Z" fill="none" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/>`
  },
  {
    id: 'cachorro',
    nome: 'Cachorro',
    cor: '#F7B98B',
    curiosidade: 'Os cachorros sentem cheiros 10 mil vezes melhor que a gente!',
    icone: `<path d="M14 26 A7 7 0 0 1 24 20 A7 7 0 0 1 34 26 L36 26 A7 7 0 0 1 46 20 A7 7 0 0 1 56 26 A7 7 0 0 1 50 36 A7 7 0 0 1 56 46 A7 7 0 0 1 46 52 A7 7 0 0 1 36 46 L34 46 A7 7 0 0 1 24 52 A7 7 0 0 1 14 46 A7 7 0 0 1 20 36 A7 7 0 0 1 14 26 Z" transform="rotate(-40 35 36)" fill="none" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/>`
  },
  {
    id: 'jararaca',
    nome: 'Jararaca',
    cor: '#A8D55C',
    curiosidade: 'A jararaca sente o calor das presas mesmo no escuro.',
    icone: `<path d="M35 8 C15 20 12 45 35 62 C58 45 55 20 35 8 Z" fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round"/><line x1="35" y1="12" x2="35" y2="58" stroke="#111" stroke-width="3"/><path d="M22 28 Q35 34 48 28 M20 40 Q35 47 50 40" fill="none" stroke="#111" stroke-width="3"/>`
  },
  {
    id: 'coral',
    nome: 'Cobra-coral',
    cor: '#E8604C',
    curiosidade: 'As listras coloridas da coral avisam: não chegue perto!',
    icone: `<path d="M35 35 c0 -5 7 -5 7 0 c0 8 -14 8 -14 0 c0 -13 21 -13 21 0 c0 18 -28 18 -28 0 c0 -23 35 -23 35 0" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round"/>`
  },
  {
    id: 'armadeira',
    nome: 'Aranha-armadeira',
    cor: '#B79CD8',
    curiosidade: 'A armadeira levanta as patas da frente para se defender.',
    icone: `<circle cx="35" cy="35" r="24" fill="none" stroke="#111" stroke-width="3"/><line x1="35" y1="11" x2="35" y2="59" stroke="#111" stroke-width="3"/><line x1="11" y1="35" x2="59" y2="35" stroke="#111" stroke-width="3"/><line x1="18" y1="18" x2="52" y2="52" stroke="#111" stroke-width="3"/><line x1="52" y1="18" x2="18" y2="52" stroke="#111" stroke-width="3"/><circle cx="35" cy="35" r="12" fill="none" stroke="#111" stroke-width="3"/>`
  },
  {
    id: 'aranha-lobo',
    nome: 'Aranha-lobo',
    cor: '#9FB0BD',
    curiosidade: 'A aranha-lobo não faz teia para caçar: ela corre atrás!',
    icone: `<ellipse cx="35" cy="30" rx="9" ry="12" fill="none" stroke="#111" stroke-width="4"/><path d="M27 24 Q14 18 10 10 M27 32 Q14 32 8 28 M27 40 Q16 46 12 54 M43 24 Q56 18 60 10 M43 32 Q56 32 62 28 M43 40 Q54 46 58 54" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/>`
  },
  {
    id: 'galinha',
    nome: 'Galinha',
    cor: '#C1553B',
    curiosidade: 'As galinhas reconhecem mais de 100 rostos diferentes!',
    icone: `<path d="M35 10 C24 10 15 30 15 42 A20 20 0 0 0 55 42 C55 30 46 10 35 10 Z" fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round"/>`
  }
];

export const HABITATS = {
  fazenda: { nome: '🌳 Fazenda', animais: ['galinha', 'cachorro', 'egua', 'pato'] },
  floresta: { nome: '🐍 Floresta', animais: ['jararaca', 'coral', 'armadeira', 'aranha-lobo'] },
  lago: { nome: '💧 Lago', animais: ['pato', 'ganso'] }
};
