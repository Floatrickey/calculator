'use strict';

const ERRORS = Object.freeze({
  DIVIDE_BY_ZERO: 'Tidak bisa membagi dengan 0.',
  OVERFLOW: 'Hasil terlalu besar untuk ditampilkan.',
  INVALID: 'Perhitungan tidak valid.',
});

const OPERATOR_SYMBOLS = Object.freeze({
  '+': '+',
  '-': '\u2212',
  '*': '\u00d7',
  '/': '\u00f7',
});

const MAX_INPUT_LENGTH = 16;

// --- Fungsi matematika dasar ---

function add(a, b) {
  return a + b;
}

function subtract(a, b) {
  return a - b;
}

function multiply(a, b) {
  return a * b;
}

function divide(a, b) {
  if (b === 0) {
    throw new RangeError(ERRORS.DIVIDE_BY_ZERO);
  }
  return a / b;
}

/**
 * Memanggil fungsi matematika dasar sesuai operator yang diberikan.
 * Mendukung operasi berantai bila dipanggil berurutan oleh evaluateTokens().
 */
function operate(operator, a, b) {
  switch (operator) {
    case '+':
      return add(a, b);
    case '-':
      return subtract(a, b);
    case '*':
      return multiply(a, b);
    case '/':
      return divide(a, b);
    default:
      throw new Error(ERRORS.INVALID);
  }
}

/**
 * Mengevaluasi deretan token [angka, operator, angka, ...] secara berurutan
 * dari kiri ke kanan menggunakan fungsi operate().
 */
function evaluateTokens(tokens) {
  if (tokens.length === 0) {
    return 0;
  }

  let accumulator = tokens[0];
  for (let i = 1; i < tokens.length - 1; i += 2) {
    const operator = tokens[i];
    const nextOperand = tokens[i + 1];
    accumulator = operate(operator, accumulator, nextOperand);

    if (!Number.isFinite(accumulator)) {
      throw new RangeError(ERRORS.OVERFLOW);
    }
  }

  return normalizeZero(accumulator);
}

function normalizeZero(value) {
  return value === 0 ? 0 : value;
}

function formatResult(value) {
  if (!Number.isFinite(value)) {
    throw new RangeError(ERRORS.OVERFLOW);
  }

  const cleaned = normalizeZero(Number.parseFloat(value.toPrecision(12)));
  return cleaned.toString();
}

function isOperator(token) {
  return Object.prototype.hasOwnProperty.call(OPERATOR_SYMBOLS, token);
}

function sanitizeNumberInput(raw) {
  if (raw === '' || raw === '.') {
    return 0;
  }
  return Number.parseFloat(raw);
}

// --- State kalkulator ---

const state = {
  tokens: [], // contoh: [12, '+', 7, '-']
  currentInput: '0', // string angka yang sedang diketik; '' saat menunggu angka baru setelah operator
  justEvaluated: false,
  lastExpression: '',
  errorMessage: '',
};

const elements = {
  displayBox: document.querySelector('.display'),
  expressionDisplay: document.getElementById('expression-display'),
  mainDisplay: document.getElementById('main-display'),
  errorBanner: document.getElementById('error-banner'),
  errorText: document.getElementById('error-text'),
  liveAnnouncer: document.getElementById('live-announcer'),
  keypad: document.querySelector('.keypad'),
  operatorButtons: Array.from(document.querySelectorAll('[data-action="operator"]')),
};

let announcerTimeoutId = null;

function announce(message) {
  if (!elements.liveAnnouncer) return;
  if (announcerTimeoutId !== null) {
    window.clearTimeout(announcerTimeoutId);
  }
  elements.liveAnnouncer.textContent = '';
  announcerTimeoutId = window.setTimeout(() => {
    elements.liveAnnouncer.textContent = message;
  }, 40);
}

function formatTokensForDisplay(tokens) {
  return tokens
    .map((token) => (isOperator(token) ? OPERATOR_SYMBOLS[token] : String(token)))
    .join(' ');
}

function clearErrorState() {
  state.errorMessage = '';
}

function resetCalculator(initialInput = '0') {
  state.tokens = [];
  state.currentInput = initialInput;
  state.justEvaluated = false;
  state.lastExpression = '';
  state.errorMessage = '';
}

function inputDigit(digit) {
  if (!/^[0-9]$/.test(digit)) return;

  // Setelah hasil keluar atau error, mulai perhitungan baru
  if (state.errorMessage || state.justEvaluated) {
    resetCalculator(digit);
    render();
    return;
  }

  if (state.currentInput === '' || state.currentInput === '0') {
    state.currentInput = digit;
    render();
    return;
  }

  if (state.currentInput.length >= MAX_INPUT_LENGTH) {
    return;
  }

  state.currentInput += digit;
  render();
}

function inputDecimal() {
  if (state.errorMessage || state.justEvaluated) {
    resetCalculator('0.');
    render();
    return;
  }

  if (state.currentInput === '') {
    state.currentInput = '0.';
    render();
    return;
  }

  if (state.currentInput.includes('.')) {
    return;
  }

  if (state.currentInput.length >= MAX_INPUT_LENGTH) {
    return;
  }

  state.currentInput += '.';
  render();
}

function inputOperator(operator) {
  if (!isOperator(operator)) return;

  if (state.errorMessage) {
    return;
  }

  // Lanjutkan dari hasil sebelumnya jika user menekan operator tepat setelah "="
  if (state.justEvaluated) {
    const previousResult = sanitizeNumberInput(state.currentInput);
    state.tokens = [previousResult, operator];
    state.currentInput = '';
    state.justEvaluated = false;
    state.lastExpression = '';
    render();
    return;
  }

  // Jika operator ditekan dua kali berurutan, ganti operator terakhir
  if (state.currentInput === '' && state.tokens.length >= 2 && isOperator(state.tokens[state.tokens.length - 1])) {
    state.tokens[state.tokens.length - 1] = operator;
    render();
    return;
  }

  // Tidak mengevaluasi hasil di sini; hasil hanya tampil setelah tombol "=" ditekan
  const operand = sanitizeNumberInput(state.currentInput);
  state.tokens.push(operand, operator);
  state.currentInput = '';
  render();
}

function calculateEquals() {
  if (state.errorMessage) {
    return;
  }

  if (state.tokens.length === 0) {
    // Tetap tampilkan angka saat ini bila belum ada operator
    return;
  }

  const tokensToEvaluate = state.tokens.slice();

  if (state.currentInput !== '') {
    tokensToEvaluate.push(sanitizeNumberInput(state.currentInput));
  } else if (isOperator(tokensToEvaluate[tokensToEvaluate.length - 1])) {
    // Abaikan operator menggantung di akhir (mis. "12 + 7 - =") agar tidak crash
    tokensToEvaluate.pop();
  }

  if (tokensToEvaluate.length === 0) {
    return;
  }

  const expressionText = `${formatTokensForDisplay(tokensToEvaluate)} =`;

  try {
    const rawResult = evaluateTokens(tokensToEvaluate);
    const formatted = formatResult(rawResult);

    state.tokens = [];
    state.currentInput = formatted;
    state.justEvaluated = true;
    state.lastExpression = expressionText;
    clearErrorState();
    render();
    announce(`Hasil ${formatted}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : ERRORS.INVALID;
    state.tokens = [];
    state.currentInput = '0';
    state.justEvaluated = false;
    state.lastExpression = expressionText;
    state.errorMessage = message;
    render();
  }
}

function handleBackspace() {
  if (state.errorMessage || state.justEvaluated) {
    resetCalculator('0');
    render();
    return;
  }

  if (state.currentInput.length > 1) {
    state.currentInput = state.currentInput.slice(0, -1);
    render();
    return;
  }

  if (state.currentInput.length === 1) {
    if (state.tokens.length > 0) {
      // Kembali menunggu operand kedua agar user bisa mengetik angka pengganti
      state.currentInput = '';
    } else {
      state.currentInput = '0';
    }
    render();
    return;
  }

  // Jika sedang tepat setelah operator, undo operator tersebut dan pulihkan angka sebelumnya
  if (state.tokens.length >= 2 && isOperator(state.tokens[state.tokens.length - 1])) {
    state.tokens.pop();
    const previousNumber = state.tokens.pop();
    state.currentInput = String(previousNumber);
    render();
  }
}

function handleClear() {
  resetCalculator('0');
  render();
  announce('Kalkulator direset');
}

function render() {
  const hasError = Boolean(state.errorMessage);
  const activeOperator =
    !hasError && state.currentInput === '' && state.tokens.length >= 2
      ? state.tokens[state.tokens.length - 1]
      : null;

  elements.operatorButtons.forEach((button) => {
    const isActive = button.dataset.value === activeOperator;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });

  if (hasError) {
    elements.displayBox.classList.add('is-error');
    elements.mainDisplay.textContent = 'Error';
    elements.mainDisplay.classList.add('is-error-text');
    elements.mainDisplay.classList.remove('is-compact');
    elements.expressionDisplay.textContent = state.lastExpression || '\u00a0';
    elements.errorText.textContent = state.errorMessage;
    elements.errorBanner.hidden = false;
    return;
  }

  elements.displayBox.classList.remove('is-error');
  elements.mainDisplay.classList.remove('is-error-text');
  elements.errorBanner.hidden = true;
  elements.errorText.textContent = '';

  const shownExpression = state.justEvaluated
    ? state.lastExpression
    : state.tokens.length > 0
      ? formatTokensForDisplay(state.tokens)
      : '';

  elements.expressionDisplay.textContent = shownExpression || '\u00a0';

  const shownValue = state.currentInput !== '' ? state.currentInput : '0';
  elements.mainDisplay.textContent = shownValue;
  elements.mainDisplay.classList.toggle('is-compact', shownValue.length > 12);
}

function flashButtonForKey(keyValue) {
  const selector = `[data-key="${CSS.escape(keyValue)}"]`;
  const button = elements.keypad.querySelector(selector);
  if (!button) return;

  button.classList.add('is-pressed');
  window.setTimeout(() => {
    button.classList.remove('is-pressed');
  }, 110);
}

function dispatchAction(action, value) {
  switch (action) {
    case 'digit':
      inputDigit(value);
      break;
    case 'decimal':
      inputDecimal();
      break;
    case 'operator':
      inputOperator(value);
      break;
    case 'equals':
      calculateEquals();
      break;
    case 'backspace':
      handleBackspace();
      break;
    case 'clear':
      handleClear();
      break;
    default:
      break;
  }
}

elements.keypad.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, value = '' } = button.dataset;
  dispatchAction(action, value);

  // Lepas fokus hanya pada klik mouse/sentuh agar Enter setelah klik menghitung "=",
  // sementara navigasi keyboard dengan Tab tetap bisa mengaktifkan tombol dengan Enter.
  if (event.detail > 0) {
    button.blur();
  }
});

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  const { key } = event;

  if (/^[0-9]$/.test(key)) {
    event.preventDefault();
    inputDigit(key);
    flashButtonForKey(key);
    return;
  }

  if (key === '.' || key === ',') {
    event.preventDefault();
    inputDecimal();
    flashButtonForKey('.');
    return;
  }

  if (key === '+' || key === '-') {
    event.preventDefault();
    inputOperator(key);
    flashButtonForKey(key);
    return;
  }

  if (key === '*' || key === 'x' || key === 'X') {
    event.preventDefault();
    inputOperator('*');
    flashButtonForKey('*');
    return;
  }

  if (key === '/') {
    event.preventDefault();
    inputOperator('/');
    flashButtonForKey('/');
    return;
  }

  if (key === '=') {
    event.preventDefault();
    calculateEquals();
    flashButtonForKey('=');
    return;
  }

  if (key === 'Enter') {
    // Jika fokus berada pada elemen interaktif native (tombol, summary, dsb.),
    // biarkan Enter mengaktifkan elemen tersebut secara bawaan.
    if (
      event.target instanceof Element &&
      event.target.closest('button, summary, a, input, select, textarea')
    ) {
      return;
    }
    event.preventDefault();
    calculateEquals();
    flashButtonForKey('=');
    return;
  }

  if (key === 'Backspace') {
    event.preventDefault();
    handleBackspace();
    flashButtonForKey('Backspace');
    return;
  }

  if (key === 'Escape' || key === 'Delete' || key === 'c' || key === 'C') {
    event.preventDefault();
    handleClear();
    flashButtonForKey('Escape');
  }
});

render();
