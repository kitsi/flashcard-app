// Persistence helpers: versioned LocalStorage read/write with safe fallbacks.

const STORAGE_KEY = 'flashcards-app-state';
const STATE_VERSION = 1;

function getDefaultState() {
  return {
    version: STATE_VERSION,
    decks: [],
    cardsByDeckId: {},
    activeDeckId: null,
  };
}

function isValidState(data) {
  return (
    data &&
    typeof data === 'object' &&
    data.version === STATE_VERSION &&
    Array.isArray(data.decks) &&
    data.cardsByDeckId &&
    typeof data.cardsByDeckId === 'object'
  );
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    if (!isValidState(parsed)) {
      console.warn('Stored flashcards state was invalid or outdated; resetting.');
      return getDefaultState();
    }
    return parsed;
  } catch (err) {
    console.warn('Failed to read flashcards state from LocalStorage.', err);
    return getDefaultState();
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save flashcards state to LocalStorage.', err);
  }
}
