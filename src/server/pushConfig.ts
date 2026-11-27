export function normalizeVapidSubject(rawSubject?: string | null, appUrl?: string | null): string {
  const trimmed = (rawSubject || '').trim();
  if (trimmed) {
    if (trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (trimmed.startsWith('mailto:') && !trimmed.toLowerCase().endsWith('.local')) {
      const emailPart = trimmed.slice('mailto:'.length).trim();
      if (emailPart.includes('@') && emailPart.includes('.')) {
        return trimmed;
      }
    }
  }

  const candidateAppUrl = (appUrl || '').trim();
  if (candidateAppUrl.startsWith('https://')) {
    try {
      return new URL(candidateAppUrl).origin;
    } catch {
      // Fallback below
    }
  }

  const fallbackAdminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim();
  if (fallbackAdminEmail.includes('@') && !fallbackAdminEmail.toLowerCase().endsWith('.local')) {
    return `mailto:${fallbackAdminEmail}`;
  }

  return 'https://localhost';
}
