import axios from 'axios';

export const httpClient = axios.create({
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

httpClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const msg =
      error?.response?.data?.message ||
      error?.message ||
      'Erro de comunicação com o serviço externo.';
    return Promise.reject(new Error(msg));
  }
);
