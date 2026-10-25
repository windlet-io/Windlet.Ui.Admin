export const BRAND = 'Windlet admin';

export const APP_VERSION: string = (import.meta.env.VITE_APP_VERSION ?? '').toString().slice(0, 40);

export const HANKO_API_URL: string = (import.meta.env.VITE_HANKO_API_URL ?? '').toString();

export const SHOW_BETA_BAR = true;
