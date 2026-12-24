(function() {
  'use strict';

  const sections = [
    {
      id: 'step-0-capacity',
      title: 'Step 0 — Capacity & Target Offer',
      summary: 'Set monthly offer targets against active manufacturing capacity before accepting demand.',
      actions: [
        'Open Capacity Planner and choose the manufacturing unit and planning period. Unit, buyer, and department choices come from the configured masters.',
        'Review active machines, operating hours, working days, efficiency, and existing booked demand. Enter buyer/department monthly offered-piece targets where permitted, then save the offer.',
        'Use the bulk target preview for proposed buyer/style references, quantity, and SAM. Review the projected minute balance before confirming any booking.'
      ],
      formulas: [
        'Monthly factory SAM-minute capacity = active machines × hours per day × 60 × working days per month × efficiency ratio.',
        'Proposed booking minutes = target quantity in pieces × SAM minutes per piece.',
        'The offer dashboard compares saved offered pieces with booked pieces and active enquiries. Its capacity benchmark may estimate offered pieces as daily stitching capacity × 26 days × months in view.'
      ],
      guardrails: [
        'A valid capacity comparison needs active unit master values and a usable SAM for confirmed bookings. Missing data is shown as unavailable; do not treat it as zero capacity.',
        'A bulk booking preview is not itself a saved order or Factory Allocation. Confirm the order/allocation in the next workflow step.'
      ],
      outputs: [
        'Monthly offer and coverage view, including booked demand, enquiries, and capacity shortfall/overage.',
        'A preview of proposed pieces and SAM minutes before booking.'
      ]
    },
    {
      id: 'step-1-factory-allocation',
      title: 'Step 1 — Factory Allocation',
      summary: 'Create or review the allocation batch for a confirmed style order and its PO/color quantity.',
      actions: [
        'Open Production Plan Vs Allocation → Factory Allocation. Find the confirmed style/order using the available filters.',
        'Allocate the intended quantity to the correct manufacturing unit. For a split, create a batch for the split quantity and keep the remaining quantity unallocated.',
        'Verify the buyer, style, PO/color, allocated quantity, and dates before moving to line placement.'
      ],
      formulas: [
        'Unallocated balance = order/PO-color quantity − sum of active allocated quantities.'
      ],
      guardrails: [
        'Never allocate more than the remaining order or PO/color quantity.',
        'Company and unit scope comes from the signed-in profile and selected unit. Select the intended unit; do not assume a default.',
        'Use the current allocation record and its UUID when linking later steps; do not identify a batch by a typed factory or line name.'
      ],
      outputs: [
        'A traceable Factory Allocation batch and the remaining Unallocated Styles quantity.'
      ]
    },
    {
      id: 'step-2-line-placement',
      title: 'Step 2 — Allocate Factory, Floor & Lines',
      summary: 'Place each allocated batch on valid factory-master floors and lines, with a working schedule.',
      actions: [
        'Open the allocation action for the batch, then choose its manufacturing unit, floor, and one or more available lines from the master data.',
        'Set the allocated split quantity, start date, daily output, working hours, and applicable working-day rules.',
        'Review the line/date preview and resolve any overlap or capacity warning before saving.'
      ],
      formulas: [
        'Line end date is estimated from the batch quantity, scheduled working days, daily output, and configured learning/ramp schedule.',
        'A split batch is scheduled independently; the quantity remaining outside the split stays in Unallocated Styles.'
      ],
      guardrails: [
        'Select the manufacturing unit before saving. Floor/line options must belong to that unit and come from configured masters.',
        'Check the selected line and date range for conflicts. Sunday and holiday inclusion follows the saved schedule settings.'
      ],
      outputs: [
        'A factory/floor/line assignment with a dated production window and an updated unallocated balance.'
      ]
    },
    {
      id: 'step-3-manpower',
      title: 'Step 3 — Manpower Plan',
      summary: 'Record staffing, role counts, rates, and the planned quantity for the allocated batch.',
      actions: [
        'Open Add/Edit Manpower Plan for the correct allocation and selected unit.',
        'Enter the planned quantity and the required role/headcount and cost inputs. Review the displayed daily and total manpower cost before saving.',
        'After the Manpower Plan is saved, continue into Create Production Plan; confirm the allocation and schedule context carried forward.'
      ],
      formulas: [
        'Total planned manpower = sum of the saved role headcounts.',
        'Daily manpower cost = sum of (role headcount × that role’s configured daily rate), when the required rates are available.',
        'Manpower cost per piece = planned total manpower cost ÷ planned quantity.'
      ],
      guardrails: [
        'Keep the manpower plan quantity within the allocation quantity.',
        'Role designations and rates are selected from configured masters. Missing rates should be resolved rather than silently treated as a valid cost.',
        'Do not create a second plan for the same allocation to correct a typo; edit the linked plan where available.'
      ],
      outputs: [
        'A saved manpower plan linked to the allocation, with role counts and cost summary.'
      ]
    },
    {
      id: 'step-4-production-plan',
      title: 'Step 4 — Create Production Plan & Submit for Approval',
      summary: 'Calculate the plan from the allocation context and submit the latest calculated version for review.',
      actions: [
        'Check the prefilled style, buyer, PO/color, allocated quantity, factory/floor/lines, manpower, and milestone dates. Correct any source data in its owning step.',
        'Complete production rules such as daily output, SAM, efficiency/ramp, hours, working calendar, and cutting/finishing WIP inputs as applicable.',
        'Click Calculate. Review the daily cutting, sewing, and finishing schedule, milestone dates, labor cost, and cost-per-piece summary.',
        'Click Submit for Approval. A successful submission is saved with Pending Review status and opens Style Plan Approval.'
      ],
      formulas: [
        'Average cost per piece = calculated total labor cost ÷ planned order quantity.',
        'Total labor cost = scheduled daily labor costs summed across the plan’s production days.',
        'Daily output is calculated from the selected output/ramp rules and the saved working calendar; the final day is limited to the remaining quantity.'
      ],
      guardrails: [
        'Submit for Approval is enabled only after Calculate has run on the latest inputs. Editing any input makes the calculated result stale; calculate again.',
        'For a guided plan, Back, close, or leaving the page is blocked until submission. Do not rely on an unsaved calculation.',
        'The submitted record is Pending Review; Calculate alone does not submit or approve a plan.'
      ],
      outputs: [
        'Calculated daily plan, milestones, production-day/calendar-day totals, labor cost, and average cost per piece.',
        'A persisted plan version with an approval request timestamp and Pending Review status.'
      ]
    },
    {
      id: 'step-5-approval',
      title: 'Step 5 — Style Plan Approval & Rollback',
      summary: 'Review the submitted plan, record a decision, and correct an approval decision when authorized.',
      actions: [
        'Open Style Plan Approval and review the plan version, buyer/style, status, View Plan Details, and View PDF.',
        'For Pending Review or Changes Requested plans, choose Approve, Request Changes, or Reject and record the required review comments.',
        'If a plan was approved in error, use Unapprove to return it to Pending Review; use Reject when the decision should be rejection instead.'
      ],
      formulas: [
        'Approval status is a workflow state, not a recalculation: Draft → Pending Review → Approved, Changes Requested, or Rejected.'
      ],
      guardrails: [
        'Only users with the applicable production-planning permission should review or change approval status.',
        'Review the exact plan version before deciding. A changed/revised plan must be submitted and reviewed again.',
        'Approval does not replace checking the downstream Line Plan dates and available line capacity.'
      ],
      outputs: [
        'A reviewable plan PDF/details view and a persisted decision status.',
        'An auditable return to Pending Review through Unapprove when a prior approval needs rollback.'
      ]
    },
    {
      id: 'step-6-line-plan-mis',
      title: 'Step 6 — Line Plan & Daily MIS',
      summary: 'Maintain the approved line schedule, enter daily actuals, and compare actual performance with plan.',
      actions: [
        'Open Line Plan and verify the approved booking, line, monthly date cells, output, hours, and role totals.',
        'Use the date details/inspector to set date-specific shift hours (1–14) and Tailors, Checkers, Helpers, and Press/Finishing counts. Save role edits for that date; Reset Roles removes that date override.',
        'Open Daily Actual Input & MIS for the selected unit/date. Enter actual hours, actual manpower, actual output, and rework; save the daily record.',
        'Review the daily and cumulative MIS, then export the report in the available format for the client/production team.'
      ],
      formulas: [
        'Daily available minutes = active manpower for that date × actual/scheduled hours × 60.',
        'Planned output capacity = round(base 100%-efficiency 8-hour output × hours ÷ 8 × active-role manpower ÷ base-role manpower × efficiency ratio).',
        'Daily wage cost = round(base 8-hour crew cost × hours ÷ 8 × active-role manpower ÷ base-role manpower).',
        'Earned minutes = actual pieces × SAM; actual efficiency = earned minutes ÷ available minutes × 100.',
        'Cost per piece = daily wage cost ÷ pieces produced, shown to two decimal places when output is greater than zero.'
      ],
      guardrails: [
        'A zero-manpower date produces zero planned pieces; any remaining quantity carries forward to later scheduled working days.',
        'Date overrides apply only to their saved booking/date. Reset Roles clears only that date; saved Daily MIS actuals remain authoritative.',
        'Check the selected unit/date before editing or saving. Do not overwrite actuals with plan values.'
      ],
      outputs: [
        'A daily line schedule with hours, role totals, output, cumulative quantity, available minutes, and cost metrics.',
        'Daily and cumulative actual-vs-plan performance, including earned/available minutes, efficiency, output, and cost per piece.',
        'A downloadable MIS report using the export formats enabled in the screen.'
      ]
    },
    {
      id: 'guardrails-outputs',
      title: 'Cross-step Guardrails & Client Outputs',
      summary: 'Use these checks before handing a plan or report to a client.',
      actions: [
        'Verify company and selected-unit scope, buyer/style/PO-color, allocated quantity, and linked manpower plan.',
        'Confirm the latest plan was calculated and submitted, and that the approval status is Approved before presenting it as an approved commitment.',
        'Compare the approved schedule with the live Line Plan and daily actuals before sharing a delivery or cost update.'
      ],
      formulas: [
        'Capacity minutes = machines × hours/day × 60 × working days × efficiency ratio.',
        'Demand minutes = pieces × SAM minutes per piece.',
        'Daily available minutes = manpower × hours × 60.',
        'Daily earned minutes = actual pieces × SAM.',
        'Efficiency % = earned minutes ÷ available minutes × 100.',
        'Cost per piece = daily labor cost ÷ daily pieces; plan average cost per piece = total plan labor cost ÷ planned quantity.'
      ],
      guardrails: [
        'Business data is company-scoped; unit-specific actions require the intended selected manufacturing unit.',
        'Use master-backed buyer, unit, floor, line, role, and rate selections. Never substitute typed names for record selection.',
        'Keep drafts and Pending Review plans clearly labeled. Share the approved plan/version and its PDF, not an unsubmitted calculation.',
        'If required data is unavailable or a save fails, stop and resolve the displayed error before claiming success.'
      ],
      outputs: [
        'Capacity/offer coverage, Factory Allocation split and remaining balance, line placement, and manpower cost summary.',
        'Calculated production-plan milestones and cost metrics, approval decision, and approved plan PDF.',
        'Current Line Plan schedule and Daily MIS export for actual production, efficiency, and cost tracking.'
      ]
    }
  ];

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function listMarkup(items, ordered) {
    if (!items.length) return '';
    const tag = ordered ? 'ol' : 'ul';
    return `<${tag}>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</${tag}>`;
  }

  function sectionSearchText(section) {
    return [
      section.title,
      section.summary,
      ...section.actions,
      ...section.formulas,
      ...section.guardrails,
      ...section.outputs
    ].join(' ').toLocaleLowerCase();
  }

  function sectionMarkup(section) {
    const group = (title, items, ordered) => items.length
      ? `<div class="sop-guide-group"><h4>${escapeHtml(title)}</h4>${listMarkup(items, ordered)}</div>`
      : '';
    return `<article class="sop-guide-section" id="${escapeHtml(section.id)}" tabindex="-1" data-sop-section="${escapeHtml(section.id)}">
      <header><span>${escapeHtml(section.title.split(' — ')[0])}</span><h3>${escapeHtml(section.title)}</h3><p>${escapeHtml(section.summary)}</p></header>
      ${group('Workflow', section.actions, true)}
      ${group('Key formulas', section.formulas, false)}
      ${group('Guardrails', section.guardrails, false)}
      ${group('Client outputs', section.outputs, false)}
    </article>`;
  }

  function markdownDocument() {
    const lines = [
      '# SOP & Workflow Guide',
      '',
      'Standard operating procedure for the end-to-end garment production planning workflow.',
      ''
    ];
    sections.forEach(section => {
      lines.push(`## ${section.title}`, '', section.summary, '');
      const groups = [
        ['Workflow', section.actions],
        ['Key formulas', section.formulas],
        ['Guardrails', section.guardrails],
        ['Client outputs', section.outputs]
      ];
      groups.forEach(([title, items]) => {
        if (!items.length) return;
        lines.push(`### ${title}`, '');
        items.forEach((item, index) => {
          lines.push(title === 'Workflow' ? `${index + 1}. ${item}` : `- ${item}`);
        });
        lines.push('');
      });
    });
    return lines.join('\r\n');
  }

  function downloadMarkdown() {
    const blob = new Blob([markdownDocument()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SOP-Workflow-Guide.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function init() {
    const host = document.getElementById('sop-guide-root');
    if (!host) throw new Error('SOP Guide toolbar host is missing from the dashboard.');

    host.innerHTML = `<button type="button" class="sop-guide-trigger" data-sop-open aria-haspopup="dialog">
      <i class="fas fa-book-open" aria-hidden="true"></i><span>SOP Guide</span>
    </button>
    <dialog class="sop-guide-dialog" data-sop-dialog aria-labelledby="sop-guide-title">
      <header class="sop-guide-header">
        <div><p class="sop-guide-eyebrow">PRODUCTION PLANNING</p><h2 id="sop-guide-title">SOP &amp; Workflow Guide</h2><p>End-to-end operating procedure, formulas, guardrails, and client outputs.</p></div>
        <div class="sop-guide-toolbar" data-sop-toolbar>
          <button type="button" class="sop-guide-action sop-guide-action--primary" data-sop-print><i class="fas fa-file-pdf" aria-hidden="true"></i> Download SOP (PDF / Print)</button>
          <button type="button" class="sop-guide-action" data-sop-markdown><i class="fas fa-download" aria-hidden="true"></i> Download SOP (.md)</button>
          <button type="button" class="sop-guide-close" data-sop-close aria-label="Close SOP Guide">&times;</button>
        </div>
      </header>
      <div class="sop-guide-layout">
        <aside class="sop-guide-sidebar" aria-label="SOP sections">
          <strong>Quick sections</strong>
          <nav data-sop-jumps>${sections.map(section =>
            `<a href="#${escapeHtml(section.id)}" data-sop-jump="${escapeHtml(section.id)}">${escapeHtml(section.title)}</a>`
          ).join('')}</nav>
        </aside>
        <div class="sop-guide-main">
          <label class="sop-guide-search"><span>Search this guide</span><input type="search" data-sop-search placeholder="Search steps, formulas, guardrails..." autocomplete="off"></label>
          <p class="sop-guide-no-results" data-sop-no-results hidden>No SOP sections match this search.</p>
          <main class="sop-guide-content" data-sop-content>${sections.map(sectionMarkup).join('')}</main>
        </div>
      </div>
    </dialog>`;

    const dialog = host.querySelector('[data-sop-dialog]');
    const search = host.querySelector('[data-sop-search]');
    const content = host.querySelector('[data-sop-content]');
    const noResults = host.querySelector('[data-sop-no-results]');
    const jumpLinks = [...host.querySelectorAll('[data-sop-jump]')];

    const closeDialog = () => {
      if (dialog.open) dialog.close();
    };
    const openDialog = () => {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      search.focus();
    };
    const filterSections = query => {
      const normalizedQuery = String(query || '').trim().toLocaleLowerCase();
      let visibleCount = 0;
      sections.forEach(section => {
        const visible = !normalizedQuery || sectionSearchText(section).includes(normalizedQuery);
        const article = content.querySelector(`[data-sop-section="${section.id}"]`);
        const link = host.querySelector(`[data-sop-jump="${section.id}"]`);
        if (article) article.hidden = !visible;
        if (link) link.hidden = !visible;
        if (visible) visibleCount += 1;
      });
      noResults.hidden = visibleCount > 0;
    };
    const printGuide = () => {
      search.value = '';
      filterSections('');
      const previousTitle = document.title;
      const cleanup = () => {
        document.body.classList.remove('sop-guide-print-mode');
        document.title = previousTitle;
        window.removeEventListener('afterprint', cleanup);
      };
      document.title = 'SOP & Workflow Guide';
      document.body.classList.add('sop-guide-print-mode');
      window.addEventListener('afterprint', cleanup, { once: true });
      try {
        window.print();
        window.setTimeout(cleanup, 1000);
      } catch (error) {
        cleanup();
        window.showAppNotification?.(`Print view could not be opened: ${error.message}`, 'error');
      }
    };

    host.querySelector('[data-sop-open]').addEventListener('click', openDialog);
    host.querySelector('[data-sop-close]').addEventListener('click', closeDialog);
    host.querySelector('[data-sop-print]').addEventListener('click', printGuide);
    host.querySelector('[data-sop-markdown]').addEventListener('click', downloadMarkdown);
    search.addEventListener('input', () => filterSections(search.value));
    host.querySelector('[data-sop-jumps]').addEventListener('click', event => {
      const link = event.target.closest('[data-sop-jump]');
      if (!link) return;
      event.preventDefault();
      const section = content.querySelector(`#${link.dataset.sopJump}`);
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      section?.focus({ preventScroll: true });
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) closeDialog();
    });
    dialog.addEventListener('close', () => {
      if (!document.body.classList.contains('sop-guide-print-mode')) {
        search.value = '';
        filterSections('');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
