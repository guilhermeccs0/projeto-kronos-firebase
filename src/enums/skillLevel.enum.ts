export enum SkillLevel {
  NIVEL_1 = 1,
  NIVEL_2 = 2,
  NIVEL_3 = 3,
}

export const SKILL_LEVEL_META: Record<
  SkillLevel,
  { label: string; shortLabel: string; description: string }
> = {
  [SkillLevel.NIVEL_1]: {
    label: 'Nível 1',
    shortLabel: 'N1',
    description: 'Não pode ficar sozinho em nenhum horário (sempre acompanhado).',
  },
  [SkillLevel.NIVEL_2]: {
    label: 'Nível 2',
    shortLabel: 'N2',
    description: 'Pode trabalhar com equipe reduzida e duplas de plantão.',
  },
  [SkillLevel.NIVEL_3]: {
    label: 'Nível 3',
    shortLabel: 'N3',
    description: 'Pode ficar sozinho (priorizado em domingos, abertura 07h e fechamento 19h).',
  },
};
