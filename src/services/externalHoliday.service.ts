import { IBrasilApiHoliday } from '../interfaces';
import { httpClient } from './http.service';

export const externalHolidayService = {
  /**
   * Busca feriados nacionais oficiais do Brasil via BrasilAPI usando Axios.
   */
  async fetchNationalHolidays(year: number): Promise<IBrasilApiHoliday[]> {
    const { data } = await httpClient.get<IBrasilApiHoliday[]>(
      `https://brasilapi.com.br/api/feriados/v1/${year}`
    );
    return Array.isArray(data) ? data : [];
  },
};
