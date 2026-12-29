export enum AbsenceType {
  FERIAS = 'FERIAS',
  AFASTAMENTO = 'AFASTAMENTO',
  ATESTADO = 'ATESTADO',
  FOLGA_BANCO = 'FOLGA_BANCO',
  DAY_OFF_ANIVERSARIO = 'DAY_OFF_ANIVERSARIO',
}

export const ABSENCE_TYPE_LABELS: Record<AbsenceType, string> = {
  [AbsenceType.FERIAS]: 'Férias',
  [AbsenceType.AFASTAMENTO]: 'Afastamento',
  [AbsenceType.ATESTADO]: 'Atestado',
  [AbsenceType.FOLGA_BANCO]: 'Folga Banco',
  [AbsenceType.DAY_OFF_ANIVERSARIO]: 'Day off Aniversário',
};
