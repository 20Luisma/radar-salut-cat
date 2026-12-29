const COPY = {
  es: {
    trigger: 'Sugerencias',
    title: 'Enviar sugerencia o reporte',
    close: 'Cerrar',
    typeLabel: 'Tipo de mensaje',
    optSuggestion: 'Sugerencia de mejora',
    optData: 'Error en los datos',
    optBug: 'Fallo visual o técnico',
    msgLabel: 'Mensaje (sin datos personales)',
    msgPlaceholder: 'Describe brevemente qué falla o qué mejorarías...',
    notice: 'Anónimo y sin cuenta. No incluyas DNI, correo ni teléfono.',
    submit: 'Enviar al buzón privado',
    sending: 'Enviando...',
    ok: 'Recibido en el buzón privado. Gracias por ayudar a mejorar la herramienta.',
    errShort: 'Escribe al menos 10 caracteres.',
    errLimit: 'Has alcanzado el límite de 3 envíos por hora. Inténtalo más tarde.',
    errGeneric: 'No se pudo enviar ahora mismo. Inténtalo de nuevo más tarde.',
    devLead: '¿Usas GitHub? ',
    devLink: 'Abrir Issue o PR directo'
  },
  ca: {
    trigger: 'Suggeriments',
    title: 'Envia un suggeriment o avís',
    close: 'Tanca',
    typeLabel: 'Tipus de missatge',
    optSuggestion: 'Suggeriment de millora',
    optData: 'Error en les dades',
    optBug: 'Error visual o tècnic',
    msgLabel: 'Missatge (sense dades personals)',
    msgPlaceholder: 'Descriu breument què falla o què milloraries...',
    notice: 'Anònim i sense compte. No incloguis DNI, correu ni telèfon.',
    submit: 'Envia a la bústia privada',
    sending: 'Enviant...',
    ok: 'Rebut a la bústia privada. Gràcies per ajudar a millorar l’eina.',
    errShort: 'Escriu almenys 10 caràcters.',
    errLimit: 'Has arribat al límit de 3 enviaments per hora. Torna-ho a provar més tard.',
    errGeneric: 'No s’ha pogut enviar ara mateix. Torna-ho a provar més tard.',
    devLead: 'Fas servir GitHub? ',
    devLink: 'Obre un Issue o PR directe'
  },
  en: {
    trigger: 'Feedback',
    title: 'Send feedback or issue report',
    close: 'Close',
    typeLabel: 'Message type',
    optSuggestion: 'Improvement idea',
    optData: 'Data discrepancy',
    optBug: 'Visual or technical bug',
    msgLabel: 'Message (no personal data)',
    msgPlaceholder: 'Briefly describe what broke or what you would improve...',
    notice: 'Anonymous, no account required. Do not include personal details.',
    submit: 'Send to private inbox',
    sending: 'Sending...',
    ok: 'Received in our private inbox. Thank you for helping improve the tool.',
    errShort: 'Please write at least 10 characters.',
    errLimit: 'Hourly limit reached (3 messages per hour). Please try again later.',
    errGeneric: 'Could not send right now. Please try again later.',
    devLead: 'Using GitHub? ',
    devLink: 'Open an Issue or PR directly'
  }
};

function getLang() {
  const raw = String(document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
  if (raw === 'ca' || raw === 'en') return raw;
  return 'es';
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function mountFeedbackWidget() {
  const root = document.getElementById('creawebes-feedback-root');
  if (!root || root.dataset.mounted === 'true') return;
  root.dataset.mounted = 'true';

  const appSlug = root.getAttribute('data-app') || 'mcp-hub';
  const repoUrl = root.getAttribute('data-repo') || 'https://github.com/20Luisma/mcp-creawebes/issues/new';

  const fab = el('button', 'cw-fb-fab', '');
  fab.type = 'button';
  fab.id = 'cw-feedback-trigger';
  fab.setAttribute('aria-haspopup', 'dialog');

  const backdrop = el('div', 'cw-fb-backdrop');
  backdrop.id = 'cw-feedback-modal';
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'cw-fb-title');

  const dialog = el('div', 'cw-fb-dialog');
  const head = el('div', 'cw-fb-head');
  const title = el('h2', 'cw-fb-title', '');
  title.id = 'cw-fb-title';
  const closeBtn = el('button', 'cw-fb-close', '');
  closeBtn.type = 'button';
  closeBtn.id = 'cw-feedback-close';
  head.append(title, closeBtn);

  const form = el('form', 'cw-fb-form');
  form.id = 'cw-feedback-form';
  form.noValidate = true;

  const typeWrap = el('div', 'cw-fb-field');
  const typeLabel = el('label', 'cw-fb-label', '');
  typeLabel.setAttribute('for', 'cw-fb-type');
  const typeSelect = el('select', 'cw-fb-input');
  typeSelect.id = 'cw-fb-type';
  typeSelect.name = 'type';
  const optSug = el('option', '', '');
  optSug.value = 'sugerencia';
  const optData = el('option', '', '');
  optData.value = 'error-datos';
  const optBug = el('option', '', '');
  optBug.value = 'bug-ui';
  typeSelect.append(optSug, optData, optBug);
  typeWrap.append(typeLabel, typeSelect);

  const msgWrap = el('div', 'cw-fb-field');
  const msgLabel = el('label', 'cw-fb-label', '');
  msgLabel.setAttribute('for', 'cw-fb-message');
  const textarea = el('textarea', 'cw-fb-input cw-fb-textarea');
  textarea.id = 'cw-fb-message';
  textarea.name = 'message';
  textarea.maxLength = 600;
  textarea.required = true;
  const meta = el('div', 'cw-fb-meta');
  const notice = el('span', '', '');
  const counter = el('span', '', '0/600');
  counter.id = 'cw-fb-counter';
  meta.append(notice, counter);
  msgWrap.append(msgLabel, textarea, meta);

  const hpWrap = el('div', 'cw-fb-hp');
  hpWrap.setAttribute('aria-hidden', 'true');
  const hpLabel = el('label', '', 'Website');
  hpLabel.setAttribute('for', 'cw-fb-website');
  const hpInput = el('input', '');
  hpInput.id = 'cw-fb-website';
  hpInput.name = 'website';
  hpInput.type = 'text';
  hpInput.tabIndex = -1;
  hpInput.autocomplete = 'off';
  hpWrap.append(hpLabel, hpInput);

  const statusEl = el('p', 'cw-fb-status', '');
  statusEl.id = 'cw-fb-status';
  statusEl.hidden = true;
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');

  const submitBtn = el('button', 'cw-fb-submit', '');
  submitBtn.id = 'cw-feedback-submit';
  submitBtn.type = 'submit';

  form.append(typeWrap, msgWrap, hpWrap, statusEl, submitBtn);

  const foot = el('p', 'cw-fb-foot');
  const devLead = document.createTextNode('');
  const devLink = el('a', '', '');
  devLink.href = repoUrl;
  devLink.target = '_blank';
  devLink.rel = 'noopener noreferrer';
  foot.append(devLead, devLink);

  dialog.append(head, form, foot);
  backdrop.append(dialog);
  root.append(fab, backdrop);

  let lastFocus = null;
  let sending = false;

  function applyCopy() {
    const c = COPY[getLang()];
    fab.textContent = c.trigger;
    title.textContent = c.title;
    closeBtn.textContent = c.close;
    typeLabel.textContent = c.typeLabel;
    optSug.textContent = c.optSuggestion;
    optData.textContent = c.optData;
    optBug.textContent = c.optBug;
    msgLabel.textContent = c.msgLabel;
    textarea.placeholder = c.msgPlaceholder;
    notice.textContent = c.notice;
    submitBtn.textContent = sending ? c.sending : c.submit;
    devLead.nodeValue = c.devLead;
    devLink.textContent = c.devLink;
  }

  function showStatus(text, isOk) {
    statusEl.hidden = false;
    statusEl.textContent = text;
    statusEl.className = isOk ? 'cw-fb-status is-ok' : 'cw-fb-status is-err';
  }

  function closeModal() {
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  fab.addEventListener('click', () => {
    lastFocus = document.activeElement;
    statusEl.hidden = true;
    backdrop.hidden = false;
    typeSelect.focus();
  });
  closeBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) closeModal();
  });
  function getFocusableElements() {
    const candidates = dialog.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    return Array.from(candidates).filter((node) => node.tabIndex !== -1 && !node.closest('[aria-hidden="true"]'));
  }

  document.addEventListener('keydown', (event) => {
    if (backdrop.hidden) return;
    if (event.key === 'Escape') {
      closeModal();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = getFocusableElements();
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  });
  textarea.addEventListener('input', () => {
    counter.textContent = `${textarea.value.length}/600`;
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const c = COPY[getLang()];
    const message = textarea.value.trim();
    if (message.length < 10) {
      showStatus(c.errShort, false);
      textarea.focus();
      return;
    }

    sending = true;
    submitBtn.disabled = true;
    submitBtn.textContent = c.sending;
    statusEl.hidden = true;

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app: appSlug,
          type: typeSelect.value,
          message,
          pageUrl: window.location.href,
          lang: getLang(),
          website: hpInput.value
        })
      });
      if (res.status === 429) {
        showStatus(c.errLimit, false);
        return;
      }
      if (!res.ok) {
        showStatus(c.errGeneric, false);
        return;
      }
      textarea.value = '';
      hpInput.value = '';
      counter.textContent = '0/600';
      showStatus(c.ok, true);
    } catch {
      showStatus(c.errGeneric, false);
    } finally {
      sending = false;
      submitBtn.disabled = false;
      submitBtn.textContent = COPY[getLang()].submit;
    }
  });

  applyCopy();
  const observer = new MutationObserver(() => applyCopy());
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountFeedbackWidget);
} else {
  mountFeedbackWidget();
}
