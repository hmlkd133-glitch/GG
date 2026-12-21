(() => {
  'use strict';

  const STORAGE_KEY = 'neria_a11y_prefs_v1';

  /* ========================================================================
     1. תפריט מובייל נגיש
     ======================================================================== */
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');

  function setMobileMenu(open) {
    if (!mobileToggle || !mobileNav) return;
    mobileToggle.setAttribute('aria-expanded', String(open));
    mobileToggle.setAttribute('aria-label', open ? 'סגור תפריט ניווט' : 'פתח תפריט ניווט');
    mobileNav.hidden = !open;
  }

  if (mobileToggle && mobileNav) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = mobileToggle.getAttribute('aria-expanded') === 'true';
      setMobileMenu(!isOpen);
    });

    mobileNav.querySelectorAll('.mobile-nav-link').forEach((link) => {
      link.addEventListener('click', () => setMobileMenu(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileToggle.getAttribute('aria-expanded') === 'true') {
        setMobileMenu(false);
        mobileToggle.focus();
      }
    });
  }

  /* ========================================================================
     2. חלונות קופצים תקניים (<dialog>) + Light Dismiss Fallback
     ======================================================================== */
  document.querySelectorAll('[data-dialog-open]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const targetId = trigger.getAttribute('data-dialog-open');
      const dialog = targetId ? document.getElementById(targetId) : null;
      if (dialog && typeof dialog.showModal === 'function') {
        if (a11yPanel && !a11yPanel.hidden) {
          setA11yPanel(false);
        }
        dialog.showModal();
      }
    });
  });

  // Fallback לדפדפנים שאינם תומכים עדיין ב-closedby="any"
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) {
          dialog.close();
        }
      });
    });
  }

  /* ========================================================================
     3. תפריט נגישות פעיל בעברית (הגדלת טקסט, ניגודיות, אנימציות, קישורים, הקראה בקול, איפוס)
     ======================================================================== */
  const a11yToggle = document.getElementById('a11y-toggle');
  const a11yPanel = document.getElementById('a11y-panel');
  const a11yClose = document.getElementById('a11y-close');
  const a11yFontBtn = document.getElementById('a11y-font-size');
  const a11yFontState = document.getElementById('a11y-font-state');
  const a11yContrastBtn = document.getElementById('a11y-contrast');
  const a11yMotionBtn = document.getElementById('a11y-motion');
  const a11yLinksBtn = document.getElementById('a11y-links');
  const a11yResetBtn = document.getElementById('a11y-reset');
  const a11yTtsBtn = document.getElementById('a11y-tts');
  const a11yTtsStopBtn = document.getElementById('a11y-tts-stop');
  const a11yAnnouncer = document.getElementById('a11y-announcer');

  const ttsFloatingBar = document.getElementById('tts-floating-bar');
  const ttsFloatReadBtn = document.getElementById('tts-float-read');
  const ttsFloatStopBtn = document.getElementById('tts-float-stop');

  const defaultPrefs = {
    fontLevel: 0, // 0 = רגיל, 1 = גדול, 2 = גדול מאוד
    highContrast: false,
    reducedMotion: false,
    highlightLinks: false,
    ttsEnabled: false,
  };

  let prefs = { ...defaultPrefs };

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      prefs = { ...defaultPrefs, ...JSON.parse(saved) };
    }
  } catch {
    // התעלמות משגיאת אחסון מקומי במקרה של מצב פרטי מוגבל
  }

  /* ------------------------------------------------------------------------
     מנוע הקראת טקסט בקול בעברית (window.speechSynthesis)
     ------------------------------------------------------------------------ */
  const ttsSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  let cachedVoices = [];
  let isSpeaking = false;
  let selectedText = '';
  let utteranceToken = 0;
  let selectionTimer = null;

  function loadVoices() {
    if (!ttsSupported) return;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (Array.isArray(voices) && voices.length > 0) {
        cachedVoices = voices;
      }
    } catch {
      // ignore
    }
  }

  if (ttsSupported) {
    loadVoices();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  function pickHebrewVoice() {
    if (!ttsSupported) return null;
    loadVoices();
    const list = cachedVoices;
    if (!list.length) return null;

    const exact = list.find((v) => /^he[-_]?il$/i.test(v.lang || ''));
    if (exact) return exact;

    const hebrew = list.find((v) => /^(he|iw)\b/i.test(v.lang || ''));
    if (hebrew) return hebrew;

    return null;
  }

  function positionFloatingBar(rect) {
    if (!ttsFloatingBar || !rect) return;
    if (window.matchMedia('(max-width: 639px), (pointer: coarse)').matches) {
      ttsFloatingBar.style.left = '';
      ttsFloatingBar.style.top = '';
      return;
    }

    const barWidth = ttsFloatingBar.offsetWidth || 120;
    const barHeight = ttsFloatingBar.offsetHeight || 56;
    const margin = 12;
    const headerOffset = 84;

    const centerX = rect.left + rect.width / 2;
    const left = Math.min(
      Math.max(margin, centerX - barWidth / 2),
      Math.max(margin, window.innerWidth - barWidth - margin)
    );

    let top = rect.top - barHeight - 10;
    if (top < headerOffset) {
      top = Math.min(rect.bottom + 10, window.innerHeight - barHeight - margin);
    }

    ttsFloatingBar.style.left = `${Math.round(left)}px`;
    ttsFloatingBar.style.top = `${Math.round(Math.max(margin, top))}px`;
  }

  function updateTtsUi(rect) {
    if (a11yTtsStopBtn) {
      a11yTtsStopBtn.hidden = !isSpeaking;
    }

    if (ttsFloatReadBtn) {
      ttsFloatReadBtn.hidden = !selectedText;
    }

    if (ttsFloatStopBtn) {
      ttsFloatStopBtn.hidden = !isSpeaking;
    }

    if (ttsFloatingBar) {
      const shouldShow = Boolean(prefs.ttsEnabled && (selectedText || isSpeaking));
      ttsFloatingBar.hidden = !shouldShow;
      if (shouldShow && rect) {
        positionFloatingBar(rect);
      }
    }
  }

  function stopSpeaking(clearSelection = false) {
    utteranceToken += 1;
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    isSpeaking = false;
    if (clearSelection) {
      selectedText = '';
    }
    updateTtsUi();
  }

  function speakText(text) {
    const cleanText = (text || '').trim();
    if (!cleanText) return;

    if (!ttsSupported) {
      announceA11y('הדפדפן הנוכחי אינו תומך בהקראת טקסט בקול.');
      return;
    }

    utteranceToken += 1;
    const currentToken = utteranceToken;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'he-IL';
      utterance.rate = 1;
      utterance.pitch = 1;

      const heVoice = pickHebrewVoice();
      if (heVoice) {
        utterance.voice = heVoice;
      }

      utterance.onstart = () => {
        if (currentToken !== utteranceToken) return;
        isSpeaking = true;
        updateTtsUi();
      };

      utterance.onend = () => {
        if (currentToken !== utteranceToken) return;
        isSpeaking = false;
        updateTtsUi();
      };

      utterance.onerror = () => {
        if (currentToken !== utteranceToken) return;
        isSpeaking = false;
        updateTtsUi();
      };

      isSpeaking = true;
      updateTtsUi();
      window.speechSynthesis.speak(utterance);
      announceA11y('מקריא את הטקסט המסומן.');
    } catch {
      isSpeaking = false;
      updateTtsUi();
      announceA11y('לא ניתן להפעיל הקראה בקול במכשיר זה.');
    }
  }

  function isNodeInsideControls(node) {
    const el = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return Boolean(el && el.closest && el.closest('#a11y-widget, #tts-floating-bar, dialog'));
  }

  function inspectSelection() {
    if (!prefs.ttsEnabled) return;

    const sel = window.getSelection ? window.getSelection() : null;
    const text = sel ? sel.toString().trim() : '';

    if (!text || !sel || sel.rangeCount === 0) {
      selectedText = '';
      updateTtsUi();
      return;
    }

    if (isNodeInsideControls(sel.anchorNode) || isNodeInsideControls(sel.focusNode)) {
      return;
    }

    if (isSpeaking && text !== selectedText) {
      stopSpeaking(false);
    }

    selectedText = text;
    let rect = null;
    try {
      const range = sel.getRangeAt(0);
      const r = range.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0)) {
        rect = r;
      }
    } catch {
      rect = null;
    }

    updateTtsUi(rect);
  }

  function announceA11y(message) {
    if (!a11yAnnouncer) return;
    a11yAnnouncer.textContent = '';
    requestAnimationFrame(() => {
      a11yAnnouncer.textContent = message;
    });
  }

  let onMotionPreferenceChanged = null;

  function applyPrefs() {
    const root = document.documentElement;
    root.classList.toggle('a11y-font-lg', prefs.fontLevel === 1);
    root.classList.toggle('a11y-font-xl', prefs.fontLevel === 2);
    root.classList.toggle('a11y-high-contrast', prefs.highContrast);
    root.classList.toggle('a11y-reduced-motion', prefs.reducedMotion);
    if (prefs.reducedMotion) {
      root.classList.remove('js-animations-ready');
      document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
    }
    if (typeof onMotionPreferenceChanged === 'function') {
      onMotionPreferenceChanged();
    }
    root.classList.toggle('a11y-highlight-links', prefs.highlightLinks);

    if (a11yFontBtn && a11yFontState) {
      const labels = ['רגיל', '112%', '125%'];
      a11yFontBtn.setAttribute('aria-pressed', String(prefs.fontLevel > 0));
      a11yFontState.textContent = labels[prefs.fontLevel] || 'רגיל';
    }

    if (a11yContrastBtn) {
      a11yContrastBtn.setAttribute('aria-pressed', String(prefs.highContrast));
      const stateEl = a11yContrastBtn.querySelector('.a11y-btn-state');
      if (stateEl) stateEl.textContent = prefs.highContrast ? 'פעיל' : 'כבוי';
    }

    if (a11yMotionBtn) {
      a11yMotionBtn.setAttribute('aria-pressed', String(prefs.reducedMotion));
      const stateEl = a11yMotionBtn.querySelector('.a11y-btn-state');
      if (stateEl) stateEl.textContent = prefs.reducedMotion ? 'פעיל' : 'כבוי';
    }

    if (a11yLinksBtn) {
      a11yLinksBtn.setAttribute('aria-pressed', String(prefs.highlightLinks));
      const stateEl = a11yLinksBtn.querySelector('.a11y-btn-state');
      if (stateEl) stateEl.textContent = prefs.highlightLinks ? 'פעיל' : 'כבוי';
    }

    if (a11yTtsBtn) {
      a11yTtsBtn.setAttribute('aria-pressed', String(prefs.ttsEnabled));
      const stateEl = a11yTtsBtn.querySelector('.a11y-btn-state');
      if (stateEl) stateEl.textContent = prefs.ttsEnabled ? 'פעיל' : 'כבוי';
    }

    if (!prefs.ttsEnabled) {
      stopSpeaking(true);
    } else {
      updateTtsUi();
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }

  function setA11yPanel(open) {
    if (!a11yToggle || !a11yPanel) return;
    a11yPanel.hidden = !open;
    a11yToggle.setAttribute('aria-expanded', String(open));
    a11yToggle.setAttribute('aria-label', open ? 'סגור תפריט נגישות' : 'פתח תפריט נגישות');
    if (open && a11yFontBtn) {
      a11yFontBtn.focus();
    }
  }

  if (a11yToggle && a11yPanel) {
    a11yToggle.addEventListener('click', () => {
      setA11yPanel(a11yPanel.hidden);
    });

    a11yClose?.addEventListener('click', () => {
      setA11yPanel(false);
      a11yToggle.focus();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!a11yPanel.hidden) {
          setA11yPanel(false);
          a11yToggle.focus();
        } else if (isSpeaking) {
          stopSpeaking(false);
          announceA11y('ההקראה נעצרה.');
        } else if (ttsFloatingBar && !ttsFloatingBar.hidden) {
          selectedText = '';
          updateTtsUi();
        }
      }
    });

    a11yFontBtn?.addEventListener('click', () => {
      prefs.fontLevel = (prefs.fontLevel + 1) % 3;
      applyPrefs();
      announceA11y(prefs.fontLevel === 0 ? 'גודל הטקסט חזר לרגיל' : 'הטקסט הוגדל');
    });

    a11yContrastBtn?.addEventListener('click', () => {
      prefs.highContrast = !prefs.highContrast;
      applyPrefs();
      announceA11y(prefs.highContrast ? 'ניגודיות גבוהה הופעלה' : 'ניגודיות גבוהה כובתה');
    });

    a11yMotionBtn?.addEventListener('click', () => {
      prefs.reducedMotion = !prefs.reducedMotion;
      applyPrefs();
      announceA11y(prefs.reducedMotion ? 'אנימציות הושבתו' : 'אנימציות הופעלו');
    });

    a11yLinksBtn?.addEventListener('click', () => {
      prefs.highlightLinks = !prefs.highlightLinks;
      applyPrefs();
      announceA11y(prefs.highlightLinks ? 'הדגשת קישורים הופעלה' : 'הדגשת קישורים כובתה');
    });

    a11yTtsBtn?.addEventListener('click', () => {
      prefs.ttsEnabled = !prefs.ttsEnabled;
      applyPrefs();
      if (prefs.ttsEnabled) {
        announceA11y('הקראת טקסט בקול הופעלה. סמנו טקסט בדף ולחצו על הקרא.');
        inspectSelection();
      } else {
        announceA11y('הקראת טקסט בקול כובתה.');
      }
    });

    a11yTtsStopBtn?.addEventListener('click', () => {
      stopSpeaking(false);
      announceA11y('ההקראה נעצרה.');
    });

    a11yResetBtn?.addEventListener('click', () => {
      prefs = { ...defaultPrefs };
      stopSpeaking(true);
      applyPrefs();
      announceA11y('כל הגדרות הנגישות אופסו לברירת המחדל');
    });
  }

  // מאזיני הקראת טקסט מסומן (דסקטופ ומובייל)
  if (ttsFloatingBar) {
    ttsFloatingBar.addEventListener('mousedown', (e) => {
      // מונע ביטול של הטקסט המסומן בלחיצה על הכפתור הצף
      e.preventDefault();
    });

    ttsFloatReadBtn?.addEventListener('click', () => {
      const current = window.getSelection ? window.getSelection().toString().trim() : '';
      const textToRead = current || selectedText;
      if (textToRead) {
        speakText(textToRead);
      }
    });

    ttsFloatStopBtn?.addEventListener('click', () => {
      stopSpeaking(false);
      announceA11y('ההקראה נעצרה.');
    });

    document.addEventListener('mouseup', (e) => {
      if (!prefs.ttsEnabled) return;
      if (e.target && e.target.closest && e.target.closest('#tts-floating-bar, #a11y-widget')) return;
      setTimeout(inspectSelection, 10);
    });

    document.addEventListener(
      'touchend',
      (e) => {
        if (!prefs.ttsEnabled) return;
        if (e.target && e.target.closest && e.target.closest('#tts-floating-bar, #a11y-widget')) return;
        setTimeout(inspectSelection, 80);
      },
      { passive: true }
    );

    document.addEventListener('selectionchange', () => {
      if (!prefs.ttsEnabled) return;
      clearTimeout(selectionTimer);
      selectionTimer = setTimeout(inspectSelection, 180);
    });

    window.addEventListener('pagehide', () => stopSpeaking(true));
    window.addEventListener('beforeunload', () => stopSpeaking(true));
  }

  applyPrefs();

  /* ========================================================================
     4. אימות נגיש ולא פולשני לטופס יצירת הקשר (on blur / submit, clear on input)
     ======================================================================== */
  const contactForm = document.getElementById('contact-form');
  const formStatus = document.getElementById('form-status');

  const fieldValidators = {
    'full-name': (input) => {
      const val = input.value.trim();
      if (!val) return 'נא להזין שם מלא.';
      if (val.length < 2) return 'נא להזין לפחות 2 תווים.';
      return '';
    },
    phone: (input) => {
      const val = input.value.trim();
      if (!val) return 'נא להזין מספר טלפון לחזרה.';
      const digits = val.replace(/\D/g, '');
      if (digits.length < 9 || digits.length > 15) return 'נא להזין מספר טלפון תקין (למשל 050-1234567).';
      return '';
    },
    email: (input) => {
      const val = input.value.trim();
      if (!val) return '';
      if (!input.checkValidity()) return 'נא להזין כתובת דוא"ל תקינה.';
      return '';
    },
  };

  function validateField(input) {
    const validator = fieldValidators[input.id];
    if (!validator) return true;
    const errorMsg = validator(input);
    const errorEl = document.getElementById(`${input.id}-error`);
    if (errorEl) errorEl.textContent = errorMsg;
    if (errorMsg) {
      input.setAttribute('aria-invalid', 'true');
      return false;
    }
    input.removeAttribute('aria-invalid');
    return true;
  }

  if (contactForm) {
    const validatedInputs = ['full-name', 'phone', 'email']
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    validatedInputs.forEach((input) => {
      let touched = false;
      input.addEventListener('input', () => {
        touched = true;
        if (input.getAttribute('aria-invalid') === 'true') {
          validateField(input);
        }
      });
      input.addEventListener('blur', () => {
        if (touched || input.value.trim() !== '') {
          validateField(input);
        }
      });
    });

    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      let firstInvalid = null;

      validatedInputs.forEach((input) => {
        const ok = validateField(input);
        if (!ok && !firstInvalid) {
          firstInvalid = input;
        }
      });

      if (firstInvalid) {
        if (formStatus) {
          formStatus.className = 'form-status is-error';
          formStatus.textContent = 'יש לתקן את השדות המסומנים לפני שליחת הפנייה.';
        }
        firstInvalid.focus();
        return;
      }

      const name = document.getElementById('full-name')?.value.trim() || '';
      if (formStatus) {
        formStatus.className = 'form-status is-success';
        formStatus.textContent = `תודה ${name}, הפנייה נקלטה בהצלחה! אחזור אליך בהקדם לתיאום שיחת היכרות.`;
      }
      contactForm.reset();
      validatedInputs.forEach((input) => {
        input.removeAttribute('aria-invalid');
        const err = document.getElementById(`${input.id}-error`);
        if (err) err.textContent = '';
      });
    });
  }

  /* ========================================================================
     5. טופס "יש לך שאלה?" במגירת שאלות ותשובות
     ======================================================================== */
  const qaForm = document.getElementById('qa-ask-form');
  const qaInput = document.getElementById('qa-question');
  const qaError = document.getElementById('qa-question-error');
  const qaStatus = document.getElementById('qa-ask-status');

  if (qaForm && qaInput) {
    qaInput.addEventListener('input', () => {
      if (qaInput.getAttribute('aria-invalid') === 'true' && qaInput.value.trim()) {
        qaInput.removeAttribute('aria-invalid');
        if (qaError) qaError.textContent = '';
      }
    });

    qaForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!qaInput.value.trim()) {
        qaInput.setAttribute('aria-invalid', 'true');
        if (qaError) qaError.textContent = 'נא לכתוב את השאלה לפני השליחה.';
        if (qaStatus) {
          qaStatus.className = 'form-status';
          qaStatus.textContent = '';
        }
        qaInput.focus();
        return;
      }
      qaInput.removeAttribute('aria-invalid');
      if (qaError) qaError.textContent = '';
      if (qaStatus) {
        qaStatus.className = 'form-status is-success';
        qaStatus.textContent = 'תודה! אין תשובה לשאלה כרגע – נעדכן תשובה מאוחר יותר.';
      }
      qaForm.reset();
    });
  }

  /* ========================================================================
     6. מנוע אנימציות גלילה 60fps (פס גלילה, Parallax, Count-Up, קו שלבים, Stagger)
     ======================================================================== */
  const motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const siteHeader = document.querySelector('.site-header');
  const scrollProgressEl = document.getElementById('scroll-progress');
  const heroSection = document.querySelector('.hero');
  const portraitFrame = document.querySelector('.portrait-frame');
  const stepsTimeline = document.getElementById('steps-timeline');
  const stepNumbers = stepsTimeline ? Array.from(stepsTimeline.querySelectorAll('.step-number')) : [];
  const countUpEls = Array.from(document.querySelectorAll('[data-count-to]'));
  const reveals = document.querySelectorAll('.reveal');

  let activeCountRafs = [];
  let scrollRafPending = false;

  function isMotionReduced() {
    return Boolean(motionMediaQuery.matches || prefs.reducedMotion);
  }

  function snapCountUpToFinal() {
    activeCountRafs.forEach((id) => cancelAnimationFrame(id));
    activeCountRafs = [];
    countUpEls.forEach((el) => {
      const target = el.getAttribute('data-count-to') || '';
      const suffix = el.getAttribute('data-count-suffix') || '';
      el.textContent = `${target}${suffix}`;
      el.dataset.counted = 'true';
    });
  }

  function resetMotionState() {
    snapCountUpToFinal();
    if (scrollProgressEl) {
      scrollProgressEl.style.setProperty('--scroll-progress', '0');
    }
    if (portraitFrame) {
      portraitFrame.style.setProperty('--parallax-y', '0px');
      portraitFrame.style.setProperty('--parallax-bg-y', '0px');
    }
    if (stepsTimeline) {
      stepsTimeline.style.setProperty('--steps-progress', '1');
    }
    stepNumbers.forEach((badge) => badge.classList.add('is-reached'));
  }

  function updateHeaderGlass() {
    if (!siteHeader) return;
    siteHeader.classList.toggle('is-scrolled', window.scrollY > 12);
  }

  function updateScrollEffects() {
    scrollRafPending = false;
    updateHeaderGlass();

    if (isMotionReduced()) {
      resetMotionState();
      return;
    }

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pageProgress = Math.min(1, Math.max(0, scrollY / maxScroll));

    // 1. פס התקדמות גלילה בראש המסך
    if (scrollProgressEl) {
      scrollProgressEl.style.setProperty('--scroll-progress', pageProgress.toFixed(4));
    }

    // 2. Parallax עדין לתמונת הפרופיל ולמסגרת ב-Hero
    if (heroSection && portraitFrame) {
      const heroRect = heroSection.getBoundingClientRect();
      if (heroRect.bottom > -80 && heroRect.top < window.innerHeight + 80) {
        const clamped = Math.min(1, Math.max(-0.5, -heroRect.top / Math.max(heroRect.height, 1)));
        const yFrame = Math.round(clamped * 24 * 10) / 10;
        const yBg = Math.round(clamped * -14 * 10) / 10;
        portraitFrame.style.setProperty('--parallax-y', `${yFrame}px`);
        portraitFrame.style.setProperty('--parallax-bg-y', `${yBg}px`);
      }
    }

    // 3. קו התקדמות מצטייר בין 3 השלבים בתהליך העבודה
    if (stepsTimeline) {
      const rect = stepsTimeline.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.25;
      const raw = (start - rect.top) / Math.max(1, rect.height + (start - end) * 0.35);
      const progress = Math.min(1, Math.max(0, raw));
      stepsTimeline.style.setProperty('--steps-progress', progress.toFixed(4));

      const thresholds = [0.08, 0.45, 0.78];
      stepNumbers.forEach((badge, idx) => {
        badge.classList.toggle('is-reached', progress >= (thresholds[idx] ?? 0.8));
      });
    }
  }

  function syncScrollEffects() {
    if (scrollRafPending) return;
    scrollRafPending = true;
    requestAnimationFrame(updateScrollEffects);
  }

  // 4. מונה מספרים רץ (Count-Up) למדדי האמון – מתאפס ביציאה מלמטה ורץ מחדש בכל ירידה
  const countRafByEl = new WeakMap();

  function cancelElementCountUp(el) {
    const id = countRafByEl.get(el);
    if (id) {
      cancelAnimationFrame(id);
      countRafByEl.delete(el);
    }
  }

  function animateCountUp(el) {
    if (el.dataset.counted === 'true') return;
    const target = parseInt(el.getAttribute('data-count-to') || '0', 10);
    const suffix = el.getAttribute('data-count-suffix') || '';
    if (!Number.isFinite(target) || target <= 0 || isMotionReduced()) {
      el.textContent = `${target}${suffix}`;
      el.dataset.counted = 'true';
      return;
    }

    cancelElementCountUp(el);
    el.dataset.counted = 'true';
    const duration = 1100;
    const startTime = performance.now();

    function step(now) {
      if (isMotionReduced()) {
        el.textContent = `${target}${suffix}`;
        countRafByEl.delete(el);
        return;
      }
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(eased * target);
      el.textContent = `${current}${suffix}`;
      if (t < 1) {
        const rafId = requestAnimationFrame(step);
        countRafByEl.set(el, rafId);
        activeCountRafs.push(rafId);
      } else {
        el.textContent = `${target}${suffix}`;
        countRafByEl.delete(el);
      }
    }

    const rafId = requestAnimationFrame(step);
    countRafByEl.set(el, rafId);
    activeCountRafs.push(rafId);
  }

  let revealObserver = null;
  let countObserver = null;

  function teardownObservers() {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    if (countObserver) {
      countObserver.disconnect();
      countObserver = null;
    }
  }

  function setupObservers() {
    teardownObservers();

    if (isMotionReduced() || !('IntersectionObserver' in window)) {
      document.documentElement.classList.remove('js-animations-ready');
      reveals.forEach((el) => el.classList.add('is-visible'));
      resetMotionState();
      return;
    }

    document.documentElement.classList.add('js-animations-ready');

    // ללא unobserve: בכניסה למסך מוסיף is-visible, וביציאה מתחת לחלק התחתון (גלילה למעלה) מסיר מיד ללא אנימציה
    revealObserver = new IntersectionObserver(
      (entries) => {
        if (isMotionReduced()) return;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
          } else if (entry.boundingClientRect.top > 0) {
            entry.target.classList.remove('is-visible');
          }
        });
      },
      { threshold: 0.01 }
    );
    reveals.forEach((el) => revealObserver.observe(el));

    if (countUpEls.length > 0) {
      countObserver = new IntersectionObserver(
        (entries) => {
          if (isMotionReduced()) return;
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              animateCountUp(entry.target);
            } else if (entry.boundingClientRect.top > 0) {
              cancelElementCountUp(entry.target);
              entry.target.dataset.counted = 'false';
              const suffix = entry.target.getAttribute('data-count-suffix') || '';
              entry.target.textContent = `0${suffix}`;
            }
          });
        },
        { threshold: 0.05 }
      );
      countUpEls.forEach((el) => countObserver.observe(el));
    }
  }

  setupObservers();

  onMotionPreferenceChanged = () => {
    if (isMotionReduced()) {
      teardownObservers();
      document.documentElement.classList.remove('js-animations-ready');
      reveals.forEach((el) => el.classList.add('is-visible'));
      resetMotionState();
    } else {
      setupObservers();
      syncScrollEffects();
    }
  };

  window.addEventListener('scroll', syncScrollEffects, { passive: true });
  window.addEventListener('resize', syncScrollEffects, { passive: true });
  if (typeof motionMediaQuery.addEventListener === 'function') {
    motionMediaQuery.addEventListener('change', onMotionPreferenceChanged);
  }
  updateScrollEffects();

  /* ========================================================================
     6. עדכון שנה אוטומטי בפוטר
     ======================================================================== */
  const yearEl = document.getElementById('current-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
