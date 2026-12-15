/**
 * Maps Firebase Auth popup error codes into clear, human-friendly Polish messages.
 */
export function mapGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Okno logowania Google zostało zamknięte przed zakończeniem. Spróbuj ponownie i dokończ wybór konta.';
    case 'auth/popup-blocked':
      return 'Przeglądarka zablokowała okno logowania Google. Zezwól na wyskakujące okna (na iPhone: Ustawienia → Safari → wyłącz „Blokuj okna podręczne”) i spróbuj ponownie.';
    case 'auth/cancelled-popup-request':
      return 'Poprzednia próba logowania została przerwana przez kolejne kliknięcie. Poczekaj chwilę i kliknij ponownie.';
    case 'auth/network-request-failed':
      return 'Brak połączenia z siecią. Sprawdź internet i spróbuj ponownie.';
    case 'auth/unauthorized-domain':
      return 'Ta domena nie znajduje się na liście autoryzowanych domen w Firebase Console (Uwierzytelnianie → Ustawienia → Autoryzowane domeny).';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Logowanie Google w wyskakującym oknie nie jest obsługiwane w tej przeglądarce. Otwórz SyncLife bezpośrednio w Safari lub Chrome.';
    default:
      return err instanceof Error && err.message.trim()
        ? `Nie udało się zalogować przez Google (${err.message}).`
        : 'Nie udało się zalogować przez Google. Spróbuj ponownie za chwilę.';
  }
}
