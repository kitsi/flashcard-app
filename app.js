(function () {
  'use strict';

  // ---------- State ----------
  let state = loadState(); // { version, decks, cardsByDeckId, activeDeckId }

  // View-only state, not persisted.
  const view = {
    searchQuery: '',
    order: [], // array of card ids in current display order (post filter/shuffle)
    index: 0,
    isFlipped: false,
  };

  // Modal bookkeeping.
  let activeOverlay = null;
  let lastFocusedEl = null;
  let deckModalMode = 'create'; // 'create' | 'rename'
  let cardModalMode = 'create'; // 'create' | 'edit'
  let editingCardId = null;

  // ---------- Elements ----------
  const el = {
    newDeckBtn: document.getElementById('newDeckBtn'),
    exportBtn: document.getElementById('exportBtn'),
    importFileInput: document.getElementById('importFileInput'),

    deckList: document.getElementById('deckList'),
    deckListEmpty: document.getElementById('deckListEmpty'),

    deckTitle: document.getElementById('deckTitle'),
    deckToolbar: document.getElementById('deckToolbar'),
    searchInput: document.getElementById('searchInput'),
    searchCount: document.getElementById('searchCount'),
    shuffleBtn: document.getElementById('shuffleBtn'),
    newCardBtn: document.getElementById('newCardBtn'),
    renameDeckBtn: document.getElementById('renameDeckBtn'),
    deleteDeckBtn: document.getElementById('deleteDeckBtn'),

    noDeckState: document.getElementById('noDeckState'),
    emptyDeckState: document.getElementById('emptyDeckState'),
    emptyDeckMessage: document.getElementById('emptyDeckMessage'),
    cardStage: document.getElementById('cardStage'),

    flashcard: document.getElementById('flashcard'),
    cardFrontText: document.getElementById('cardFrontText'),
    cardBackText: document.getElementById('cardBackText'),
    prevBtn: document.getElementById('prevBtn'),
    flipBtn: document.getElementById('flipBtn'),
    nextBtn: document.getElementById('nextBtn'),
    cardPosition: document.getElementById('cardPosition'),
    editCardBtn: document.getElementById('editCardBtn'),
    deleteCardBtn: document.getElementById('deleteCardBtn'),

    deckModalOverlay: document.getElementById('deckModalOverlay'),
    deckModalTitle: document.getElementById('deckModalTitle'),
    deckForm: document.getElementById('deckForm'),
    deckNameInput: document.getElementById('deckNameInput'),
    deckNameError: document.getElementById('deckNameError'),
    deckCancelBtn: document.getElementById('deckCancelBtn'),

    cardModalOverlay: document.getElementById('cardModalOverlay'),
    cardModalTitle: document.getElementById('cardModalTitle'),
    cardForm: document.getElementById('cardForm'),
    cardFrontInput: document.getElementById('cardFrontInput'),
    cardBackInput: document.getElementById('cardBackInput'),
    cardFieldsError: document.getElementById('cardFieldsError'),
    cardCancelBtn: document.getElementById('cardCancelBtn'),
  };

  // ---------- Utilities ----------
  function generateId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function persist() {
    saveState({
      version: state.version,
      decks: state.decks,
      cardsByDeckId: state.cardsByDeckId,
      activeDeckId: state.activeDeckId,
    });
  }

  function getActiveDeck() {
    return state.decks.find((d) => d.id === state.activeDeckId) || null;
  }

  function getCardsForActiveDeck() {
    if (!state.activeDeckId) return [];
    return state.cardsByDeckId[state.activeDeckId] || [];
  }

  function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function shuffleArray(arr) {
    const result = arr.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  // ---------- Rendering ----------
  function renderAll() {
    renderDeckList();
    renderMain();
  }

  function renderDeckList() {
    el.deckList.innerHTML = '';
    el.deckListEmpty.hidden = state.decks.length > 0;

    state.decks.forEach((deck) => {
      const count = (state.cardsByDeckId[deck.id] || []).length;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck-item';
      btn.dataset.deckId = deck.id;
      btn.setAttribute('aria-current', String(deck.id === state.activeDeckId));

      const name = document.createElement('span');
      name.className = 'deck-name';
      name.textContent = deck.name;

      const countEl = document.createElement('span');
      countEl.className = 'deck-count';
      countEl.textContent = String(count);

      btn.appendChild(name);
      btn.appendChild(countEl);
      li.appendChild(btn);
      el.deckList.appendChild(li);
    });
  }

  function buildOrderFromCards(cards) {
    const query = view.searchQuery.trim().toLowerCase();
    const filtered = query
      ? cards.filter(
          (c) =>
            c.front.toLowerCase().includes(query) ||
            c.back.toLowerCase().includes(query)
        )
      : cards;
    return filtered.map((c) => c.id);
  }

  function resetOrderForActiveDeck({ preserveShuffle = false } = {}) {
    const cards = getCardsForActiveDeck();
    const newOrder = buildOrderFromCards(cards);
    if (preserveShuffle) {
      const currentSet = new Set(view.order);
      const stillValid = newOrder.every((id) => currentSet.has(id)) && newOrder.length === view.order.length;
      if (stillValid) return;
    }
    view.order = newOrder;
    view.index = 0;
    view.isFlipped = false;
  }

  function renderMain() {
    const deck = getActiveDeck();

    if (!deck) {
      el.deckTitle.textContent = 'Select a deck';
      el.deckToolbar.hidden = true;
      el.noDeckState.hidden = false;
      el.emptyDeckState.hidden = true;
      el.cardStage.hidden = true;
      return;
    }

    el.deckTitle.textContent = deck.name;
    el.deckToolbar.hidden = false;
    el.noDeckState.hidden = true;

    const totalCards = getCardsForActiveDeck().length;

    if (totalCards === 0) {
      el.emptyDeckMessage.textContent = 'No cards yet. Add your first card to this deck.';
      el.emptyDeckState.hidden = false;
      el.cardStage.hidden = true;
      el.searchCount.textContent = '';
      return;
    }

    if (view.order.length === 0) {
      el.emptyDeckMessage.textContent = 'No cards found matching your search.';
      el.emptyDeckState.hidden = false;
      el.cardStage.hidden = true;
      el.searchCount.textContent = '0 matches';
      return;
    }

    el.emptyDeckState.hidden = true;
    el.cardStage.hidden = false;
    renderSearchCount(totalCards);
    renderCurrentCard();
  }

  function renderSearchCount(totalCards) {
    if (view.searchQuery.trim()) {
      el.searchCount.textContent = `${view.order.length} of ${totalCards} match${view.order.length === 1 ? '' : 'es'}`;
    } else {
      el.searchCount.textContent = '';
    }
  }

  function renderCurrentCard() {
    const cards = getCardsForActiveDeck();
    const cardId = view.order[view.index];
    const card = cards.find((c) => c.id === cardId);

    if (!card) {
      // Order stale; rebuild defensively.
      resetOrderForActiveDeck();
      renderMain();
      return;
    }

    el.cardFrontText.textContent = card.front;
    el.cardBackText.textContent = card.back;
    el.flashcard.classList.toggle('is-flipped', view.isFlipped);
    el.flashcard.setAttribute('aria-pressed', String(view.isFlipped));
    el.cardPosition.textContent = `Card ${view.index + 1} of ${view.order.length}`;
    el.prevBtn.disabled = view.order.length <= 1;
    el.nextBtn.disabled = view.order.length <= 1;
  }

  // ---------- Deck actions ----------
  function selectDeck(deckId) {
    state.activeDeckId = deckId;
    view.searchQuery = '';
    el.searchInput.value = '';
    resetOrderForActiveDeck();
    persist();
    renderAll();
  }

  function createDeck(name) {
    const deck = { id: generateId(), name, createdAt: Date.now() };
    state.decks.push(deck);
    state.cardsByDeckId[deck.id] = [];
    state.activeDeckId = deck.id;
    view.searchQuery = '';
    el.searchInput.value = '';
    resetOrderForActiveDeck();
    persist();
    renderAll();
  }

  function renameDeck(deckId, newName) {
    const deck = state.decks.find((d) => d.id === deckId);
    if (!deck) return;
    deck.name = newName;
    persist();
    renderAll();
  }

  function deleteDeck(deckId) {
    state.decks = state.decks.filter((d) => d.id !== deckId);
    delete state.cardsByDeckId[deckId];
    if (state.activeDeckId === deckId) {
      state.activeDeckId = state.decks.length ? state.decks[0].id : null;
    }
    view.searchQuery = '';
    el.searchInput.value = '';
    resetOrderForActiveDeck();
    persist();
    renderAll();
  }

  // ---------- Card actions ----------
  function createCard(front, back) {
    const deckId = state.activeDeckId;
    if (!deckId) return;
    const card = { id: generateId(), front, back, updatedAt: Date.now() };
    state.cardsByDeckId[deckId].push(card);
    resetOrderForActiveDeck({ preserveShuffle: true });
    // Jump to the newly created card if it's visible in the current order.
    const idx = view.order.indexOf(card.id);
    if (idx !== -1) view.index = idx;
    view.isFlipped = false;
    persist();
    renderAll();
  }

  function updateCard(cardId, front, back) {
    const cards = getCardsForActiveDeck();
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    card.front = front;
    card.back = back;
    card.updatedAt = Date.now();
    persist();
    renderAll();
  }

  function deleteCard(cardId) {
    const deckId = state.activeDeckId;
    if (!deckId) return;
    state.cardsByDeckId[deckId] = state.cardsByDeckId[deckId].filter((c) => c.id !== cardId);
    resetOrderForActiveDeck();
    persist();
    renderAll();
  }

  // ---------- Navigation ----------
  function flipCard() {
    if (el.cardStage.hidden) return;
    view.isFlipped = !view.isFlipped;
    renderCurrentCard();
  }

  function goToNextCard() {
    if (view.order.length === 0) return;
    view.index = (view.index + 1) % view.order.length;
    view.isFlipped = false;
    renderCurrentCard();
  }

  function goToPrevCard() {
    if (view.order.length === 0) return;
    view.index = (view.index - 1 + view.order.length) % view.order.length;
    view.isFlipped = false;
    renderCurrentCard();
  }

  function shuffleCards() {
    if (view.order.length < 2) return;
    view.order = shuffleArray(view.order);
    view.index = 0;
    view.isFlipped = false;
    renderCurrentCard();
    renderSearchCount(getCardsForActiveDeck().length);
  }

  // ---------- Modal helpers ----------
  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((elm) => !elm.disabled && elm.offsetParent !== null);
  }

  function openModal(overlay) {
    lastFocusedEl = document.activeElement;
    overlay.hidden = false;
    activeOverlay = overlay;
    const focusable = getFocusableElements(overlay);
    if (focusable.length) focusable[0].focus();
    document.addEventListener('keydown', handleModalKeydown);
  }

  function closeModal(overlay) {
    overlay.hidden = true;
    activeOverlay = null;
    document.removeEventListener('keydown', handleModalKeydown);
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
    lastFocusedEl = null;
  }

  function handleModalKeydown(e) {
    if (!activeOverlay) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (activeOverlay === el.deckModalOverlay) closeDeckModal();
      else if (activeOverlay === el.cardModalOverlay) closeCardModal();
    } else if (e.key === 'Tab') {
      const focusable = getFocusableElements(activeOverlay);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  // ---------- Deck modal ----------
  function openDeckModalForCreate() {
    deckModalMode = 'create';
    el.deckModalTitle.textContent = 'New Deck';
    el.deckNameInput.value = '';
    el.deckNameError.hidden = true;
    openModal(el.deckModalOverlay);
  }

  function openDeckModalForRename() {
    const deck = getActiveDeck();
    if (!deck) return;
    deckModalMode = 'rename';
    el.deckModalTitle.textContent = 'Rename Deck';
    el.deckNameInput.value = deck.name;
    el.deckNameError.hidden = true;
    openModal(el.deckModalOverlay);
  }

  function closeDeckModal() {
    closeModal(el.deckModalOverlay);
  }

  function handleDeckFormSubmit(e) {
    e.preventDefault();
    const name = el.deckNameInput.value.trim();
    if (!name) {
      el.deckNameError.hidden = false;
      el.deckNameInput.focus();
      return;
    }
    el.deckNameError.hidden = true;
    if (deckModalMode === 'create') {
      createDeck(name);
    } else {
      renameDeck(state.activeDeckId, name);
    }
    closeDeckModal();
  }

  // ---------- Card modal ----------
  function openCardModalForCreate() {
    cardModalMode = 'create';
    editingCardId = null;
    el.cardModalTitle.textContent = 'New Card';
    el.cardFrontInput.value = '';
    el.cardBackInput.value = '';
    el.cardFieldsError.hidden = true;
    openModal(el.cardModalOverlay);
  }

  function openCardModalForEdit() {
    const cards = getCardsForActiveDeck();
    const cardId = view.order[view.index];
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    cardModalMode = 'edit';
    editingCardId = card.id;
    el.cardModalTitle.textContent = 'Edit Card';
    el.cardFrontInput.value = card.front;
    el.cardBackInput.value = card.back;
    el.cardFieldsError.hidden = true;
    openModal(el.cardModalOverlay);
  }

  function closeCardModal() {
    closeModal(el.cardModalOverlay);
  }

  function handleCardFormSubmit(e) {
    e.preventDefault();
    const front = el.cardFrontInput.value.trim();
    const back = el.cardBackInput.value.trim();
    if (!front || !back) {
      el.cardFieldsError.hidden = false;
      (front ? el.cardBackInput : el.cardFrontInput).focus();
      return;
    }
    el.cardFieldsError.hidden = true;
    if (cardModalMode === 'create') {
      createCard(front, back);
    } else {
      updateCard(editingCardId, front, back);
    }
    closeCardModal();
  }

  // ---------- Import / Export ----------
  function exportData() {
    const payload = {
      version: state.version,
      decks: state.decks,
      cardsByDeckId: state.cardsByDeckId,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flashcards-export.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.decks) || typeof data.cardsByDeckId !== 'object') {
          throw new Error('Invalid file format.');
        }
        const proceed = window.confirm(
          'Importing will replace your current decks and cards. Continue?'
        );
        if (!proceed) return;
        state.decks = data.decks;
        state.cardsByDeckId = data.cardsByDeckId;
        state.activeDeckId = state.decks.length ? state.decks[0].id : null;
        view.searchQuery = '';
        el.searchInput.value = '';
        resetOrderForActiveDeck();
        persist();
        renderAll();
      } catch (err) {
        window.alert('Could not import file: ' + err.message);
      }
    };
    reader.readAsText(file);
  }

  // ---------- Event wiring ----------
  el.newDeckBtn.addEventListener('click', openDeckModalForCreate);
  el.renameDeckBtn.addEventListener('click', openDeckModalForRename);
  el.deleteDeckBtn.addEventListener('click', () => {
    const deck = getActiveDeck();
    if (!deck) return;
    const confirmed = window.confirm(`Delete deck "${deck.name}" and all its cards? This cannot be undone.`);
    if (confirmed) deleteDeck(deck.id);
  });

  el.newCardBtn.addEventListener('click', openCardModalForCreate);
  el.editCardBtn.addEventListener('click', openCardModalForEdit);
  el.deleteCardBtn.addEventListener('click', () => {
    const cards = getCardsForActiveDeck();
    const cardId = view.order[view.index];
    const card = cards.find((c) => c.id === cardId);
    if (!card) return;
    const confirmed = window.confirm('Delete this card? This cannot be undone.');
    if (confirmed) deleteCard(card.id);
  });

  el.deckForm.addEventListener('submit', handleDeckFormSubmit);
  el.deckCancelBtn.addEventListener('click', closeDeckModal);
  el.deckModalOverlay.addEventListener('click', (e) => {
    if (e.target === el.deckModalOverlay) closeDeckModal();
  });

  el.cardForm.addEventListener('submit', handleCardFormSubmit);
  el.cardCancelBtn.addEventListener('click', closeCardModal);
  el.cardModalOverlay.addEventListener('click', (e) => {
    if (e.target === el.cardModalOverlay) closeCardModal();
  });

  // Delegated click listener for deck selection (single binding, survives re-renders).
  el.deckList.addEventListener('click', (e) => {
    const btn = e.target.closest('.deck-item');
    if (!btn) return;
    selectDeck(btn.dataset.deckId);
  });

  el.flipBtn.addEventListener('click', flipCard);
  el.flashcard.addEventListener('click', flipCard);
  el.flashcard.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      flipCard();
    }
  });
  el.prevBtn.addEventListener('click', goToPrevCard);
  el.nextBtn.addEventListener('click', goToNextCard);
  el.shuffleBtn.addEventListener('click', shuffleCards);

  el.searchInput.addEventListener(
    'input',
    debounce((e) => {
      view.searchQuery = e.target.value;
      resetOrderForActiveDeck();
      renderMain();
    }, 300)
  );

  el.exportBtn.addEventListener('click', exportData);
  el.importFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) importData(file);
    e.target.value = '';
  });

  // Global keyboard shortcuts (ignored while typing in inputs or modal open).
  document.addEventListener('keydown', (e) => {
    if (activeOverlay) return; // modal owns keyboard input while open
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (el.cardStage.hidden) return;

    if (e.key === ' ') {
      e.preventDefault();
      flipCard();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPrevCard();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToNextCard();
    }
  });

  // ---------- Init ----------
  function init() {
    if (state.activeDeckId && !state.decks.some((d) => d.id === state.activeDeckId)) {
      state.activeDeckId = state.decks.length ? state.decks[0].id : null;
    }
    resetOrderForActiveDeck();
    renderAll();
  }

  init();
})();
