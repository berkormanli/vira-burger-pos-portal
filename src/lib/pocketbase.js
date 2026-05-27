import PocketBase from 'pocketbase';

export const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL || 'https://pocketbase.pulsarsoftwares.com');

// Optional: you can export auth state or other helpers here if needed.
