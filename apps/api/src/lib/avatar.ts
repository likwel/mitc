/** Adresse publique d'une photo : une clé aléatoire, qu'on ne peut ni deviner ni énumérer. */
export const avatarUrl = (key: string | null) => (key ? `/api/avatars/${key}` : null);
