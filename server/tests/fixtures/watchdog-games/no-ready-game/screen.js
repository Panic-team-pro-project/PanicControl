// Watchdog test game: fails at load time, before the SDK is created, so it never sends ready.
// Manual test: start the server with GAMES_DIR pointing to this folder.
throw new Error('Échec de chargement de test');
