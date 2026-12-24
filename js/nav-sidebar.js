(function () {
  'use strict';

  var SVG_OPEN = '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var SVG_CLOSE = '</svg>';

  var ICONS = {
    'home': '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/>',
    'management-desk': '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/><path d="M7 9l3 2.5L7 14M13 14h4"/>',
    'style-orders-v2': '<path d="M8 4 3.5 6.5v11L8 20l4-2.5v-11L8 4z"/><path d="M12 6.5 16.5 4 21 6.5v11L16.5 20 12 17.5v-11z"/><path d="M8 4v13M16.5 4v13" opacity=".55"/>',
    'marketing-capacity-plan': '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5"/><path d="M9 2.5h6M12 2.5V5"/><path d="M18.5 7.5l1.8-1.2"/>',
    'ta-tracking': '<rect x="5" y="4" width="14" height="17" rx="1.5"/><path d="M9 4.5V3h6v1.5"/><path d="M8.5 10.5l1.8 1.8 3.4-3.6"/><path d="M8.5 15.5h7M8.5 18.5h5"/>',
    'production-plan-vs-allocation': '<path d="M3 20V10l6-4 6 4v10"/><path d="M15 20V8l6-4v16"/><path d="M3 20h18"/><path d="M7 13h2M7 16h2M13 16h2"/>',
    'documentation-shipping': '<path d="M4 15c2.5 2.5 5.5 2.5 8 0s5.5-2.5 8 0"/><path d="M4 19.5c2.5 2.5 5.5 2.5 8 0s5.5-2.5 8 0" opacity=".6"/><path d="M12 3v8M9.5 8 12 10.5 14.5 8"/><rect x="7" y="4" width="10" height="7" rx="1" transform="rotate(-8 12 7.5)"/>',
    'customers': '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h6M9 11h6M9 15h4"/><path d="M3 8v10a2 2 0 0 0 2 2h14" opacity=".45"/>',
    'masters': '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" opacity=".55"/>',
    'reports': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    'team-management': '<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.6c2.8.3 5 2.2 5 4.9"/>',
    'user-management': '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/><circle cx="18.5" cy="17.5" r="2.5"/><path d="M18.5 16v3M17.4 17.6l1.5 1.5" opacity=".7"/>',
    'role-management': '<path d="M12 3l7.5 3v6c0 4.4-3.2 7.4-7.5 9-4.3-1.6-7.5-4.6-7.5-9V6L12 3z"/><path d="M9 12l2 2 4-4.5"/>',
    'audit-logs': '<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M9.5 8h5M9.5 12h5M9.5 16h3"/><circle cx="16.5" cy="16.5" r="3"/><path d="M18.8 18.8 21 21"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    'expenses': '<rect x="3" y="6" width="18" height="13" rx="1.5"/><path d="M3 10h18"/><path d="M7 15h4"/>',
    'ppc-dashboard': '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3.5 2"/><path d="M12 2.5v1.5M21.5 12H20M12 21.5V20M2.5 12H4" opacity=".6"/>',
    'style-orders': '<path d="M9 4 4.5 6.5v11L9 20l4-2.5v-11L9 4z"/><path d="M13 6.5 17.5 4 22 6.5v11L17.5 20 13 17.5v-11z"/><path d="M9 4v13M17.5 4v13" opacity=".55"/>',
    'task-allocation': '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    'fallback': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" opacity=".5"/>'
  };

  var GROUPS = [
    { before: 'home', label: 'Operations & Planning' },
    { before: 'customers', label: 'Data & Insights' },
    { before: 'user-management', label: 'Administration' }
  ];

  function svgFor(section) {
    var body = ICONS[section] || ICONS.fallback;
    return SVG_OPEN + body + SVG_CLOSE;
  }

  function enhanceItem(item) {
    if (item.dataset.navIconDone === '1') return;
    var section = item.getAttribute('data-section');
    if (!section) return;
    var icon = item.querySelector(':scope > i.fas, :scope > i.fa-solid, :scope > svg.nav-icon');
    if (!icon) return;
    var wrapper = document.createElement('span');
    wrapper.innerHTML = svgFor(section);
    var svg = wrapper.firstElementChild;
    if (svg) {
      icon.replaceWith(svg);
      item.dataset.navIconDone = '1';
    }
  }

  function ensureGroupLabels(list) {
    GROUPS.forEach(function (group) {
      var anchor = list.querySelector(':scope > .nav-item[data-section="' + group.before + '"]');
      if (!anchor) return;
      var prev = anchor.previousElementSibling;
      if (prev && prev.classList && prev.classList.contains('nav-group-label') &&
          prev.textContent.trim() === group.label) return;
      var label = document.createElement('li');
      label.className = 'nav-group-label';
      label.textContent = group.label;
      label.setAttribute('aria-hidden', 'true');
      list.insertBefore(label, anchor);
    });
  }

  function enhanceAll() {
    document.querySelectorAll('.nav-items').forEach(function (list) {
      list.querySelectorAll(':scope > .nav-item[data-section]').forEach(enhanceItem);
      ensureGroupLabels(list);
    });
  }

  function start() {
    enhanceAll();
    document.querySelectorAll('.nav-items').forEach(function (list) {
      if (list.dataset.navSidebarObserved === '1') return;
      list.dataset.navSidebarObserved = '1';
      var scheduled = false;
      new MutationObserver(function () {
        if (scheduled) return;
        scheduled = true;
        setTimeout(function () {
          scheduled = false;
          enhanceAll();
        }, 50);
      }).observe(list, { childList: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
