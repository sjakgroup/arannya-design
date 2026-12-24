(function () {
  document.documentElement.lang = 'en-GB';
  const dateValueDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const dateValueAsDateDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'valueAsDate');
  const dateValueAsNumberDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'valueAsNumber');

  function isValidIsoDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1])
      && date.getUTCMonth() === Number(match[2]) - 1
      && date.getUTCDate() === Number(match[3]);
  }

  function toDisplayDate(value) {
    if (!isValidIsoDate(value)) return '';
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  function toIsoDate(value) {
    const input = String(value || '').trim();
    if (!input) return '';
    let match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input);
    if (match) {
      const iso = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      return isValidIsoDate(iso) ? iso : null;
    }
    match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input);
    if (match) {
      const iso = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
      return isValidIsoDate(iso) ? iso : null;
    }
    return null;
  }

  function getIsoValue(input) {
    return dateValueDescriptor.get.call(input);
  }

  function setIsoValue(input, value) {
    dateValueDescriptor.set.call(input, value);
  }

  function setDisplayValue(displayInput, isoValue) {
    displayInput.value = toDisplayDate(isoValue);
    displayInput.setCustomValidity('');
  }

  function enhance(input) {
    if (input.dataset.ddmmyyyyEnhanced === 'true' || !input.parentNode) return;
    input.dataset.ddmmyyyyEnhanced = 'true';
    input.lang = 'en-GB';

    const originalId = input.id;
    const display = document.createElement('input');
    display.type = 'text';
    display.className = input.className;
    display.style.cssText = input.style.cssText;
    display.style.width = '100%';
    display.style.boxSizing = 'border-box';
    display.placeholder = 'DD/MM/YYYY';
    display.inputMode = 'numeric';
    display.autocomplete = 'off';
    display.setAttribute('aria-label', input.getAttribute('aria-label') || 'Date (DD/MM/YYYY)');
    display.setAttribute('data-date-format-display', '');
    if (originalId) display.id = `${originalId}-ddmmyyyy`;
    if (input.required) display.required = true;
    if (input.readOnly) display.readOnly = true;
    if (input.disabled) display.disabled = true;

    const wrapper = document.createElement('span');
    wrapper.className = 'date-format-control';
    const computedWidth = getComputedStyle(input).width;
    if (input.style.width) wrapper.style.width = input.style.width;
    else if (computedWidth && computedWidth !== 'auto') wrapper.style.width = computedWidth;

    const pickerButton = document.createElement('button');
    pickerButton.type = 'button';
    pickerButton.className = 'date-format-picker';
    pickerButton.title = 'Choose date';
    pickerButton.setAttribute('aria-label', 'Choose date');
    pickerButton.innerHTML = '<i class="fas fa-calendar-days" aria-hidden="true"></i>';
    pickerButton.disabled = input.disabled || input.readOnly;

    const labels = originalId
      ? [...document.querySelectorAll('label[for]')].filter(label => label.htmlFor === originalId)
      : [];
    labels.forEach(label => {
      label.htmlFor = display.id;
    });

    const parent = input.parentNode;
    parent.insertBefore(wrapper, input);
    wrapper.append(display, pickerButton, input);
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.required = false;
    input.classList.add('date-format-native');

    function syncDisplay() {
      const isoValue = getIsoValue(input);
      setDisplayValue(display, isoValue);
    }

    if (dateValueDescriptor?.get && dateValueDescriptor?.set) {
      Object.defineProperty(input, 'value', {
        configurable: true,
        get() {
          return dateValueDescriptor.get.call(this);
        },
        set(value) {
          dateValueDescriptor.set.call(this, value);
          syncDisplay();
        }
      });
    }

    [[dateValueAsDateDescriptor, 'valueAsDate'], [dateValueAsNumberDescriptor, 'valueAsNumber']]
      .forEach(([descriptor, property]) => {
        if (!descriptor?.get || !descriptor?.set) return;
        Object.defineProperty(input, property, {
          configurable: true,
          get() {
            return descriptor.get.call(this);
          },
          set(value) {
            descriptor.set.call(this, value);
            syncDisplay();
          }
        });
      });

    function applyDisplayValue() {
      const isoValue = toIsoDate(display.value);
      if (isoValue === null) {
        display.setCustomValidity('Enter a valid date as DD/MM/YYYY.');
        return false;
      }
      if (isoValue && input.min && isoValue < input.min) {
        display.setCustomValidity(`Date must be on or after ${toDisplayDate(input.min)}.`);
        return false;
      }
      if (isoValue && input.max && isoValue > input.max) {
        display.setCustomValidity(`Date must be on or before ${toDisplayDate(input.max)}.`);
        return false;
      }
      display.setCustomValidity('');
      const previous = getIsoValue(input);
      setIsoValue(input, isoValue);
      if (previous !== isoValue) {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }

    display.addEventListener('input', applyDisplayValue);
    display.addEventListener('change', () => {
      if (applyDisplayValue()) syncDisplay();
    });
    display.addEventListener('blur', () => {
      if (applyDisplayValue()) syncDisplay();
    });
    pickerButton.addEventListener('click', () => {
      if (input.disabled || input.readOnly) return;
      try {
        if (typeof input.showPicker === 'function') input.showPicker();
        else {
          input.focus();
          input.click();
        }
      } catch (error) {
        input.focus();
        input.click();
      }
    });
    input.addEventListener('input', syncDisplay);
    input.addEventListener('change', syncDisplay);
    input.addEventListener('invalid', event => {
      event.preventDefault();
      display.focus();
      display.reportValidity();
    });
    input.addEventListener('reset', syncDisplay);
    if (input.form) {
      input.form.addEventListener('reset', () => window.setTimeout(syncDisplay, 0));
    }

    syncDisplay();
  }

  function enhanceWithin(node) {
    if (!(node instanceof Element || node instanceof Document)) return;
    if (node instanceof Element && node.matches('input[type="date"]')) enhance(node);
    node.querySelectorAll('input[type="date"]').forEach(enhance);
  }

  enhanceWithin(document);
  new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === 'attributes') {
        const input = record.target;
        if (input.dataset.ddmmyyyyEnhanced !== 'true') return;
        const wrapper = input.closest('.date-format-control');
        const display = wrapper?.querySelector('[data-date-format-display]');
        const pickerButton = wrapper?.querySelector('.date-format-picker');
        if (display) {
          display.disabled = input.disabled;
          display.readOnly = input.readOnly;
          display.required = input.required;
        }
        if (pickerButton) pickerButton.disabled = input.disabled || input.readOnly;
        return;
      }
      record.addedNodes.forEach(enhanceWithin);
    });
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['disabled', 'readonly', 'required', 'type'],
    childList: true,
    subtree: true
  });
})();
