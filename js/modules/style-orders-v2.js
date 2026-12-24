    (function () {
      const STATUS_TABS = ['Buyer Enquiry', 'Confirm Order', 'Completed Order', 'Drop Order', 'SMS'];

      // Confirmed styles: 3 styles, 35,500 total units, ₹5.88 Cr value (36000*83*8.0 + 48000*83*8.0 + 25000*83*25.0 = ₹5,88,47,000 = ₹5.88 Cr)
      // Plus Active Enquiry style: 92b1a59c-ef65-4cb0-a302-3f32731acee7 / Laxmi Pati / 21011 / Pink Skirt
      const appState = {
        styles: [],
        sizeGroups: [],
        activeStatusTab: 'Confirm Order',
        activeSubTab: 'style-info',
        selectedStyleId: 'order-92b1a59c-ef65-4cb0-a302-3f32731acee7',
        milestoneStyleId: '',
        milestoneStatusFilter: 'All',
        showArchived: false,
        searchQuery: '',
        customer: 'ALL',
        team: 'ALL',
        season: 'ALL',
        product: 'ALL',
        createdBy: 'ALL',
        draftStyle: null
      };

      const dom = {
        toastBanner: document.getElementById('toastBanner'),
        toastMessage: document.getElementById('toastMessage'),
        closeToastBtn: document.getElementById('closeToastBtn'),
        toggleArchivedBtn: document.getElementById('toggleArchivedBtn'),
        archivedDot: document.getElementById('archivedDot'),
        archivedCountBadge: document.getElementById('archivedCountBadge'),
        newStyleBtn: document.getElementById('newStyleBtn'),
        restoreDefaultDataBtn: document.getElementById('restoreDefaultDataBtn'),
        clearAllStylesBtn: document.getElementById('clearAllStylesBtn'),
        exportExcelBtn: document.getElementById('exportExcelBtn'),
        exportPdfBtn: document.getElementById('exportPdfBtn'),
        inlineWorkbenchPanel: document.getElementById('inlineWorkbenchPanel'),
        workbenchPanelTitle: document.getElementById('workbenchPanelTitle'),
        workbenchOrderIdBadge: document.getElementById('workbenchOrderIdBadge'),
        workbenchContextMetaBadge: document.getElementById('workbenchContextMetaBadge'),
        backToListBtn: document.getElementById('backToListBtn'),
        saveAllWorkbenchBtn: document.getElementById('saveAllWorkbenchBtn'),
        collapseWorkbenchBtn: document.getElementById('collapseWorkbenchBtn'),
        wbEditToggleBtn: document.getElementById('wbEditToggleBtn'),
        workbenchStyleSelector: document.getElementById('workbenchStyleSelector'),
        subtabButtons: Array.from(document.querySelectorAll('.workbench-subtab')),
        subtabPanels: Array.from(document.querySelectorAll('.workbench-subpanel')),
        // Style Info inputs
        wbStatusTab: document.getElementById('wbStatusTab'),
        wbOrderId: document.getElementById('wbOrderId'),
        wbCustomer: document.getElementById('wbCustomer'),
        wbStyleNumber: document.getElementById('wbStyleNumber'),
        wbIndentNo: document.getElementById('wbIndentNo'),
        wbDepartment: document.getElementById('wbDepartment'),
        wbProductCategory: document.getElementById('wbProductCategory'),
        wbOrderQuantity: document.getElementById('wbOrderQuantity'),
        wbColor: document.getElementById('wbColor'),
        wbFobPriceEur: document.getElementById('wbFobPriceEur'),
        wbTotalFobEur: document.getElementById('wbTotalFobEur'),
        wbOrderConfirmationDate: document.getElementById('wbOrderConfirmationDate'),
        wbFobDate: document.getElementById('wbFobDate'),
        wbExFactoryDate: document.getElementById('wbExFactoryDate'),
        wbDescription: document.getElementById('wbDescription'),
        wbStyleType: document.getElementById('wbStyleType'),
        wbOrderStage: document.getElementById('wbOrderStage'),
        wbBookingSam: document.getElementById('wbBookingSam'),
        wbCurrencyRateInr: document.getElementById('wbCurrencyRateInr'),
        wbFobPriceInr: document.getElementById('wbFobPriceInr'),
        wbTotalFobInr: document.getElementById('wbTotalFobInr'),
        wbEstPcdDate: document.getElementById('wbEstPcdDate'),
        wbExFactoryDaysHelp: document.getElementById('wbExFactoryDaysHelp'),
        wbPcdCalcHelp: document.getElementById('wbPcdCalcHelp'),
        wbPcdDaysHelp: document.getElementById('wbPcdDaysHelp'),
        wbSeason: document.getElementById('wbSeason'),
        wbTeam: document.getElementById('wbTeam'),
        wbCreatedBy: document.getElementById('wbCreatedBy'),
        wbFabricComposition: document.getElementById('wbFabricComposition'),
        wbFabricGsm: document.getElementById('wbFabricGsm'),
        wbTrimsAccessories: document.getElementById('wbTrimsAccessories'),
        wbConstructionNotes: document.getElementById('wbConstructionNotes'),
        // Color Variants
        colorHelperNote: document.getElementById('colorHelperNote'),
        syncOrderQtyFromColorsBtn: document.getElementById('syncOrderQtyFromColorsBtn'),
        cvTotalColors: document.getElementById('cvTotalColors'),
        cvTotalColorQty: document.getElementById('cvTotalColorQty'),
        cvOrderQty: document.getElementById('cvOrderQty'),
        cvStatusBadge: document.getElementById('cvStatusBadge'),
        newColorName: document.getElementById('newColorName'),
        newColorHex: document.getElementById('newColorHex'),
        newColorQty: document.getElementById('newColorQty'),
        newColorCode: document.getElementById('newColorCode'),
        newColorNotes: document.getElementById('newColorNotes'),
        addColorVariantBtn: document.getElementById('addColorVariantBtn'),
        colorVariantsTableBody: document.getElementById('colorVariantsTableBody'),
        // PO & Size-Wise Delivery
        sizeGroupSelect: document.getElementById('sizeGroupSelect'),
        confirmSizeGroupBtn: document.getElementById('confirmSizeGroupBtn'),
        toggleManageSizeGroupsBtn: document.getElementById('toggleManageSizeGroupsBtn'),
        manageSizeGroupsBox: document.getElementById('manageSizeGroupsBox'),
        closeManageSizeGroupsBtn: document.getElementById('closeManageSizeGroupsBtn'),
        newSizeGroupCode: document.getElementById('newSizeGroupCode'),
        newSizeGroupSizes: document.getElementById('newSizeGroupSizes'),
        saveNewSizeGroupBtn: document.getElementById('saveNewSizeGroupBtn'),
        sizesPreviewText: document.getElementById('sizesPreviewText'),
        addPoShortBtn: document.getElementById('addPoShortBtn'),
        exportPoExcelBtn: document.getElementById('exportPoExcelBtn'),
        purchaseOrdersTableBody: document.getElementById('purchaseOrdersTableBody'),
        addInvoiceBtn: document.getElementById('addInvoiceBtn'),
        shippingInvoicesTableBody: document.getElementById('shippingInvoicesTableBody'),
        refreshDeliveryBtn: document.getElementById('refreshDeliveryBtn'),
        deliveryTrackingTableBody: document.getElementById('deliveryTrackingTableBody'),
        // Milestones
        milestoneStyleSelect: document.getElementById('milestoneStyleSelect'),
        msStatusBadge: document.getElementById('msStatusBadge'),
        msBuyerSeasonLine: document.getElementById('msBuyerSeasonLine'),
        downloadStyleStatusReportBtn: document.getElementById('downloadStyleStatusReportBtn'),
        addMilestoneCheckpointBtn: document.getElementById('addMilestoneCheckpointBtn'),
        msMetaDepartment: document.getElementById('msMetaDepartment'),
        msMetaColor: document.getElementById('msMetaColor'),
        msMetaOrderConf: document.getElementById('msMetaOrderConf'),
        msMetaPcd: document.getElementById('msMetaPcd'),
        msMetaExFob: document.getElementById('msMetaExFob'),
        msFilterPills: Array.from(document.querySelectorAll('.ms-filter-pill')),
        msCountAll: document.getElementById('msCountAll'),
        msCountOverdue: document.getElementById('msCountOverdue'),
        msCountDueSoon: document.getElementById('msCountDueSoon'),
        msCountPending: document.getElementById('msCountPending'),
        msCountCompleted: document.getElementById('msCountCompleted'),
        msSelectAllCheckbox: document.getElementById('msSelectAllCheckbox'),
        msSelectAllLabel: document.getElementById('msSelectAllLabel'),
        msBulkMarkCompletedBtn: document.getElementById('msBulkMarkCompletedBtn'),
        ppmCompleteRatio: document.getElementById('ppmCompleteRatio'),
        ppmShownText: document.getElementById('ppmShownText'),
        ppmReadinessTableBody: document.getElementById('ppmReadinessTableBody'),
        shipmentCompleteRatio: document.getElementById('shipmentCompleteRatio'),
        shipmentShownText: document.getElementById('shipmentShownText'),
        shipmentReadinessTableBody: document.getElementById('shipmentReadinessTableBody'),
        // KPIs, Tabs, Filters & Main Table
        kpiConfirmedOrders: document.getElementById('kpiConfirmedOrders'),
        kpiConfirmedOrdersDelta: document.getElementById('kpiConfirmedOrdersDelta'),
        kpiConfirmedValue: document.getElementById('kpiConfirmedValue'),
        kpiConfirmedValueDelta: document.getElementById('kpiConfirmedValueDelta'),
        kpiConfirmedValueSub: document.getElementById('kpiConfirmedValueSub'),
        kpiConfirmedQty: document.getElementById('kpiConfirmedQty'),
        kpiConfirmedQtyDelta: document.getElementById('kpiConfirmedQtyDelta'),
        kpiConversionRate: document.getElementById('kpiConversionRate'),
        kpiConversionDelta: document.getElementById('kpiConversionDelta'),
        statusTabButtons: Array.from(document.querySelectorAll('.status-tab-btn')),
        activeTabSummary: document.getElementById('activeTabSummary'),
        searchStylesInput: document.getElementById('searchStylesInput'),
        clearSearchBtn: document.getElementById('clearSearchBtn'),
        searchBtn: document.getElementById('searchBtn'),
        resetFiltersBtn: document.getElementById('resetFiltersBtn'),
        filterCustomer: document.getElementById('filterCustomer'),
        filterTeam: document.getElementById('filterTeam'),
        filterSeason: document.getElementById('filterSeason'),
        filterProduct: document.getElementById('filterProduct'),
        filterCreatedBy: document.getElementById('filterCreatedBy'),
        styleOrdersTableBody: document.getElementById('styleOrdersTableBody'),
        emptyOrdersState: document.getElementById('emptyOrdersState')
      };

      let toastTimer = null;

      function showToast(msg) {
        dom.toastMessage.textContent = msg;
        dom.toastBanner.classList.remove('hidden');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          dom.toastBanner.classList.add('hidden');
        }, 3200);
      }

      function escapeHtml(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function formatInt(num) {
        return Number(num || 0).toLocaleString('en-US');
      }

      function formatEur(num) {
        return '€' + Number(num || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }

      function formatInr(num) {
        const val = Number(num || 0);
        return '₹' + val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }

      function formatCompactInr(amount) {
        const val = Number(amount || 0);
        if (val >= 10000000) {
          return `₹${(val / 10000000).toFixed(2)} Cr`;
        }
        return `₹${(val / 100000).toFixed(2)} L`;
      }

      function generateUuid() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
          const r = (Math.random() * 16) | 0;
          const v = c === 'x' ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        });
      }

      // ---------- Supabase data layer ----------
      const V2_PAGE_SIZE = 500;
      const STYLE_STATUS_TO_STAGE = {
        'Buyer Enquiry': 'active-enquiry',
        'Confirm Order': 'confirmed',
        'Completed Order': 'complete',
        'Drop Order': 'dropped',
        'SMS': 'sms'
      };
      const STAGE_TO_STYLE_STATUS = {
        'active-enquiry': 'Buyer Enquiry',
        'active_enquiry': 'Buyer Enquiry',
        'confirmed': 'Confirm Order',
        'complete': 'Completed Order',
        'completed': 'Completed Order',
        'dropped': 'Drop Order',
        'sms': 'SMS'
      };
      const MILESTONE_STATUS_TO_DB = {
        'Completed': 'completed',
        'Done Late': 'completed',
        'Overdue': 'blocked',
        'Due Soon': 'in_progress',
        'Pending': 'pending'
      };

      let sbClient = null;
      let companyId = null;
      let unitId = null;
      let currentUserEmail = '';
      let styleOrderColumns = null;
      let purchaseOrderColumns = null;
      let colorVariantColumns = null;
      let persistTimer = null;
      let persistRunning = false;
      let persistQueued = false;
      let dbStyleOrderIds = new Set();
      let milestoneDefinitions = [];
      let milestoneStatesByKey = {};
      let milestoneLatestComments = {};
      let companyProfiles = [];
      let dataLoaded = false;
      let currentUserId = null;
      let appInvoices = [];
      let appInvoiceItems = [];
      let masterDepartments = [];
      let masterStyleTypes = [];
      let masterSeasons = [];
      let masterTeams = [];
      let masterCustomers = [];
      let masterCustomerDepartments = [];
      let buyerLeadTimeCards = [];
      let customerFobBufferLoadError = '';
      let buyerLeadTimeCardsLoadError = '';
      let deliveryTrackingRows = [];
      let styleInfoEditable = false;

      function getClient() {
        return window.supabaseClient || window.supabase || null;
      }

      async function waitForClient(timeoutMs = 8000) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          const client = getClient();
          if (client && typeof client.from === 'function') return client;
          await new Promise((r) => setTimeout(r, 150));
        }
        return getClient();
      }

      async function loadAllRows(query, label) {
        const rows = [];
        for (let offset = 0; ; offset += V2_PAGE_SIZE) {
          const { data, error } = await query.range(offset, offset + V2_PAGE_SIZE - 1);
          if (error) throw new Error(`Could not load ${label}: ${error.message}`);
          rows.push(...(data || []));
          if (!data || data.length < V2_PAGE_SIZE) return rows;
        }
      }

      function todayISO() {
        return new Date().toISOString().slice(0, 10);
      }

      function parseDisplayDate(value) {
        if (!value) return null;
        const raw = String(value).trim();
        if (!raw || raw === '—') return null;
        if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
        const parsed = new Date(raw);
        if (isNaN(parsed.getTime())) return null;
        return parsed.toISOString().slice(0, 10);
      }

      function formatDisplayDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
        if (isNaN(d.getTime())) return String(iso);
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      }

      function formatDateTime(value) {
        if (!value) return '';
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
      }

      function stageSlugForStatus(statusLabel) {
        return STYLE_STATUS_TO_STAGE[statusLabel] || String(statusLabel || '').trim().toLowerCase().replace(/\s+/g, '-');
      }

      function statusLabelForStage(stage) {
        const key = String(stage || '').trim().toLowerCase();
        return STAGE_TO_STYLE_STATUS[key] || (stage ? String(stage) : 'Buyer Enquiry');
      }

      function statusSelectClass(statusLabel) {
        switch (statusLabel) {
          case 'Confirm Order': return 'border-indigo-300 text-indigo-800';
          case 'Completed Order': return 'border-emerald-300 text-emerald-800';
          case 'Drop Order': return 'border-rose-300 text-rose-700';
          case 'SMS': return 'border-amber-300 text-amber-800';
          default: return 'border-slate-300 text-slate-700';
        }
      }

      async function initSupabase() {
        sbClient = await waitForClient();
        if (!sbClient) {
          showToast('Database connection is unavailable. Check your connection and reload.');
          return false;
        }
        const { data: userData, error: userError } = await sbClient.auth.getUser();
        const user = userData && userData.user;
        if (userError || !user) {
          showToast('You are not signed in. Please sign in on the dashboard first.');
          return false;
        }
        currentUserEmail = user.email || '';
        currentUserId = user.id || null;
        const { data: profile, error: profileError } = await sbClient
          .from('profiles')
          .select('id, company_id')
          .eq('id', user.id)
          .maybeSingle();
        if (profileError) throw new Error(`Could not load your profile: ${profileError.message}`);
        if (!profile || !profile.company_id) {
          showToast('Your account is not linked to an approved company.');
          return false;
        }
        companyId = profile.company_id;
        if (window.tenantContext && typeof window.tenantContext.setProfile === 'function') {
          try { window.tenantContext.setProfile({ company_id: companyId }); } catch (e) { /* tenant optional on this page */ }
        }
        const units = await loadAllRows(
          sbClient.from('units').select('id, name').eq('company_id', companyId).eq('is_active', true).order('name'),
          'manufacturing units'
        );
        unitId = units.length ? units[0].id : null;
        if (unitId && window.tenantContext && typeof window.tenantContext.setSelectedUnitId === 'function') {
          try { window.tenantContext.setSelectedUnitId(unitId); } catch (e) { /* ignore */ }
        }
        return true;
      }

      function rowToStyle(row, meta) {
        const m = meta || {};
        return {
          id: row.id,
          orderId: row.style_order_number || row.id,
          customer: row.customer_name || row.customer || '',
          customerId: row.customer_id || null,
          styleImage: row.style_image || '',
          styleImageBack: row.style_image_back || '',
          styleImageSide: row.style_image_side || '',
          styleNumber: row.style_number || '',
          indentNo: row.indent_no || '',
          department: row.department || '',
          productCategory: row.product_category || '',
          orderQuantity: Number(row.order_quantity ?? row.quantity ?? row.number_of_pcs ?? 0) || 0,
          color: row.color || '',
          fobPriceEur: Number(row.fob_price ?? 0) || 0,
          orderConfirmationDate: row.order_confirmation_date || '',
          orderConfirmedAt: row.order_confirmed_at || '',
          fobDate: row.fob_date || '',
          exFactoryDate: row.ex_factory_date || '',
          description: row.description || '',
          styleType: row.style_type || '',
          orderStage: m.orderStageText || statusLabelForStage(row.order_stage),
          orderStageText: m.orderStageText || '',
          bookingSam: m.bookingSamText || (row.booking_sam != null ? String(row.booking_sam) : ''),
          bookingSamText: m.bookingSamText || '',
          currencyRateInr: Number(row.exchange_rate ?? 83) || 83,
          estPcdDate: row.est_pcd_date || '',
          estimatedGrossMarginPerPcInr: m.estimatedGrossMarginPerPcInr == null
            ? null
            : Number(m.estimatedGrossMarginPerPcInr),
          estPcdDateOverride: m.estPcdDateOverride === true,
          season: row.season || '',
          team: m.team || '',
          createdBy: m.createdBy || currentUserEmail,
          status: statusLabelForStage(row.order_stage),
          archived: !!row.is_archived,
          fabricComposition: row.fabric_composition || '',
          fabricGsm: row.fabric_gsm || '',
          trimsAccessories: row.trims_accessories || '',
          constructionNotes: row.construction_notes || '',
          sizeGroupId: m.sizeGroupId || null,
          milestoneMeta: m.milestoneMeta || {},
          colorVariants: [],
          purchaseOrders: [],
          milestones: []
        };
      }

      function milestonePhaseForCategory(category) {
        const c = String(category || '').toLowerCase();
        if (c.includes('ppm') || c.includes('pre') || c.includes('production')) return 'PPM Readiness';
        return 'Shipment Readiness';
      }

      function milestoneTargetDate(def, style) {
        const override = def._state && def._state.target_date_override;
        if (override) return String(override).slice(0, 10);
        const referenceDate = def.date_calculation_reference || def.default_reference_date;
        const referenceValue = referenceDate === 'Order Confirmation Date'
          ? style.orderConfirmationDate
          : referenceDate === 'FOB Date'
            ? style.fobDate
            : style.estPcdDate;
        const baseIso = parseDisplayDate(referenceValue);
        if (!baseIso) return null;
        const d = new Date(baseIso + 'T00:00:00Z');
        const offset = Number(def.default_offset_days || 0);
        d.setUTCDate(d.getUTCDate() + (def.default_direction === 'after' ? offset : -offset));
        return d.toISOString().slice(0, 10);
      }

      function deriveMilestoneStatus(storedStatus, completedOn, targetIso) {
        if (storedStatus === 'completed') {
          if (completedOn && targetIso && completedOn > targetIso) return 'Done Late';
          return 'Completed';
        }
        if (storedStatus === 'blocked') return 'Overdue';
        if (storedStatus === 'in_progress') return 'Due Soon';
        if (targetIso) {
          const today = todayISO();
          if (targetIso < today) return 'Overdue';
          const soon = new Date(today + 'T00:00:00');
          soon.setDate(soon.getDate() + 7);
          if (targetIso <= soon.toISOString().slice(0, 10)) return 'Due Soon';
        }
        return 'Pending';
      }

      function buildMilestonesForStyle(style) {
        return milestoneDefinitions.map((def) => {
          const key = `${style.id}:${def.id}`;
          const state = milestoneStatesByKey[key] || null;
          const targetIso = milestoneTargetDate(def, style);
          const completedOn = state && state.completed_on ? String(state.completed_on).slice(0, 10) : null;
          const assignee = state && state.assignee_user_id
            ? companyProfiles.find((p) => p.id === state.assignee_user_id)
            : null;
          const latestComment = milestoneLatestComments[key] || '';
          const order = Number(def.display_order || 0);
          const referenceDate = def.date_calculation_reference || def.default_reference_date;
          return {
            id: state ? state.id : def.id,
            milestoneDefinitionId: def.id,
            phase: milestonePhaseForCategory(def.category),
            stepBadge: order ? `Step #${order}` : '',
            linkedLabel: referenceDate === 'FOB Date'
              ? 'Linked to FOB'
              : referenceDate === 'Order Confirmation Date'
                ? 'Linked to Order Confirmation'
                : 'Linked to PCD',
            checkpoint: def.name || '',
            owner: assignee ? assignee.email : '',
            department: def.department_name || '',
            targetDate: targetIso ? formatDisplayDate(targetIso) : '—',
            _targetIso: targetIso,
            status: deriveMilestoneStatus(state ? state.status : null, completedOn, targetIso),
            _storedStatus: state ? state.status : 'pending',
            completionDate: completedOn ? formatDisplayDate(completedOn) : '—',
            _completedOn: completedOn,
            notes: latestComment || '',
            selected: false
          };
        });
      }

      async function loadMilestoneData(styleIds) {
        milestoneDefinitions = await loadAllRows(
          sbClient.from('milestone_definitions')
            .select('*')
            .eq('company_id', companyId)
            .eq('is_active', true)
            .order('display_order', { ascending: true }),
          'milestone definitions'
        );
        milestoneStatesByKey = {};
        milestoneLatestComments = {};
        if (styleIds.length && milestoneDefinitions.length) {
          const states = await loadAllRows(
            sbClient.from('style_milestone_states')
              .select('*')
              .eq('company_id', companyId)
              .in('style_order_id', styleIds),
            'style milestone states'
          );
          states.forEach((st) => {
            milestoneStatesByKey[`${st.style_order_id}:${st.milestone_definition_id}`] = st;
          });
          const events = await loadAllRows(
            sbClient.from('style_milestone_events')
              .select('style_order_id, milestone_definition_id, comment, created_at')
              .eq('company_id', companyId)
              .in('style_order_id', styleIds)
              .order('created_at', { ascending: false }),
            'style milestone events'
          );
          events.forEach((ev) => {
            const key = `${ev.style_order_id}:${ev.milestone_definition_id}`;
            if (!(key in milestoneLatestComments) && ev.comment) {
              milestoneLatestComments[key] = ev.comment;
            }
          });
        }
        companyProfiles = await loadAllRows(
          sbClient.from('profiles').select('id, email').eq('company_id', companyId),
          'company profiles'
        );
      }

      async function loadFromSupabase() {
        if (!sbClient || !companyId) return false;
        const [orderRows, groupRows] = await Promise.all([
          loadAllRows(
            sbClient.from('style_orders').select('*').eq('company_id', companyId).order('created_at', { ascending: false }),
            'style orders'
          ),
          loadAllRows(
            sbClient.from('size_groups').select('id, name, sizes, is_active').eq('company_id', companyId).eq('is_active', true).order('name'),
            'size groups'
          )
        ]);
        if (orderRows.length) {
          styleOrderColumns = new Set(Object.keys(orderRows[0]));
        }
        // Always allow style image columns through pickColumns — they may be absent
        // from orderRows[0] keys on older rows but the columns exist in the table.
        ['style_image', 'style_image_back', 'style_image_side'].forEach((c) => {
          if (styleOrderColumns) styleOrderColumns.add(c);
        });
        dbStyleOrderIds = new Set(orderRows.map((r) => r.id));

        const styleIds = orderRows.map((r) => r.id);
        const [colorRows, poRows] = styleIds.length
          ? await Promise.all([
              loadAllRows(
                sbClient.from('color_variants').select('*').in('style_order_id', styleIds).order('created_at', { ascending: true }),
                'color variants'
              ),
              loadAllRows(
                sbClient.from('purchase_orders').select('*').eq('company_id', companyId).in('style_order_id', styleIds).order('created_at', { ascending: true }),
                'purchase orders'
              )
            ])
          : [[], []];
        if (poRows.length) purchaseOrderColumns = new Set(Object.keys(poRows[0]));
        if (colorRows.length) colorVariantColumns = new Set(Object.keys(colorRows[0]));

        // Legacy PO size-wise quantities live in po_delivery_schedules.size_quantities
        // (written by the classic Style Orders screen) — load them so V2 shows the same qty.
        let schedByPo = {};
        try {
          const poIdsAll = poRows.map((p) => p.id).filter(Boolean);
          if (poIdsAll.length) {
            const schedRows = await loadAllRows(
              sbClient.from('po_delivery_schedules').select('*').eq('company_id', companyId).in('purchase_order_id', poIdsAll),
              'po delivery schedules'
            );
            schedRows.forEach((sc) => {
              (schedByPo[sc.purchase_order_id] = schedByPo[sc.purchase_order_id] || []).push(sc);
            });
          }
        } catch (schedErr) {
          console.warn('[StyleOrdersV2] Could not load po_delivery_schedules:', schedErr.message);
          schedByPo = {};
        }

        await loadMilestoneData(styleIds);

        try {
          const invoiceRows = await loadAllRows(
            sbClient.from('invoices').select('*').eq('company_id', companyId).order('created_at', { ascending: false }),
            'shipping invoices'
          );
          appInvoices = invoiceRows || [];
          const invoiceIds = appInvoices.map((r) => r.id).filter(Boolean);
          if (invoiceIds.length) {
            appInvoiceItems = await loadAllRows(
              sbClient.from('invoice_items').select('*').in('invoice_id', invoiceIds),
              'invoice items'
            ) || [];
          } else {
            appInvoiceItems = [];
          }
        } catch (invErr) {
          appInvoices = [];
          appInvoiceItems = [];
          showToast(`Could not load shipping invoices: ${invErr.message}`);
        }

        const colorsByStyle = {};
        colorRows.forEach((cv) => {
          const name = cv.color_name || cv.color || cv.name || '';
          (colorsByStyle[cv.style_order_id] = colorsByStyle[cv.style_order_id] || []).push({
            id: cv.id,
            name,
            hex: cv.hex_color || '#e2e8f0',
            pantone: cv.color_code || '',
            notes: cv.notes || '',
            quantity: Number(cv.quantity || 0) || 0
          });
        });
        const posByStyle = {};
        poRows.forEach((po) => {
          const detail = po.v2_detail || {};
          const scheds = schedByPo[po.id] || [];

          let sizeQtys = detail.sizeQtys || {};
          if (!Object.keys(sizeQtys).length && scheds.length) {
            const agg = {};
            scheds.forEach((sc) => {
              Object.entries(sc.size_quantities || {}).forEach(([sz, qty]) => {
                agg[sz] = (agg[sz] || 0) + Number(qty || 0);
              });
            });
            sizeQtys = agg;
          }

          let deliveries = Array.isArray(detail.deliveries) ? detail.deliveries : [];
          if (!deliveries.length && scheds.length) {
            deliveries = scheds.map((sc) => ({
              id: sc.id,
              color: sc.color || '',
              deliveryDate: sc.delivery_date || '',
              location: sc.location || '',
              quantity: sc.total_quantity != null ? Number(sc.total_quantity) : null,
              sizeQtys: sc.size_quantities || {}
            }));
          }

          (posByStyle[po.style_order_id] = posByStyle[po.style_order_id] || []).push({
            id: po.id,
            poNumber: po.po_number || '',
            fobDate: po.fob_date || '',
            currency: po.currency || 'EUR',
            expanded: !!detail.expanded,
            sizeQtys,
            sizePrices: po.size_prices || detail.sizePrices || {},
            deliveries
          });
        });

        appState.sizeGroups = groupRows.map((g) => ({
          id: g.id,
          code: g.name || '',
          sizes: Array.isArray(g.sizes) ? g.sizes : []
        })).filter((g) => g.code && g.sizes.length);

        appState.styles = orderRows.map((row) => {
          const s = rowToStyle(row, row.merchandising_meta || {});
          s.colorVariants = colorsByStyle[row.id] || [];
          s.purchaseOrders = posByStyle[row.id] || [];
          s.milestones = buildMilestonesForStyle(s);
          return s;
        });

        if (appState.milestoneStyleId && !appState.styles.some((s) => s.id === appState.milestoneStyleId)) {
          appState.milestoneStyleId = '';
        }
        await loadMasterOptions();
        dataLoaded = true;
        return true;
      }

      async function loadMasterOptions() {
        masterDepartments = [];
        masterStyleTypes = [];
        masterSeasons = [];
        masterTeams = [];
        masterCustomers = [];
        buyerLeadTimeCards = [];
        customerFobBufferLoadError = '';
        buyerLeadTimeCardsLoadError = '';
        if (sbClient && companyId) {
          try {
            masterDepartments = await loadAllRows(
              sbClient.from('departments').select('id, name, code').eq('company_id', companyId).eq('is_active', true).order('name'),
              'departments'
            );
          } catch (depErr) {
            console.warn('[StyleOrdersV2] Could not load departments master:', depErr.message);
          }
          try {
            masterStyleTypes = await loadAllRows(
              sbClient.from('style_types').select('id, code, name, production_lead_time, display_order').eq('company_id', companyId).eq('status', 'active').order('display_order'),
              'style types'
            );
          } catch (stErr) {
            console.warn('[StyleOrdersV2] Could not load style types master:', stErr.message);
          }
          try {
            masterSeasons = await loadAllRows(
              sbClient.from('seasons').select('id, name, customer_id').eq('company_id', companyId).order('name'),
              'seasons'
            );
          } catch (seasonErr) {
            console.warn('[StyleOrdersV2] Could not load seasons master:', seasonErr.message);
          }
          try {
            masterTeams = await loadAllRows(
              sbClient.from('team_groups').select('id, name, is_active').eq('company_id', companyId).order('name'),
              'team groups'
            );
          } catch (teamErr) {
            console.warn('[StyleOrdersV2] Could not load team groups master:', teamErr.message);
          }
          try {
            masterCustomers = await loadAllRows(
              sbClient.from('customers').select('id, code, name, currency, is_active, fob_buffer_days').eq('company_id', companyId).order('name'),
              'customers'
            );
          } catch (custErr) {
            customerFobBufferLoadError = custErr.message || 'Customer data could not be loaded.';
            console.warn('[StyleOrdersV2] Could not load customers master:', custErr.message);
          }
          try {
            masterCustomerDepartments = await loadAllRows(
              sbClient.from('customer_departments').select('id, customer_id, code, name, is_active').eq('company_id', companyId).order('name'),
              'customer departments'
            );
          } catch (cdErr) {
            console.warn('[StyleOrdersV2] Could not load customer departments:', cdErr.message);
          }
          try {
            const parentMilestonesApi = window.parent && window.parent.milestonesApi;
            if (!parentMilestonesApi || typeof parentMilestonesApi.load !== 'function') {
              throw new Error('Buyer milestone templates are unavailable.');
            }
            const milestoneData = await parentMilestonesApi.load({ seedDefaults: false });
            if (!milestoneData || !Array.isArray(milestoneData.cards)) {
              throw new Error('Buyer milestone templates returned invalid data.');
            }
            buyerLeadTimeCards = milestoneData.cards;
          } catch (milestoneErr) {
            buyerLeadTimeCardsLoadError = milestoneErr.message || 'Buyer milestone templates could not be loaded.';
            console.warn('[StyleOrdersV2] Could not load buyer milestone templates:', buyerLeadTimeCardsLoadError);
          }
        }
        populateMasterSelects();
      }

      function populateDepartmentOptions(customerId, preserveValue) {
        if (!dom.wbDepartment) return;
        const cur = preserveValue !== undefined ? preserveValue : dom.wbDepartment.value;
        const list = customerId
          ? masterCustomerDepartments.filter((d) => d.customer_id === customerId && d.is_active !== false)
          : [];
        dom.wbDepartment.innerHTML =
          `<option value="">${customerId ? 'Select department' : 'Select customer first'}</option>` +
          list
            .map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}${d.code ? ` (${escapeHtml(d.code)})` : ''}</option>`)
            .join('');
        dom.wbDepartment.value = cur;
      }

      function ensureSelectOption(sel, value) {
        if (!sel || !value) return;
        if (Array.from(sel.options).some((o) => o.value === value)) return;
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = value;
        sel.appendChild(opt);
      }

      function populateMasterSelects() {
        if (dom.wbCustomer) {
          const cur = dom.wbCustomer.value;
          dom.wbCustomer.innerHTML =
            '<option value="">Select customer</option>' +
            masterCustomers
              .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}${c.code ? ` (${escapeHtml(c.code)})` : ''}</option>`)
              .join('');
          dom.wbCustomer.value = cur;
        }
        populateDepartmentOptions(dom.wbCustomer ? dom.wbCustomer.value : '', dom.wbDepartment ? dom.wbDepartment.value : '');
        if (dom.wbStyleType) {
          const cur = dom.wbStyleType.value;
          dom.wbStyleType.innerHTML =
            '<option value="">Select style type</option>' +
            masterStyleTypes
              .map((t) => `<option value="${escapeHtml(t.code)}">${escapeHtml(t.name)}${t.production_lead_time ? ` — ${escapeHtml(String(t.production_lead_time))} days` : ''}</option>`)
              .join('');
          dom.wbStyleType.value = cur;
        }
        if (dom.wbSeason) {
          const cur = dom.wbSeason.value;
          dom.wbSeason.innerHTML =
            '<option value="">Select season</option>' +
            masterSeasons
              .filter((s) => s.name)
              .map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`)
              .join('');
          dom.wbSeason.value = cur;
        }
        if (dom.wbTeam) {
          const cur = dom.wbTeam.value;
          dom.wbTeam.innerHTML =
            '<option value="">Select team</option>' +
            masterTeams
              .filter((t) => t.is_active !== false)
              .map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`)
              .join('');
          dom.wbTeam.value = cur;
        }
      }

      function setSelectValuePreserve(sel, value) {
        if (!sel) return;
        sel.value = value || '';
        if (value && sel.value !== value) ensureSelectOption(sel, value);
        if (value) sel.value = value;
      }

      function pickColumns(payload, knownCols) {
        if (!knownCols) return payload;
        const out = {};
        Object.keys(payload).forEach((k) => {
          if (knownCols.has(k) || k === 'id') out[k] = payload[k];
        });
        return out;
      }

      function styleOrderPayload(s) {
        const meta = {
          team: s.team || '',
          createdBy: s.createdBy || '',
          sizeGroupId: s.sizeGroupId || null,
          orderStageText: s.orderStageText || '',
          bookingSamText: s.bookingSamText || '',
          estimatedGrossMarginPerPcInr: s.estimatedGrossMarginPerPcInr ?? null,
          estPcdDateOverride: s.estPcdDateOverride === true,
          milestoneMeta: s.milestoneMeta || {}
        };
        const payload = {
          id: s.id,
          company_id: companyId,
          style_order_number: s.orderId || s.id,
          customer_name: s.customer || '',
          customer: s.customer || '',
          customer_id: s.customerId || null,
          buyer_name: s.customer || '',
          style_name: s.styleNumber || s.description || 'Style Order',
          style_code: `${s.styleNumber || 'ST-001'}-${String(s.id || '').slice(-6)}`,
          product: s.productCategory || '',
          season: s.season || '',
          department: s.department || '',
          style_number: s.styleNumber || '',
          color: s.color || '',
          product_category: s.productCategory || '',
          style_type: s.styleType || '',
          order_quantity: Number(s.orderQuantity || 0),
          quantity: Number(s.orderQuantity || 0),
          number_of_pcs: Number(s.orderQuantity || 0),
          fob_price: Number(s.fobPriceEur || 0),
          fob_currency: 'EUR',
          exchange_rate: Number(s.currencyRateInr || 0) || 0,
          booking_sam: parseFloat(String(s.bookingSam || '').replace(/[^0-9.]/g, '')) || null,
          order_confirmation_date: s.orderConfirmationDate || null,
          order_confirmed_at: s.orderConfirmedAt || null,
          fob_date: s.fobDate || null,
          est_pcd_date: s.estPcdDate || null,
          ex_factory_date: s.exFactoryDate || null,
          order_stage: stageSlugForStatus(s.status),
          status: s.archived ? 'inactive' : 'active',
          is_archived: !!s.archived,
          description: s.description || '',
          indent_no: s.indentNo || '',
          style_image: s.styleImage || null,
          style_image_back: s.styleImageBack || null,
          style_image_side: s.styleImageSide || null,
          fabric_composition: s.fabricComposition || '',
          fabric_gsm: s.fabricGsm || '',
          trims_accessories: s.trimsAccessories || '',
          construction_notes: s.constructionNotes || '',
          merchandising_meta: meta,
          updated_at: new Date().toISOString()
        };
        if (unitId) payload.unit_id = unitId;
        return payload;
      }

      async function insertRowsWithColumnFallback(table, rows, label) {
        let body = rows;
        for (let attempt = 0; attempt < 6; attempt++) {
          const { error } = await sbClient.from(table).insert(body);
          if (!error) return;
          const msg = error.message || '';
          const colMatch = msg.match(/column "([^"]+)"/i) || msg.match(/'([^']+)' column/i);
          if (colMatch && attempt < 5) {
            const col = colMatch[1];
            body = body.map((r) => {
              const c = { ...r };
              delete c[col];
              return c;
            });
            continue;
          }
          throw new Error(`${label}: ${msg}`);
        }
      }

      async function upsertWithFallback(table, payload, knownCols, label) {
        let body = pickColumns(payload, knownCols);
        for (let attempt = 0; attempt < 4; attempt++) {
          const { error } = await sbClient.from(table).upsert(body, { onConflict: 'id' });
          if (!error) return;
          const msg = error.message || '';
          const colMatch = msg.match(/column "([^"]+)"/i) || msg.match(/'([^']+)' column/i);
          if (colMatch && colMatch[1] in body && attempt < 3) {
            delete body[colMatch[1]];
            continue;
          }
          throw new Error(`${label}: ${msg}`);
        }
      }

      function distributePoSizeQtys(po, deliveries) {
        const sizeQtys = po.sizeQtys || {};
        const sizes = Object.keys(sizeQtys).filter((k) => Number(sizeQtys[k]) > 0);
        if (!sizes.length || !deliveries.length) return deliveries.map(() => ({}));
        const delQtys = deliveries.map((d) => Number(d.quantity) || 0);
        const delTotal = delQtys.reduce((a, b) => a + b, 0);
        return deliveries.map((d, i) => {
          const share = delTotal > 0 ? delQtys[i] / delTotal : 1 / deliveries.length;
          const out = {};
          sizes.forEach((k) => {
            out[k] = Math.round(Number(sizeQtys[k]) * share);
          });
          return out;
        });
      }

      async function flushPersist() {
        if (!sbClient || !companyId || !appState.styles.length && !dbStyleOrderIds.size) {
          persistRunning = false;
          return;
        }
        persistRunning = true;
        try {
          const currentIds = new Set(appState.styles.map((s) => s.id));
          const removedIds = [...dbStyleOrderIds].filter((id) => !currentIds.has(id));
          if (removedIds.length) {
            const poIds = (await loadAllRows(
              sbClient.from('purchase_orders').select('id').eq('company_id', companyId).in('style_order_id', removedIds),
              'purchase orders for deleted styles'
            )).map((r) => r.id);
            if (poIds.length) {
              for (let i = 0; i < poIds.length; i += V2_PAGE_SIZE) {
                const chunk = poIds.slice(i, i + V2_PAGE_SIZE);
                await sbClient.from('po_delivery_schedules').delete().eq('company_id', companyId).in('purchase_order_id', chunk);
                await sbClient.from('po_color_quantities').delete().eq('company_id', companyId).in('po_id', chunk);
              }
              await sbClient.from('purchase_orders').delete().eq('company_id', companyId).in('style_order_id', removedIds);
            }
            await sbClient.from('color_variants').delete().in('style_order_id', removedIds);
            const { error: delErr } = await sbClient.from('style_orders').delete().eq('company_id', companyId).in('id', removedIds);
            if (delErr) throw new Error(`Could not delete style orders: ${delErr.message}`);
            removedIds.forEach((id) => dbStyleOrderIds.delete(id));
          }

          for (const s of appState.styles) {
            await upsertWithFallback('style_orders', styleOrderPayload(s), styleOrderColumns, 'Could not save style order');
            dbStyleOrderIds.add(s.id);

            await sbClient.from('color_variants').delete().eq('style_order_id', s.id);
            if (s.colorVariants.length) {
              const cvRows = s.colorVariants.map((cv) => {
                const row = {
                  id: cv.id,
                  style_order_id: s.id,
                  company_id: companyId,
                  color: cv.name || '',
                  color_name: cv.name || '',
                  color_code: cv.pantone || '',
                  hex_color: cv.hex || null,
                  notes: cv.notes || '',
                  quantity: Number(cv.quantity || 0),
                  status: 'active'
                };
                if (!colorVariantColumns || colorVariantColumns.has('name')) {
                  row.name = cv.name || '';
                }
                return row;
              });
              await insertRowsWithColumnFallback('color_variants', cvRows, 'Could not save color variants');
            }

            const keepPoIds = s.purchaseOrders.map((p) => p.id).filter(Boolean);
            try {
              const { data: existingPos } = await sbClient.from('purchase_orders').select('id').eq('style_order_id', s.id).eq('company_id', companyId);
              const removedPoIds = (existingPos || []).map((r) => r.id).filter((id) => !keepPoIds.includes(id));
              if (removedPoIds.length) {
                const { error: rmPoErr } = await sbClient.from('purchase_orders').delete().in('id', removedPoIds);
                if (rmPoErr) {
                  console.warn('[StyleOrdersV2] Could not delete removed POs (linked to production plans?):', rmPoErr.message);
                }
              }
            } catch (rmPoEx) {
              console.warn('[StyleOrdersV2] Could not check removed POs:', rmPoEx.message);
            }
            if (s.purchaseOrders.length) {
              const group = appState.sizeGroups.find((g) => g.id === s.sizeGroupId) || null;
              const poRows = s.purchaseOrders.map((po) => {
                const payload = {
                  id: po.id,
                  company_id: companyId,
                  style_order_id: s.id,
                  po_number: po.poNumber || '',
                  fob_date: po.fobDate || null,
                  ex_factory_date: po.fobDate || null,
                  currency: po.currency || 'EUR',
                  size_group_id: group ? group.id : null,
                  size_group_sizes: group ? group.sizes : [],
                  size_prices: po.sizePrices || {},
                  total_quantity: (() => {
                    const sq = Object.values(po.sizeQtys || {}).reduce((a, b) => a + Number(b || 0), 0);
                    if (sq > 0) return sq;
                    return (po.deliveries || []).reduce((a, d) => a + Number(d.quantity || 0), 0);
                  })(),
                  v2_detail: {
                    sizeQtys: po.sizeQtys || {},
                    deliveries: po.deliveries || [],
                    expanded: !!po.expanded
                  },
                  updated_at: new Date().toISOString()
                };
                if (unitId) payload.unit_id = unitId;
                return pickColumns(payload, purchaseOrderColumns);
              });
              let { error: poErr } = await sbClient.from('purchase_orders').upsert(poRows, { onConflict: 'id' });
              if (poErr && /unit_id/i.test(poErr.message || '') && poRows.length) {
                poRows.forEach((r) => { delete r.unit_id; });
                ({ error: poErr } = await sbClient.from('purchase_orders').upsert(poRows, { onConflict: 'id' }));
              }
              if (poErr && /duplicate key|pkey/i.test(poErr.message || '')) {
                const conflictIds = poRows.map((r) => r.id).filter(Boolean);
                if (conflictIds.length) {
                  await sbClient.from('purchase_orders').delete().in('id', conflictIds);
                }
                ({ error: poErr } = await sbClient.from('purchase_orders').insert(poRows));
              }
              if (poErr) throw new Error(`Could not save purchase orders: ${poErr.message}`);

              const scheduleRows = [];
              s.purchaseOrders.forEach((po) => {
                const deliveries = Array.isArray(po.deliveries) ? po.deliveries : [];
                const dist = distributePoSizeQtys(po, deliveries);
                deliveries.forEach((del, di) => {
                  const sizeQty = del.sizeQtys && Object.keys(del.sizeQtys).length
                    ? del.sizeQtys
                    : (dist[di] || {});
                  scheduleRows.push({
                    id: crypto.randomUUID(),
                    company_id: companyId,
                    purchase_order_id: po.id,
                    color: del.color || s.color || '',
                    location: del.location || '',
                    delivery_date: del.deliveryDate || null,
                    size_quantities: sizeQty,
                    total_quantity: del.quantity != null
                      ? Number(del.quantity)
                      : Object.values(sizeQty).reduce((a, b) => a + Number(b || 0), 0)
                  });
                });
              });
              const poIdList = s.purchaseOrders.map((p) => p.id);
              await sbClient.from('po_delivery_schedules').delete().eq('company_id', companyId).in('purchase_order_id', poIdList);
              if (scheduleRows.length) {
                for (let i = 0; i < scheduleRows.length; i += V2_PAGE_SIZE) {
                  const { error: schErr } = await sbClient.from('po_delivery_schedules').insert(scheduleRows.slice(i, i + V2_PAGE_SIZE));
                  if (schErr) throw new Error(`Could not save delivery schedules: ${schErr.message}`);
                }
              }

              // Keep po_color_quantities (used by classic screens) in sync: aggregate by PO + color
              await sbClient.from('po_color_quantities').delete().eq('company_id', companyId).in('po_id', poIdList);
              const cqMap = new Map();
              scheduleRows.forEach((r) => {
                const key = `${r.purchase_order_id}|${r.color || ''}`;
                if (!cqMap.has(key)) {
                  cqMap.set(key, { po_id: r.purchase_order_id, color: r.color || '', size_quantities: {}, total_quantity: 0 });
                }
                const agg = cqMap.get(key);
                Object.entries(r.size_quantities || {}).forEach(([sz, qty]) => {
                  agg.size_quantities[sz] = (agg.size_quantities[sz] || 0) + Number(qty || 0);
                });
                agg.total_quantity += Number(r.total_quantity || 0);
              });
              const cqRows = [...cqMap.values()].map((r) => ({
                id: crypto.randomUUID(),
                po_id: r.po_id,
                color: r.color,
                size_quantities: r.size_quantities,
                total_quantity: r.total_quantity,
                company_id: companyId
              }));
              if (cqRows.length) {
                for (let i = 0; i < cqRows.length; i += V2_PAGE_SIZE) {
                  const { error: cqErr } = await sbClient.from('po_color_quantities').insert(cqRows.slice(i, i + V2_PAGE_SIZE));
                  if (cqErr) throw new Error(`Could not save PO color quantities: ${cqErr.message}`);
                }
              }
            }
          }
        } catch (err) {
          console.error('V2 persist error:', err);
          showToast(`Save failed: ${err.message}`);
        } finally {
          persistRunning = false;
          if (persistQueued) {
            persistQueued = false;
            queuePersist();
          }
        }
      }

      function queuePersist() {
        if (persistTimer) clearTimeout(persistTimer);
        persistTimer = setTimeout(() => {
          persistTimer = null;
          if (persistRunning) {
            persistQueued = true;
            return;
          }
          flushPersist();
        }, 800);
      }

      function saveStateToStorage() {
        queuePersist();
      }

      async function persistMilestone(m, style) {
        if (!sbClient || !companyId || !style) return;
        if (persistTimer) {
          clearTimeout(persistTimer);
          persistTimer = null;
          await flushPersist();
        }
        if (!m.milestoneDefinitionId) {
          showToast('This checkpoint is not linked to a milestone definition yet.');
          return;
        }
        if (appState.draftStyle && style.id === appState.draftStyle.id) {
          showToast('Save the new style first to persist milestone changes.');
          return;
        }
        const dbStatus = MILESTONE_STATUS_TO_DB[m.status] || 'pending';
        const completedOn = dbStatus === 'completed'
          ? (parseDisplayDate(m.completionDate) || todayISO())
          : null;
        const ownerEmail = String(m.owner || '').trim().toLowerCase();
        const assignee = ownerEmail && ownerEmail !== 'unassigned' && ownerEmail !== '—'
          ? companyProfiles.find((p) => p.email && p.email.toLowerCase() === ownerEmail)
          : null;
        const commentParts = [];
        const notesText = String(m.notes || '').trim();
        if (notesText && notesText !== '—') commentParts.push(notesText);
        if (ownerEmail && ownerEmail !== 'unassigned' && ownerEmail !== '—' && !assignee) {
          commentParts.push(`Owner: ${m.owner.trim()}`);
        }
        try {
          const { error } = await sbClient.rpc('save_style_milestone_activity', {
            p_company_id: companyId,
            p_unit_id: unitId,
            p_style_order_id: style.id,
            p_milestone_definition_id: m.milestoneDefinitionId,
            p_status: dbStatus,
            p_target_date: m._targetIso || parseDisplayDate(m.targetDate) || null,
            p_target_date_override: parseDisplayDate(m.targetDate),
            p_completed_on: completedOn,
            p_assignee_user_id: assignee ? assignee.id : null,
            p_comment: commentParts.join(' | ').slice(0, 2000)
          });
          if (error) throw new Error(error.message);
          showToast(`Saved milestone "${m.checkpoint}".`);
        } catch (err) {
          console.error('Milestone save error:', err);
          showToast(`Could not save milestone: ${err.message}`);
        }
      }

      async function persistAllMilestones(style) {
        for (const m of style.milestones || []) {
          await persistMilestone(m, style);
        }
      }

      function getActiveStyle() {
        if (appState.draftStyle && appState.selectedStyleId === appState.draftStyle.id) {
          return appState.draftStyle;
        }
        if (!appState.styles.length) return null;
        const found = appState.styles.find((s) => s.id === appState.selectedStyleId);
        if (found) return found;
        appState.selectedStyleId = appState.styles[0].id;
        return appState.styles[0];
      }

      function getMilestoneStyle() {
        if (appState.draftStyle &&
            (appState.milestoneStyleId === appState.draftStyle.id ||
             (!appState.milestoneStyleId && appState.selectedStyleId === appState.draftStyle.id))) {
          appState.milestoneStyleId = appState.draftStyle.id;
          return appState.draftStyle;
        }
        if (!appState.styles.length) return appState.draftStyle || null;
        const explicit = appState.styles.find((s) => s.id === appState.milestoneStyleId);
        if (explicit) return explicit;
        appState.milestoneStyleId = appState.styles[0].id;
        return appState.styles.find((s) => s.id === appState.milestoneStyleId) || appState.styles[0];
      }

      function getVisiblePool() {
        return appState.styles.filter((s) => (appState.showArchived ? true : !s.archived));
      }

      function hasActiveFilterCriteria() {
        return (
          appState.searchQuery.trim() !== '' ||
          appState.customer !== 'ALL' ||
          appState.team !== 'ALL' ||
          appState.season !== 'ALL' ||
          appState.product !== 'ALL' ||
          appState.createdBy !== 'ALL'
        );
      }

      function getFilteredTableStyles() {
        const pool = getVisiblePool();
        const q = appState.searchQuery.trim().toLowerCase();

        return pool.filter((s) => {
          if (s.status !== appState.activeStatusTab) return false;
          if (appState.customer !== 'ALL' && s.customer !== appState.customer) return false;
          if (appState.team !== 'ALL' && s.team !== appState.team) return false;
          if (appState.season !== 'ALL' && s.season !== appState.season) return false;
          if (appState.product !== 'ALL' && s.productCategory !== appState.product) return false;
          if (appState.createdBy !== 'ALL' && s.createdBy !== appState.createdBy) return false;

          if (!q) return true;

          const text = [
            s.orderId,
            s.customer,
            s.styleNumber,
            s.indentNo,
            s.department,
            s.productCategory,
            s.color,
            s.description,
            s.styleType,
            s.orderStage,
            s.season,
            s.team,
            s.createdBy,
            s.status
          ]
            .join(' ')
            .toLowerCase();

          return text.includes(q);
        });
      }

      function syncDropdownFilters() {
        const pool = getVisiblePool();
        const fillSelect = (el, items, current, allLabel) => {
          const unique = Array.from(new Set(items.filter(Boolean))).sort((a, b) => a.localeCompare(b));
          const val = unique.includes(current) ? current : 'ALL';
          el.innerHTML =
            `<option value="ALL">${allLabel}</option>` +
            unique
              .map((u) => `<option value="${escapeHtml(u)}" ${u === val ? 'selected' : ''}>${escapeHtml(u)}</option>`)
              .join('');
          return val;
        };

        appState.customer = fillSelect(dom.filterCustomer, pool.map((s) => s.customer), appState.customer, 'All Customers');
        const teamNames = [
          ...masterTeams.filter((t) => t.is_active !== false).map((t) => t.name),
          ...pool.map((s) => s.team)
        ];
        appState.team = fillSelect(dom.filterTeam, teamNames, appState.team, 'All Teams');
        appState.season = fillSelect(dom.filterSeason, pool.map((s) => s.season), appState.season, 'All Seasons');
        appState.product = fillSelect(dom.filterProduct, pool.map((s) => s.productCategory), appState.product, 'All Products');
        appState.createdBy = fillSelect(dom.filterCreatedBy, pool.map((s) => s.createdBy), appState.createdBy, 'All Created By');

        dom.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilterCriteria());
        dom.restoreDefaultDataBtn.classList.add('hidden');
      }

      function updateKpisAndStatusTabs() {
        const pool = getVisiblePool();
        const archivedTotal = appState.styles.filter((s) => s.archived).length;
        dom.archivedCountBadge.textContent = archivedTotal;
        dom.toggleArchivedBtn.setAttribute('aria-pressed', String(appState.showArchived));

        if (appState.showArchived) {
          dom.toggleArchivedBtn.className =
            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 transition cursor-pointer';
          dom.archivedDot.className = 'w-2 h-2 rounded-full bg-amber-600';
        } else {
          dom.toggleArchivedBtn.className =
            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition cursor-pointer';
          dom.archivedDot.className = 'w-2 h-2 rounded-full bg-slate-400';
        }

        STATUS_TABS.forEach((tab) => {
          const cnt = pool.filter((s) => s.status === tab).length;
          const badge = document.getElementById(`badge-${tab}`);
          if (badge) badge.textContent = cnt;

          const btn = document.getElementById(`tab-${tab}`);
          if (btn) {
            const selected = appState.activeStatusTab === tab;
            btn.setAttribute('aria-selected', String(selected));
            btn.className = selected
              ? 'status-tab-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-700 text-white transition cursor-pointer'
              : 'status-tab-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer';
          }
        });

        if (dom.kpiConfirmedOrders) {
          const activeList = pool.filter((s) => s.status === 'Buyer Enquiry');
          const confirmedList = pool.filter((s) => s.status === 'Confirm Order');
          const confirmedCount = confirmedList.length;
          const confirmedQty = confirmedList.reduce((sum, s) => sum + Number(s.orderQuantity || 0), 0);
          const confirmedInrValue = confirmedList.reduce(
            (sum, s) =>
              sum +
              Number(s.orderQuantity || 0) * Number(s.fobPriceEur || 0) * Number(s.currencyRateInr || 0),
            0
          );
          const conversionRate =
            activeList.length > 0 ? Math.round((confirmedCount / activeList.length) * 100) : confirmedCount > 0 ? 100 : 0;

          dom.kpiConfirmedOrders.textContent = formatInt(confirmedCount);
          dom.kpiConfirmedOrdersDelta.textContent = '↑ 0% from last month';
          dom.kpiConfirmedValue.textContent = formatCompactInr(confirmedInrValue);
          dom.kpiConfirmedValueDelta.textContent = '↑ 0% from last month';
          dom.kpiConfirmedValueSub.textContent = `${formatInt(confirmedQty)} units`;
          dom.kpiConfirmedQty.textContent = formatInt(confirmedQty);
          dom.kpiConfirmedQtyDelta.textContent = '↓ 0 from last week';
          dom.kpiConversionRate.textContent = `${conversionRate}%`;
          dom.kpiConversionDelta.textContent = '↑ 0% from last month';
        }
      }

      function renderOrdersTable() {
        syncDropdownFilters();
        updateKpisAndStatusTabs();

        const rows = getFilteredTableStyles();
        const totalUnits = rows.reduce((acc, s) => acc + Number(s.orderQuantity || 0), 0);
        dom.activeTabSummary.textContent = `${appState.activeStatusTab} Orders: ${rows.length} ${rows.length === 1 ? 'style' : 'styles'} · ${formatInt(totalUnits)} units`;

        if (rows.length === 0) {
          dom.styleOrdersTableBody.innerHTML = '';
          dom.emptyOrdersState.classList.remove('hidden');
          return;
        }

        dom.emptyOrdersState.classList.add('hidden');

        dom.styleOrdersTableBody.innerHTML = rows
          .map((s) => {
            const fobEur = Number(s.fobPriceEur || 0);
            const thumb = s.styleImage
              ? `<img src="${escapeHtml(s.styleImage)}" alt="" class="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0" />`
              : `<span class="inline-block w-9 h-9 rounded-md border border-slate-300 bg-slate-100 shrink-0 flex items-center justify-center text-slate-400 text-[10px] font-bold">NO IMG</span>`;

            return `
              <tr data-row-id="${escapeHtml(s.id)}" class="hover:bg-indigo-50/40 transition-colors cursor-pointer ${s.archived ? 'opacity-65 bg-amber-50/30' : ''}">
                <td class="py-1.5 px-3 whitespace-nowrap font-semibold text-slate-900">
                  <div class="flex items-center gap-2">
                    ${thumb}
                    <div class="min-w-0">
                      <div class="truncate max-w-[140px]">${escapeHtml(s.styleNumber)}</div>
                      ${s.archived ? '<span class="px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold uppercase">Archived</span>' : ''}
                    </div>
                  </div>
                </td>
                <td class="py-1.5 px-2.5 whitespace-nowrap font-semibold text-slate-900">${escapeHtml(s.customer)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap font-bold text-indigo-700">${escapeHtml(s.styleNumber)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap font-mono text-slate-700">${escapeHtml(s.indentNo)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap text-slate-800 font-medium">${escapeHtml(s.description)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap text-slate-700">${escapeHtml(s.productCategory)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap text-right font-bold text-slate-900 tabular-nums">${formatInt(s.orderQuantity)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap text-slate-700">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="inline-block w-2.5 h-2.5 rounded-full border border-slate-300" style="background:${escapeHtml(String(s.color || '#cbd5e1').toLowerCase())}"></span>
                    ${escapeHtml(s.color)}
                  </span>
                </td>
                <td class="py-1.5 px-2.5 whitespace-nowrap tabular-nums text-slate-700">
                  ${escapeHtml(s.orderConfirmationDate)}
                  ${s.orderConfirmedAt ? `<span class="block text-[10px] text-slate-400" title="Actual Confirm Order move timestamp">Moved: ${escapeHtml(formatDateTime(s.orderConfirmedAt))}</span>` : ''}
                </td>
                <td class="py-1.5 px-2.5 whitespace-nowrap tabular-nums text-slate-700">${escapeHtml(s.exFactoryDate)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap text-right tabular-nums font-semibold text-slate-800" title="FOB Price EUR">${formatEur(fobEur)}</td>
                <td class="py-1.5 px-2.5 whitespace-nowrap text-[11px] text-slate-600">${escapeHtml(s.createdBy)}</td>
                <td class="py-1.5 px-3 whitespace-nowrap text-center no-print">
                  <div class="inline-flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      data-row-action="view"
                      data-id="${escapeHtml(s.id)}"
                      title="View style workspace"
                      class="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-700 transition cursor-pointer"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <select
                      data-row-status="${escapeHtml(s.id)}"
                      title="Move to status"
                      class="row-status-select px-1.5 py-1 text-[10px] font-bold rounded-lg border bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 ${statusSelectClass(s.status)}"
                    >
                      ${STATUS_TABS.map((t) => `<option value="${escapeHtml(t)}" ${t === s.status ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                    </select>
                  </div>
                </td>
              </tr>
            `;
          })
          .join('');
      }

      function setSubTab(subtabName) {
        appState.activeSubTab = subtabName;
        dom.subtabButtons.forEach((btn) => {
          const active = btn.dataset.subtab === subtabName;
          btn.setAttribute('aria-selected', String(active));
          btn.className = active
            ? 'workbench-subtab px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-700 text-white transition cursor-pointer'
            : 'workbench-subtab px-3 py-1.5 rounded-md text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 transition cursor-pointer';
        });

        dom.subtabPanels.forEach((panel) => {
          panel.classList.toggle('hidden', panel.id !== `subtab-${subtabName}`);
        });

        if (subtabName === 'color-variants') renderColorVariantsTab();
        if (subtabName === 'po-delivery') renderPoDeliveryTab();
        if (subtabName === 'milestones') renderMilestonesTab();
        if (subtabName === 'costing') renderCostingTab();
        if (subtabName === 'approvals') renderApprovalsTab();
        if (subtabName === 'bom') renderBomTab();
        if (subtabName === 'purchase-order') renderPurchaseOrderTab();
      }

      function openWorkbench(styleId, subtabName = 'style-info') {
        if (styleId) {
          appState.selectedStyleId = styleId;
        } else if (!appState.selectedStyleId && appState.styles.length > 0) {
          appState.selectedStyleId = appState.styles[0].id;
        }
        dom.inlineWorkbenchPanel.classList.remove('hidden');
        const isDraftOpen = !!(appState.draftStyle && appState.selectedStyleId === appState.draftStyle.id);
        document.body.classList.toggle('wb-open', !isDraftOpen);
        populateStyleSelectors();
        loadStyleIntoStyleInfoForm();
        setSubTab(subtabName);
        dom.inlineWorkbenchPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      function closeWorkbench() {
        createNewStyleRecord(true);
      }

      function createNewStyleRecord(silent = false) {
        if (!appState.draftStyle) {
          const newId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid();
          appState.draftStyle = {
            id: newId,
            orderId: `V2-${Date.now().toString(36).toUpperCase()}`,
            customer: '',
            customerId: null,
            styleImage: '',
            styleImageBack: '',
            styleImageSide: '',
            styleNumber: '',
            indentNo: '',
            department: '',
            productCategory: '',
            orderQuantity: 0,
            color: '',
            fobPriceEur: 0,
            orderConfirmationDate: '',
            fobDate: '',
            exFactoryDate: '',
            description: '',
            styleType: '',
            orderStage: '',
            orderStageText: '',
            bookingSam: '',
            bookingSamText: '',
            currencyRateInr: 83,
            estPcdDate: '',
            season: '',
            team: '',
            createdBy: currentUserEmail,
            status: appState.activeStatusTab || 'Buyer Enquiry',
            archived: false,
            fabricComposition: '',
            fabricGsm: '',
            trimsAccessories: '',
            constructionNotes: '',
            colorVariants: [],
            sizeGroupId: appState.sizeGroups.length ? appState.sizeGroups[0].id : null,
            purchaseOrders: [],
            milestoneMeta: {},
            milestones: buildMilestonesForStyle({ id: newId, estPcdDate: '', fobDate: '' })
          };
        }

        appState.selectedStyleId = appState.draftStyle.id;
        dom.inlineWorkbenchPanel.classList.remove('hidden');
        document.body.classList.remove('wb-open');
        populateStyleSelectors();
        loadStyleIntoStyleInfoForm();
        setSubTab('style-info');
        if (!silent) {
          dom.inlineWorkbenchPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
          dom.wbStyleNumber.focus({ preventScroll: true });
          showToast('New style draft opened. Fill the details and click "Save Style Record" to create it.');
        }
      }

      function populateStyleSelectors() {
        const draftOption = appState.draftStyle
          ? `<option value="${escapeHtml(appState.draftStyle.id)}">+ New Style (unsaved)</option>`
          : '';
        const optionsHtml = draftOption + appState.styles
          .map(
            (s) =>
              `<option value="${escapeHtml(s.id)}">${escapeHtml(s.styleNumber)} (${escapeHtml(s.indentNo)} · ${escapeHtml(s.customer)})</option>`
          )
          .join('');

        dom.workbenchStyleSelector.innerHTML = optionsHtml || '<option value="">No styles available</option>';
        if (appState.selectedStyleId) {
          dom.workbenchStyleSelector.value = appState.selectedStyleId;
        }

        dom.milestoneStyleSelect.innerHTML = optionsHtml || '<option value="">No styles available</option>';
        const msStyle = getMilestoneStyle();
        if (msStyle) {
          dom.milestoneStyleSelect.value = msStyle.id;
        }
      }

      function recalculateFobFieldsInForm() {
        const qty = Number(dom.wbOrderQuantity.value || 0);
        const fobEur = Number(dom.wbFobPriceEur.value || 0);
        const rateInr = Number(dom.wbCurrencyRateInr.value || 0);

        const totalEur = qty * fobEur;
        const fobInr = fobEur * rateInr;
        const totalInr = totalEur * rateInr;

        dom.wbTotalFobEur.value = formatEur(totalEur);
        dom.wbFobPriceInr.value = formatInr(fobInr);
        dom.wbTotalFobInr.value = formatInr(totalInr);
      }

      function calendarDayDiff(startDate, endDate) {
        if (!startDate || !endDate) return null;
        const start = new Date(`${startDate}T00:00:00Z`);
        const end = new Date(`${endDate}T00:00:00Z`);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
        return Math.round((end.getTime() - start.getTime()) / 86400000);
      }

      function getApplicableMilestoneOffset(customerId, styleTypeCode, departmentName) {
        const styleType = masterStyleTypes.find((item) => item.code === styleTypeCode);
        if (!customerId || !styleType) return { offsetDays: 0, configured: false };

        const department = masterCustomerDepartments.find((item) =>
          item.customer_id === customerId
          && item.name === departmentName
          && item.is_active !== false
        );
        const matchingCards = buyerLeadTimeCards.filter((card) =>
          card.customer_id === customerId
          && card.style_type_id === styleType.id
          && card.status === 'active'
        );
        const departmentCard = department
          ? matchingCards.find((card) => card.department_id === department.id)
          : null;
        const allDepartmentsCard = matchingCards.find((card) => card.department_id === null);
        const cardsToCheck = departmentCard && departmentCard !== allDepartmentsCard
          ? [departmentCard, allDepartmentsCard].filter(Boolean)
          : [allDepartmentsCard].filter(Boolean);
        const milestoneMatchers = [
          (name) => name.includes('exfactory'),
          (name) => name.includes('preshipment'),
          (name) => name.includes('finalinspection')
        ];

        for (const card of cardsToCheck) {
          const rules = Array.isArray(card.milestones) ? card.milestones : [];
          for (const matchesName of milestoneMatchers) {
            const rule = rules.find((item) =>
              matchesName(String(item.name || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
            );
            if (!rule) continue;
            const offsetDays = Number(rule.offset_days);
            if (!Number.isInteger(offsetDays) || offsetDays < 0) {
              return { error: 'The matching buyer milestone has an invalid day offset.' };
            }
            return { offsetDays, configured: true };
          }
        }
        return { offsetDays: 0, configured: false };
      }

      function recalculateDateFieldsInForm() {
        const fob = dom.wbFobDate.value;
        const conf = dom.wbOrderConfirmationDate.value;
        const status = dom.wbStatusTab ? dom.wbStatusTab.value : '';
        const customerId = dom.wbCustomer ? dom.wbCustomer.value : '';
        const customer = masterCustomers.find((item) => item.id === customerId);
        let exFactory = '';
        let exFactoryHelp = '';

        if (fob && customerFobBufferLoadError) {
          exFactoryHelp = `Customer FOB buffer could not be loaded. Check the connection and ensure migration 082 is applied. ${customerFobBufferLoadError}`;
        } else if (fob && !customer) {
          exFactoryHelp = 'Select a customer to calculate Ex-Factory Date.';
        } else if (fob && buyerLeadTimeCardsLoadError) {
          exFactoryHelp = `Buyer milestone templates could not be loaded. ${buyerLeadTimeCardsLoadError}`;
        } else if (fob && customer) {
          const rawBufferDays = customer.fob_buffer_days;
          const bufferDays = Number(rawBufferDays);
          const milestone = getApplicableMilestoneOffset(
            customer.id,
            dom.wbStyleType ? dom.wbStyleType.value : '',
            dom.wbDepartment ? dom.wbDepartment.value : ''
          );
          if (rawBufferDays === null || rawBufferDays === '' || !Number.isInteger(bufferDays) || bufferDays < 0) {
            exFactoryHelp = 'This customer has no valid FOB buffer. Update the customer record and try again.';
          } else if (milestone.error) {
            exFactoryHelp = milestone.error;
          } else {
            const fobDate = new Date(`${fob}T00:00:00Z`);
            if (!Number.isNaN(fobDate.getTime())) {
              fobDate.setUTCDate(fobDate.getUTCDate() - bufferDays - milestone.offsetDays);
              exFactory = fobDate.toISOString().slice(0, 10);
            }
            exFactoryHelp = `Customer FOB buffer: ${bufferDays} day(s) + buyer milestone: ${milestone.offsetDays} day(s)${milestone.configured ? '' : ' (no matching milestone)'}; calculated from FOB Date.`;
          }
        } else {
          exFactoryHelp = 'Enter a FOB Date and select a customer to calculate Ex-Factory Date.';
        }

        if (dom.wbExFactoryDate) dom.wbExFactoryDate.value = exFactory;
        if (dom.wbOrderStage && status) dom.wbOrderStage.value = status;

        const stMatch = masterStyleTypes.find((t) => t.code === dom.wbStyleType.value);
        const lead = stMatch ? Number(stMatch.production_lead_time) : NaN;
        let pcd = '';
        if (fob && Number.isInteger(lead) && lead > 0) {
          const d = new Date(`${fob}T00:00:00Z`);
          if (!Number.isNaN(d.getTime())) {
            d.setUTCDate(d.getUTCDate() - lead);
            pcd = d.toISOString().slice(0, 10);
          }
        }
        if (dom.wbEstPcdDate) dom.wbEstPcdDate.value = pcd;

        const confToExf = calendarDayDiff(conf, exFactory);
        if (dom.wbExFactoryDaysHelp) {
          dom.wbExFactoryDaysHelp.textContent = exFactory
            ? `${exFactoryHelp} Order confirmation to Ex-Factory: ${confToExf === null ? '—' : `${confToExf} calendar day(s)`}`
            : exFactoryHelp;
        }
        if (dom.wbPcdCalcHelp) {
          dom.wbPcdCalcHelp.textContent = pcd
            ? `Calculated ${lead} days before the FOB / ex-factory date.`
            : 'Select a style type and FOB date to calculate PCD.';
        }
        const confToPcd = calendarDayDiff(conf, pcd);
        if (dom.wbPcdDaysHelp) {
          dom.wbPcdDaysHelp.textContent = confToPcd === null
            ? 'Order confirmation to PCD: —'
            : `Order confirmation to PCD: ${confToPcd} calendar day(s)`;
        }
      }

      function loadStyleIntoStyleInfoForm() {
        const s = getActiveStyle();
        const draftActive = !!(appState.draftStyle && s && s.id === appState.draftStyle.id);
        dom.inlineWorkbenchPanel.classList.toggle('wb-draft-mode', draftActive);
        if (!dom.inlineWorkbenchPanel.classList.contains('hidden')) {
          document.body.classList.toggle('wb-open', !draftActive);
        }
        if (!s) {
          dom.workbenchPanelTitle.textContent = 'Style Info Workbench';
          dom.workbenchOrderIdBadge.textContent = 'Order ID: —';
          dom.workbenchContextMetaBadge.textContent = 'No style selected';
          return;
        }

        syncDraftChrome(draftActive);

        if (draftActive) {
          dom.workbenchPanelTitle.textContent = 'New Style';
          dom.workbenchOrderIdBadge.textContent = 'Order ID: NEW';
          dom.workbenchContextMetaBadge.textContent = 'Unsaved draft';
        } else {
          dom.workbenchPanelTitle.textContent = `Style Info — ${s.styleNumber} (${s.description})`;
          dom.workbenchOrderIdBadge.textContent = `Order ID: ${s.orderId}`;
          dom.workbenchContextMetaBadge.textContent = `Indent #${s.indentNo} · ${s.customer} · ${s.status}`;
        }

        dom.wbStatusTab.value = s.status || 'Buyer Enquiry';
        dom.wbOrderId.value = s.orderId || '';
        const custById = masterCustomers.find((c) => c.id === s.customerId);
        const custByName = masterCustomers.find((c) => c.name === s.customer);
        const activeCustomerId = (custById || custByName || {}).id || s.customerId || '';
        setSelectValuePreserve(dom.wbCustomer, activeCustomerId || s.customer || '');
        populateDepartmentOptions(activeCustomerId, s.department || '');
        setSelectValuePreserve(dom.wbDepartment, s.department || '');
        dom.wbStyleNumber.value = s.styleNumber || '';
        dom.wbIndentNo.value = s.indentNo || '';
        setSelectValuePreserve(dom.wbProductCategory, s.productCategory || '');
        dom.wbOrderQuantity.value = s.orderQuantity ?? 0;
        dom.wbColor.value = s.color || '';
        dom.wbFobPriceEur.value = s.fobPriceEur ?? 0;
        dom.wbOrderConfirmationDate.value = s.orderConfirmationDate || '';
        dom.wbFobDate.value = s.fobDate || '';
        dom.wbExFactoryDate.value = s.exFactoryDate || '';
        dom.wbDescription.value = s.description || '';
        const stStored = s.styleType || '';
        const stMatch = masterStyleTypes.find((t) => t.code === stStored || t.name === stStored);
        setSelectValuePreserve(dom.wbStyleType, stMatch ? stMatch.code : stStored);
        dom.wbOrderStage.value = s.orderStage || '';
        dom.wbBookingSam.value = s.bookingSam || '';
        dom.wbCurrencyRateInr.value = s.currencyRateInr ?? 83;
        dom.wbEstPcdDate.value = s.estPcdDate || '';
        setSelectValuePreserve(dom.wbSeason, s.season || '');
        setSelectValuePreserve(dom.wbTeam, s.team || '');
        dom.wbCreatedBy.value = s.createdBy || '';

        if (dom.wbFabricComposition) dom.wbFabricComposition.value = s.fabricComposition || '';
        if (dom.wbFabricGsm) dom.wbFabricGsm.value = s.fabricGsm || '';
        if (dom.wbTrimsAccessories) dom.wbTrimsAccessories.value = s.trimsAccessories || '';
        if (dom.wbConstructionNotes) dom.wbConstructionNotes.value = s.constructionNotes || '';

        updateStyleImagePreviews(s);
        setStyleInfoEditable(draftActive);

        recalculateFobFieldsInForm();
        recalculateDateFieldsInForm();
      }

      let wbHeadControlsHome = null;
      function syncDraftChrome(draftActive) {
        const controls = document.getElementById('wbStyleInfoHeadControls');
        const host = document.getElementById('wbDraftHeaderControls');
        if (!controls || !host) return;
        if (draftActive) {
          if (!wbHeadControlsHome) wbHeadControlsHome = controls.parentNode;
          host.appendChild(controls);
        } else if (wbHeadControlsHome && controls.parentNode === host) {
          wbHeadControlsHome.appendChild(controls);
        }
      }

      function setStyleInfoEditable(on) {
        styleInfoEditable = !!on;
        const panel = document.getElementById('subtab-style-info');
        if (panel) {
          panel.querySelectorAll('input, select, textarea').forEach((el) => {
            if (el.type === 'file') return;
            el.disabled = !styleInfoEditable;
          });
        }
        if (dom.wbEditToggleBtn) {
          dom.wbEditToggleBtn.textContent = styleInfoEditable ? 'Done Editing' : 'Edit Details';
          dom.wbEditToggleBtn.className = styleInfoEditable
            ? 'px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer'
            : 'px-4 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer';
        }
      }

      function updateStyleImagePreviews(s) {
        const map = { front: s.styleImage, back: s.styleImageBack, side: s.styleImageSide };
        Object.keys(map).forEach((key) => {
          const img = document.querySelector(`[data-style-img-preview="${key}"]`);
          const ph = document.querySelector(`[data-style-img-placeholder="${key}"]`);
          if (img) {
            if (map[key]) {
              img.src = map[key];
              img.classList.remove('hidden');
            } else {
              img.removeAttribute('src');
              img.classList.add('hidden');
            }
          }
          if (ph) ph.classList.toggle('hidden', !!map[key]);
        });
      }

      const STYLE_IMG_FIELD = { front: 'styleImage', back: 'styleImageBack', side: 'styleImageSide' };

      function handleStyleImageUpload(inputEl) {
        const key = inputEl.dataset.styleImgInput;
        const file = inputEl.files && inputEl.files[0];
        if (!file) return;
        if (!file.type || !file.type.startsWith('image/')) {
          showToast('Please select a valid image file (JPG, PNG, GIF).');
          inputEl.value = '';
          return;
        }
        const s = getActiveStyle();
        if (!s) return;
        const field = STYLE_IMG_FIELD[key];
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxSide = 1000;
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            s[field] = canvas.toDataURL('image/jpeg', 0.82);
            updateStyleImagePreviews(s);
            saveStateToStorage();
            showToast(`Updated ${key} view image.`);
          };
          img.onerror = () => {
            s[field] = reader.result;
            updateStyleImagePreviews(s);
            saveStateToStorage();
            showToast(`Updated ${key} view image.`);
          };
          img.src = reader.result;
        };
        reader.onerror = () => showToast('Could not read the selected image.');
        reader.readAsDataURL(file);
        inputEl.value = '';
      }

      function handleStyleImageRemove(key) {
        const s = getActiveStyle();
        if (!s) return;
        s[STYLE_IMG_FIELD[key]] = '';
        updateStyleImagePreviews(s);
        saveStateToStorage();
        showToast(`Removed ${key} view image.`);
      }

      function confirmationOrderFromWorkbench(style) {
        const customer = masterCustomers.find((item) => item.id === dom.wbCustomer.value);
        return {
          ...style,
          customerId: dom.wbCustomer.value || style.customerId,
          customer: customer ? customer.name : style.customer,
          department: dom.wbDepartment.value,
          styleType: dom.wbStyleType.value,
          orderQuantity: Number(dom.wbOrderQuantity.value),
          fobPriceEur: Number(dom.wbFobPriceEur.value),
          exchangeRate: Number(dom.wbCurrencyRateInr.value),
          orderConfirmationDate: dom.wbOrderConfirmationDate.value,
          fobDate: dom.wbFobDate.value,
          estPcdDate: dom.wbEstPcdDate.value
        };
      }

      function applyConfirmationToStyle(style, confirmation) {
        style.status = 'Confirm Order';
        style.orderStage = 'Confirm Order';
        style.orderStageText = 'Confirm Order';
        style.orderQuantity = confirmation.orderQuantity;
        style.fobPriceEur = confirmation.fobPriceEur;
        style.orderConfirmationDate = confirmation.orderConfirmationDate;
        style.orderConfirmedAt = confirmation.orderConfirmedAt;
        style.fobDate = confirmation.fobDate;
        style.exFactoryDate = confirmation.exFactoryDate;
        style.estPcdDate = confirmation.estPcdDate;
        style.estimatedGrossMarginPerPcInr = confirmation.estimatedGrossMarginPerPcInr;
        style.estPcdDateOverride = confirmation.estPcdDateOverride;
        if (confirmation.exchangeRate > 0) style.currencyRateInr = confirmation.exchangeRate;
      }

      function commitStyleInfoFormToModel(showMsg = false) {
        const s = getActiveStyle();
        if (!s) return;

        s.status = dom.wbStatusTab.value;
        s.orderId = dom.wbOrderId.value.trim() || s.orderId;
        const custSel = dom.wbCustomer.value.trim();
        const custMatch = masterCustomers.find((c) => c.id === custSel);
        if (custMatch) {
          s.customer = custMatch.name;
          s.customerId = custMatch.id;
        } else {
          s.customer = custSel;
          s.customerId = null;
        }
        s.styleNumber = dom.wbStyleNumber.value.trim();
        s.indentNo = dom.wbIndentNo.value.trim();
        s.department = dom.wbDepartment.value.trim();
        s.productCategory = dom.wbProductCategory.value.trim();
        s.orderQuantity = Math.max(0, parseInt(dom.wbOrderQuantity.value, 10) || 0);
        reconcileAllocationsForOrderQty(s).catch((error) => {
          showToast(`Style Order saved, but allocation quantities could not be synchronized: ${error.message}`, 'error');
        });
        const previousColor = String(s.color || '').trim();
        s.color = dom.wbColor.value.trim();
        if (previousColor.toLocaleLowerCase() !== s.color.toLocaleLowerCase() &&
            dbStyleOrderIds.has(s.id)) {
          if (typeof window.productionPlanningApi?.syncFactoryAllocationColor !== 'function') {
            showToast('Style Order saved, but allocation color synchronization is unavailable. Refresh and retry.', 'error');
          } else {
            window.productionPlanningApi.syncFactoryAllocationColor(s.id, s.color).catch((error) => {
              showToast(`Style Order saved, but Factory Allocation color could not be synchronized: ${error.message}`, 'error');
            });
          }
        }
        s.fobPriceEur = Math.max(0, parseFloat(dom.wbFobPriceEur.value) || 0);
        s.orderConfirmationDate = dom.wbOrderConfirmationDate.value;
        s.fobDate = dom.wbFobDate.value;
        s.exFactoryDate = dom.wbExFactoryDate.value;
        s.description = dom.wbDescription.value.trim();
        s.styleType = dom.wbStyleType.value.trim();
        s.orderStage = dom.wbOrderStage.value.trim() || s.status;
        s.orderStageText = dom.wbOrderStage.value.trim();
        s.bookingSam = dom.wbBookingSam.value.trim();
        s.bookingSamText = dom.wbBookingSam.value.trim();
        s.currencyRateInr = Math.max(0, parseFloat(dom.wbCurrencyRateInr.value) || 0);
        s.estPcdDate = dom.wbEstPcdDate.value;
        s.season = dom.wbSeason.value.trim();
        s.team = dom.wbTeam.value.trim();
        s.createdBy = dom.wbCreatedBy.value.trim() || currentUserEmail;

        if (dom.wbFabricComposition) s.fabricComposition = dom.wbFabricComposition.value.trim();
        if (dom.wbFabricGsm) s.fabricGsm = dom.wbFabricGsm.value.trim();
        if (dom.wbTrimsAccessories) s.trimsAccessories = dom.wbTrimsAccessories.value.trim();
        if (dom.wbConstructionNotes) s.constructionNotes = dom.wbConstructionNotes.value.trim();

        const wasDraft = appState.draftStyle && s.id === appState.draftStyle.id;
        if (wasDraft && showMsg) {
          const missing = [];
          if (!s.styleNumber) missing.push('Style Number');
          if (!s.customer) missing.push('Customer');
          if (!(Number(s.orderQuantity) > 0)) missing.push('Order Quantity');
          if (missing.length) {
            showToast(`Please fill required fields before saving: ${missing.join(', ')}.`);
            return;
          }
          s.milestones = buildMilestonesForStyle(s);
          appState.styles.unshift(s);
          appState.draftStyle = null;
          appState.milestoneStyleId = '';
        }

        recalculateFobFieldsInForm();
        dom.workbenchPanelTitle.textContent = `Style Info — ${s.styleNumber} (${s.description})`;
        dom.workbenchOrderIdBadge.textContent = `Order ID: ${s.orderId}`;
        dom.workbenchContextMetaBadge.textContent = `Indent #${s.indentNo} · ${s.customer} · ${s.status}`;
        saveStateToStorage();
        renderOrdersTable();
        populateStyleSelectors();
        if (wasDraft && showMsg) {
          createNewStyleRecord(true);
        }

        if (showMsg) {
          showToast(`Saved style "${s.styleNumber}" (${s.indentNo}).`);
        }
      }

      // Sync Style Information Order Quantity from PO & Delivery totals.
      // Per PO: size-wise qty wins; else delivery qty sum. Order total =
      // sum across all POs. Only applies when total > 0.
      function syncOrderQtyFromPurchaseOrders(s, { silent = false } = {}) {
        if (!s) return 0;
        const total = (s.purchaseOrders || []).reduce((sum, po) => {
          const sizeTotal = Object.values(po.sizeQtys || {}).reduce((a, b) => a + Number(b || 0), 0);
          const delTotal = (po.deliveries || []).reduce((a, d) => a + Number(d.quantity || 0), 0);
          return sum + (sizeTotal > 0 ? sizeTotal : delTotal);
        }, 0);
        if (total > 0 && Number(s.orderQuantity || 0) !== total) {
          s.orderQuantity = total;
          if (dom.wbOrderQuantity) dom.wbOrderQuantity.value = total;
          recalculateFobFieldsInForm();
          saveStateToStorage();
          renderOrdersTable();
          if (!silent) showToast(`Order Quantity updated to ${formatInt(total)} from PO & Delivery.`);
          reconcileAllocationsForOrderQty(s).catch((error) => {
            showToast(`Order quantity updated, but allocation quantities could not be synchronized: ${error.message}`, 'error');
          });
        }
        return total;
      }

      // Keep factory_allocations in sync with the style order qty, both ways:
      //  - order qty DROPS  → all live rows shrink proportionally (no deletes,
      //    so no FK issues; splits/parents stay intact)
      //  - order qty RISES  → pending (unallocated) rows grow to absorb the
      //    difference; committed rows are never touched. If no pending row
      //    exists, one is created so the pool always mirrors the order qty.
      async function reconcileAllocationsForOrderQty(s) {
        if (!sbClient || !companyId || !s?.id) return;
        const orderQty = Number(s.orderQuantity || 0);
        if (orderQty <= 0) return;
        const { data: rows, error } = await sbClient.from('factory_allocations')
          .select('id, status, allocation_quantity, order_quantity, buyer_name, style_number, product_category, color, purchase_order_id, booking_sam, est_pcd_date, fob_date')
          .eq('company_id', companyId)
          .eq('style_order_id', s.id);
        if (error) throw new Error(`Could not load allocations for the updated Style Order: ${error.message}`);

        const live = (rows || []).filter(r =>
          !['dropped', 'cancelled', 'on_hold'].includes(String(r.status || '').toLowerCase())
        );
        const qtyOf = r => Number(r.allocation_quantity ?? r.order_quantity) || 0;

        const insertPendingRow = async (qty) => {
          const { error: insErr } = await sbClient.from('factory_allocations')
            .insert({
              company_id: companyId,
              unit_id: unitId || null,
              style_order_id: s.id,
              purchase_order_id: null,
              buyer_name: s.buyerName || s.buyer_name || null,
              style_number: s.styleNumber || s.style_number || null,
              product_category: s.productCategory || s.product_category || null,
              color: s.color || null,
              order_quantity: qty,
              original_order_quantity: qty,
              allocation_quantity: qty,
              booking_sam: s.bookingSam ?? s.booking_sam ?? null,
              est_pcd_date: s.estPcdDate || s.est_pcd_date || null,
              fob_date: s.fobDate || s.fob_date || null,
              factory_name: null,
              floor_name: null,
              lines_required: 0,
              start_date: null,
              end_date: null,
              daily_output: null,
              status: 'pending',
              notes: 'Auto-synced from Style Order qty change.'
            });
          if (insErr) {
            throw new Error(`Could not create an unallocated row for the updated Style Order: ${insErr.message}`);
          }
          return true;
        };

        // No allocation rows at all → create one pending row for full qty.
        if (!live.length) {
          if (await insertPendingRow(orderQty)) {
            showToast(`Pending allocation created for Order Qty ${formatInt(orderQty)} pcs.`);
          }
          return;
        }

        const total = live.reduce((sum, r) => sum + qtyOf(r), 0);

        if (total > orderQty) {
          // SHRINK: proportional reduction across every live row.
          const factor = orderQty / total;
          let assigned = 0;
          const updates = [];
          live.forEach((row, index) => {
            const qty = qtyOf(row);
            if (qty <= 0) return;
            const isLast = index === live.length - 1;
            let newQty = isLast ? orderQty - assigned : Math.floor(qty * factor);
            newQty = Math.max(0, Math.min(qty, newQty));
            assigned += newQty;
            if (newQty !== qty) {
              updates.push(sbClient.from('factory_allocations')
                .update({ allocation_quantity: newQty, order_quantity: newQty })
                .eq('id', row.id)
                .eq('company_id', companyId));
            }
          });
          const results = await Promise.all(updates);
          const failedUpdate = results.find(result => result.error);
          if (failedUpdate) {
            throw new Error(`Could not update allocation quantities: ${failedUpdate.error.message}`);
          }
          if (updates.length) {
            showToast(`Allocations auto-shrunk to match Order Qty ${formatInt(orderQty)} (${formatInt(total)} → ${formatInt(orderQty)} pcs).`);
          }
          return;
        }

        // GROW: only pending rows absorb the increase; committed rows keep
        // their dates/capacity. desiredPending = orderQty − committedTotal.
        const pendingRows = live.filter(r => String(r.status || '').toLowerCase() === 'pending');
        const committedTotal = live.reduce((sum, r) => sum + (pendingRows.includes(r) ? 0 : qtyOf(r)), 0);
        const desiredPending = orderQty - committedTotal;
        const pendingTotal = pendingRows.reduce((sum, r) => sum + qtyOf(r), 0);
        if (desiredPending <= pendingTotal) return;

        const diff = desiredPending - pendingTotal;
        if (pendingRows.length && pendingTotal > 0) {
          const factor = desiredPending / pendingTotal;
          let assigned = 0;
          const updates = [];
          pendingRows.forEach((row, index) => {
            const qty = qtyOf(row);
            if (qty <= 0) return;
            const isLast = index === pendingRows.length - 1;
            let newQty = isLast ? desiredPending - assigned : Math.floor(qty * factor);
            newQty = Math.max(0, newQty);
            assigned += newQty;
            if (newQty !== qty) {
              updates.push(sbClient.from('factory_allocations')
                .update({ allocation_quantity: newQty, order_quantity: newQty })
                .eq('id', row.id)
                .eq('company_id', companyId));
            }
          });
          const results = await Promise.all(updates);
          const failedUpdate = results.find(result => result.error);
          if (failedUpdate) {
            throw new Error(`Could not update pending allocation quantities: ${failedUpdate.error.message}`);
          }
          showToast(`Pending allocations auto-grown to match Order Qty ${formatInt(orderQty)} (+${formatInt(diff)} pcs).`);
        } else if (pendingRows.length) {
          // pending rows exist but all qty 0 → fill the first one
          const first = pendingRows[0];
          const { error: updateError } = await sbClient.from('factory_allocations')
            .update({ allocation_quantity: desiredPending, order_quantity: desiredPending })
            .eq('id', first.id)
            .eq('company_id', companyId);
          if (updateError) {
            throw new Error(`Could not update the pending allocation quantity: ${updateError.message}`);
          }
          showToast(`Pending allocation updated to ${formatInt(desiredPending)} pcs to match Order Qty ${formatInt(orderQty)}.`);
        } else if (await insertPendingRow(diff)) {
          showToast(`Pending allocation of ${formatInt(diff)} pcs created to match Order Qty ${formatInt(orderQty)}.`);
        }
      }

      // COLOR VARIANTS RENDERING & HANDLERS
      function computeColorSyncStatus(totalColors, totalColorQty, orderQty) {
        if (totalColors === 0 || totalColorQty === 0) {
          return { label: 'Incomplete', cls: 'text-sm font-bold text-amber-700 mt-0.5' };
        }
        if (totalColorQty === orderQty) {
          return { label: 'Matched', cls: 'text-sm font-bold text-emerald-700 mt-0.5' };
        }
        if (totalColorQty > orderQty) {
          return { label: 'Exceeded', cls: 'text-sm font-bold text-rose-700 mt-0.5' };
        }
        return { label: 'Incomplete', cls: 'text-sm font-bold text-amber-700 mt-0.5' };
      }

      function renderColorVariantsTab() {
        const s = getActiveStyle();
        if (!s) return;
        if (!Array.isArray(s.colorVariants)) s.colorVariants = [];

        const totalColors = s.colorVariants.length;
        const totalColorQty = s.colorVariants.reduce((sum, cv) => sum + Number(cv.quantity || 0), 0);
        const orderQty = Number(s.orderQuantity || 0);

        dom.cvTotalColors.textContent = formatInt(totalColors);
        dom.cvTotalColorQty.textContent = formatInt(totalColorQty);
        dom.cvOrderQty.textContent = formatInt(orderQty);
        dom.colorHelperNote.textContent = `Total color quantity: ${formatInt(totalColorQty)} (auto-updated from color variants)`;

        const st = computeColorSyncStatus(totalColors, totalColorQty, orderQty);
        dom.cvStatusBadge.textContent = st.label;
        dom.cvStatusBadge.className = st.cls;

        if (s.colorVariants.length === 0) {
          dom.colorVariantsTableBody.innerHTML = `
            <tr>
              <td colspan="7" class="py-6 px-3 text-center text-xs text-slate-500">
                No color variants added yet. Add a color row above to track color-wise quantity.
              </td>
            </tr>
          `;
          return;
        }

        dom.colorVariantsTableBody.innerHTML = s.colorVariants
          .map((cv) => {
            const share = totalColorQty > 0 ? ((Number(cv.quantity || 0) / totalColorQty) * 100).toFixed(1) : '0.0';
            return `
              <tr class="hover:bg-slate-50">
                <td class="py-2 px-3">
                  <span class="inline-block w-4 h-4 rounded border border-slate-300 align-middle" style="background:${escapeHtml(cv.hex || '#e2e8f0')}"></span>
                </td>
                <td class="py-2 px-3 font-semibold text-slate-900">${escapeHtml(cv.name)}</td>
                <td class="py-2 px-3 font-mono text-[11px] text-slate-600">${escapeHtml(cv.pantone || '—')}</td>
                <td class="py-2 px-3">
                  <input
                    type="text"
                    data-cv-notes-id="${escapeHtml(cv.id)}"
                    value="${escapeHtml(cv.notes || '')}"
                    placeholder="Notes..."
                    class="cv-notes-input w-40 px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </td>
                <td class="py-2 px-3 text-right">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    data-cv-id="${escapeHtml(cv.id)}"
                    value="${escapeHtml(cv.quantity)}"
                    class="cv-qty-input w-24 px-2 py-1 text-right text-xs font-semibold tabular-nums bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </td>
                <td class="py-2 px-3 text-right tabular-nums text-slate-700">${share}%</td>
                <td class="py-2 px-3 text-center">
                  <button
                    type="button"
                    data-remove-cv="${escapeHtml(cv.id)}"
                    class="px-2 py-0.5 rounded border border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white text-[11px] font-semibold text-rose-700 transition cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            `;
          })
          .join('');
      }

      function addColorVariant() {
        const s = getActiveStyle();
        if (!s) return;
        const name = dom.newColorName.value.trim();
        const hex = dom.newColorHex.value || '#3b82f6';
        const qty = Math.max(0, parseInt(dom.newColorQty.value, 10) || 0);
        const pantone = dom.newColorCode.value.trim();
        const notes = dom.newColorNotes.value.trim();

        if (!name) {
          showToast('Please enter a color name before adding.');
          dom.newColorName.focus();
          return;
        }

        if (!Array.isArray(s.colorVariants)) s.colorVariants = [];
        s.colorVariants.push({
          id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid(),
          name,
          hex,
          pantone,
          notes,
          quantity: qty
        });

        dom.newColorName.value = '';
        dom.newColorQty.value = '';
        dom.newColorCode.value = '';
        dom.newColorNotes.value = '';

        saveStateToStorage();
        renderColorVariantsTab();
        showToast(`Added color variant "${name}" (${formatInt(qty)}).`);
      }

      // PO & SIZE-WISE DELIVERY RENDERING & HANDLERS
      function getSelectedSizeGroup(styleObj) {
        const found = appState.sizeGroups.find((g) => g.id === (styleObj && styleObj.sizeGroupId));
        return found || appState.sizeGroups[0] || { id: null, code: '', sizes: [] };
      }

      let lastPoRenderSig = '';

      function renderPoDeliveryFooter(styleObj, activeSizes, includeLiveInputs = false) {
        const footer = dom.purchaseOrdersTableBody.closest('table')?.querySelector('tfoot');
        if (!footer) return;

        const purchaseOrders = styleObj.purchaseOrders || [];
        const qtyOverrides = new Map();
        const priceOverrides = new Map();
        const deliveryQtyOverrides = new Map();

        if (includeLiveInputs) {
          dom.purchaseOrdersTableBody.querySelectorAll('.po-size-qty-input').forEach(input => {
            const poOverrides = qtyOverrides.get(input.dataset.poId) || new Map();
            poOverrides.set(input.dataset.size, Math.max(0, Number(input.value) || 0));
            qtyOverrides.set(input.dataset.poId, poOverrides);
          });
          dom.purchaseOrdersTableBody.querySelectorAll('.po-size-price-input').forEach(input => {
            const poOverrides = priceOverrides.get(input.dataset.pricePo) || new Map();
            poOverrides.set(input.dataset.size, Math.max(0, Number(input.value) || 0));
            priceOverrides.set(input.dataset.pricePo, poOverrides);
          });
          dom.purchaseOrdersTableBody.querySelectorAll('.del-qty-input').forEach(input => {
            deliveryQtyOverrides.set(`${input.dataset.delQtyPo}|${input.dataset.delQtyId}`, input.value === ''
              ? 0
              : Math.max(0, Number(input.value) || 0));
          });
        }

        let orderQtyTotal = 0;
        let colorQtyTotal = 0;
        const amountByCurrency = new Map();
        const amountByPo = new Map();

        purchaseOrders.forEach(po => {
          const sizeQtys = { ...(po.sizeQtys || {}) };
          const sizePrices = { ...(po.sizePrices || {}) };
          (qtyOverrides.get(po.id) || new Map()).forEach((value, size) => { sizeQtys[size] = value; });
          (priceOverrides.get(po.id) || new Map()).forEach((value, size) => { sizePrices[size] = value; });

          const sizeQtyTotal = Object.values(sizeQtys).reduce((sum, qty) => sum + Number(qty || 0), 0);
          const deliveryQtyTotal = (po.deliveries || []).reduce((sum, delivery) => {
            const key = `${po.id}|${delivery.id}`;
            const qty = deliveryQtyOverrides.has(key)
              ? deliveryQtyOverrides.get(key)
              : Number(delivery.quantity || 0);
            return sum + qty;
          }, 0);
          const poOrderQty = sizeQtyTotal > 0 ? sizeQtyTotal : deliveryQtyTotal;
          orderQtyTotal += poOrderQty;
          colorQtyTotal += deliveryQtyTotal;

          const deliverySummary = [...dom.purchaseOrdersTableBody.querySelectorAll('[data-delivery-summary]')]
            .find(cell => cell.dataset.deliverySummary === po.id);
          if (deliverySummary) {
            deliverySummary.textContent =
              `TOTAL · Order Qty: ${formatInt(poOrderQty)} | Scheduled: ${formatInt(deliveryQtyTotal)} | Remaining: ${formatInt(Math.max(0, poOrderQty - deliveryQtyTotal))}`;
          }
          const deliveryTotal = [...dom.purchaseOrdersTableBody.querySelectorAll('[data-delivery-total]')]
            .find(cell => cell.dataset.deliveryTotal === po.id);
          if (deliveryTotal) deliveryTotal.textContent = formatInt(deliveryQtyTotal);

          const amount = Object.entries(sizeQtys).reduce((sum, [size, qty]) => {
            const savedPrice = sizePrices[size];
            const price = savedPrice == null ? Number(styleObj.fobPriceEur ?? 8) : Number(savedPrice || 0);
            return sum + Number(qty || 0) * price;
          }, 0);
          const currency = String(po.currency || 'EUR').trim() || 'EUR';
          amountByPo.set(po.id, { amount, currency });
          amountByCurrency.set(currency, (amountByCurrency.get(currency) || 0) + amount);
        });

        dom.purchaseOrdersTableBody.querySelectorAll('[data-po-amount]').forEach(cell => {
          const amount = amountByPo.get(cell.dataset.poAmount);
          if (!amount) return;
          cell.textContent = `${amount.currency} ${amount.amount.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })}`;
        });

        const amountSummary = [...amountByCurrency.entries()]
          .map(([currency, amount]) =>
            `${escapeHtml(currency)} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          )
          .join(' / ') || '—';
        footer.innerHTML = `
          <tr style="background:#f9fafb;border-top:1.5px solid #111827;font-weight:600;color:#111827;font-variant-numeric:tabular-nums;">
            <td colspan="${4 + activeSizes.length}" style="padding:10px 12px;text-align:left;">TOTAL (${purchaseOrders.length} ROWS)</td>
            <td style="padding:10px 8px;text-align:right;">${formatInt(orderQtyTotal)}</td>
            <td style="padding:10px 8px;text-align:right;">${formatInt(colorQtyTotal)}</td>
            <td style="padding:10px 8px;text-align:right;white-space:nowrap;">${amountSummary}</td>
            <td></td>
          </tr>
        `;
      }

      function renderPoDeliveryTab() {
        const s = getActiveStyle();
        if (!s) return;
        if (!Array.isArray(s.purchaseOrders)) s.purchaseOrders = [];

        const renderSig = `${s.id}|${(s.purchaseOrders || []).length}|${appState.sizeGroups.find((g) => g.id === s.sizeGroupId) ? 'grp' : 'def'}`;
        if (renderSig !== lastPoRenderSig) {
          lastPoRenderSig = renderSig;
          console.info(`[StyleOrdersV2] POs & Del rendered — style=${s.styleNumber || s.id}, pos=${s.purchaseOrders.length}, sizeGroup=${s.sizeGroupId || 'default'}`);
        }

        dom.sizeGroupSelect.innerHTML = appState.sizeGroups
          .map(
            (g) =>
              `<option value="${escapeHtml(g.id)}" ${g.id === s.sizeGroupId ? 'selected' : ''}>${escapeHtml(g.code)}</option>`
          )
          .join('');

        const activeGroup = getSelectedSizeGroup(s);
        const activeSizes = (activeGroup.sizes || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8);
        dom.sizesPreviewText.textContent = activeSizes.length ? activeSizes.join(', ') : '—';
        const sizeColCount = activeSizes.length;
        const poTableColspan = 8 + sizeColCount;

        // Render only the active size group's actual sizes — no empty "-" columns
        for (let i = 0; i < 8; i++) {
          const th = document.getElementById(`poCol${i}`);
          if (!th) continue;
          if (i < sizeColCount) {
            th.textContent = activeSizes[i];
            th.style.display = '';
          } else {
            th.style.display = 'none';
          }
        }

        if (s.purchaseOrders.length === 0) {
          dom.purchaseOrdersTableBody.innerHTML = `
            <tr>
              <td colspan="${poTableColspan}" class="py-6 px-3 text-center text-xs text-slate-500">
                No purchase orders added yet. Click <strong>+ Add PO</strong> to create one.
              </td>
            </tr>
          `;
          renderPoDeliveryFooter(s, activeSizes);
          renderShippingInvoices(s);
          loadDeliveryTracking(s);
          return;
        }

        const htmlRows = [];
        s.purchaseOrders.forEach((po) => {
          const sizes = activeSizes;
          const sizeQtyTotal = Object.values(po.sizeQtys || {}).reduce((a, b) => a + Number(b || 0), 0);
          const deliveryQtyTotal = (po.deliveries || []).reduce((a, d) => a + Number(d.quantity || 0), 0);
          const poTotalQty = sizeQtyTotal > 0 ? sizeQtyTotal : deliveryQtyTotal;
          const poTotalAmount = Object.entries(po.sizeQtys || {}).reduce((sum, [size, qty]) => {
            const price = po.sizePrices && po.sizePrices[size] != null
              ? Number(po.sizePrices[size])
              : Number(s.fobPriceEur ?? 8);
            return sum + Number(qty || 0) * price;
          }, 0);

          const sizeCellsHtml = sizes
            .map((sz) => {
              const val = Number((po.sizeQtys && po.sizeQtys[sz]) || 0);
              return `
              <td class="py-2 px-1.5 text-right">
                <input
                  type="number"
                  min="0"
                  step="1"
                  data-po-id="${escapeHtml(po.id)}"
                  data-size="${escapeHtml(sz)}"
                  value="${escapeHtml(val)}"
                  class="po-size-qty-input w-16 px-1.5 py-1 text-right text-xs tabular-nums bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </td>
            `;
          }).join('');

          const deliveryCount = Array.isArray(po.deliveries) ? po.deliveries.length : 0;

          htmlRows.push(`
            <tr class="hover:bg-slate-50">
              <td class="py-2 px-2.5 whitespace-nowrap">
                <div class="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    data-toggle-po="${escapeHtml(po.id)}"
                    aria-label="${po.expanded ? 'Collapse' : 'Expand'} delivery details for ${escapeHtml(po.poNumber || 'this PO')}"
                    class="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold cursor-pointer"
                  >
                    ${po.expanded ? '-' : '+'}
                  </button>
                  <input
                    type="text"
                    maxlength="100"
                    data-po-number="${escapeHtml(po.id)}"
                    value="${escapeHtml(po.poNumber || '')}"
                    placeholder="Buyer PO number"
                    aria-label="Buyer-supplied PO number"
                    aria-required="true"
                    class="w-40 px-2 py-1 font-mono text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </td>
              <td class="py-2 px-2 tabular-nums whitespace-nowrap text-slate-700">${escapeHtml(po.fobDate || s.fobDate || '')}</td>
              <td class="py-2 px-2 text-center whitespace-nowrap">
                <button
                  type="button"
                  data-toggle-po="${escapeHtml(po.id)}"
                  class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold tabular-nums cursor-pointer"
                >
                  ${deliveryCount} ${deliveryCount === 1 ? 'delivery' : 'deliveries'}
                </button>
              </td>
              <td class="py-2 px-2 whitespace-nowrap font-semibold text-slate-700">${escapeHtml(po.currency || 'EUR')} / ${escapeHtml(activeGroup.code)}</td>
              ${sizeCellsHtml}
              <td class="py-2 px-2 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">${formatInt(poTotalQty)}</td>
              <td class="py-2 px-2 text-right tabular-nums text-slate-700 whitespace-nowrap">${formatInt(deliveryQtyTotal)}</td>
              <td data-po-amount="${escapeHtml(po.id)}" class="py-2 px-2 text-right tabular-nums text-slate-700 whitespace-nowrap">${escapeHtml(po.currency || 'EUR')} ${poTotalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="py-2 px-2 text-center whitespace-nowrap">
                <div class="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-toggle-po="${escapeHtml(po.id)}"
                    class="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold cursor-pointer"
                  >
                    ${po.expanded ? 'Hide' : 'Expand'}
                  </button>
                  <button
                    type="button"
                    data-delete-po="${escapeHtml(po.id)}"
                    class="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          `);

          if (po.expanded) {
            if (!Array.isArray(po.deliveries)) po.deliveries = [];

            const priceInputsHtml = sizes
              .map((sz) => {
                const priceVal = Number((po.sizePrices && po.sizePrices[sz]) ?? s.fobPriceEur ?? 8);
                return `
                  <td class="py-1.5 px-1.5 text-center">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      data-price-po="${escapeHtml(po.id)}"
                      data-size="${escapeHtml(sz)}"
                      value="${escapeHtml(priceVal)}"
                      aria-label="${escapeHtml(sz)} price for PO ${escapeHtml(po.poNumber || '')}"
                      class="po-size-price-input w-full max-w-[76px] px-1.5 text-right text-xs tabular-nums border border-slate-300 rounded bg-white"
                      style="height:30px;border:1px solid #d1d5db;background:#ffffff;"
                    />
                  </td>
                `;
              })
              .join('');

            htmlRows.push(`
              <tr class="bg-slate-50" style="border-bottom:1px solid #e5e7eb;">
                <td colspan="4" class="py-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">SIZE PRICE (${escapeHtml(po.currency || 'EUR')})</td>
                ${priceInputsHtml}
                <td colspan="4"></td>
              </tr>
            `);

            const deliveryRowsHtml = po.deliveries
              .map(
                (del) => `
                  <tr style="background:#fff;border-bottom:1px solid #e5e7eb;">
                    <td class="py-2 px-2.5 font-medium text-slate-800">${escapeHtml(del.color)}</td>
                    <td class="py-2 px-2.5 tabular-nums text-slate-700">${escapeHtml(del.deliveryDate)}</td>
                    <td class="py-2 px-2.5 text-slate-700">${escapeHtml(del.location)}</td>
                    <td class="py-2 px-2.5 text-right">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        data-del-qty-po="${escapeHtml(po.id)}"
                        data-del-qty-id="${escapeHtml(del.id)}"
                        value="${escapeHtml(del.quantity != null ? del.quantity : '')}"
                        placeholder="Qty"
                        style="width:88px;height:30px;padding:4px 8px;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;background:#fff;border:1px solid #d1d5db;border-radius:4px;"
                        class="del-qty-input"
                      />
                    </td>
                    <td class="py-1.5 px-2.5 text-center">
                      <button
                        type="button"
                        data-del-po="${escapeHtml(po.id)}"
                        data-del-id="${escapeHtml(del.id)}"
                        style="padding:4px 9px;background:#fff;color:#374151;border:1px solid #d1d5db;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer;"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                `
              )
              .join('');

            htmlRows.push(`
              <tr class="bg-white">
                <td colspan="${poTableColspan}" style="padding:12px;">
                  <div style="display:flex;flex-direction:column;gap:10px;">
                    <div style="display:grid;grid-template-columns:minmax(110px,1fr) minmax(140px,1fr) minmax(180px,1.3fr) minmax(90px,.65fr) auto;align-items:end;gap:10px;">
                      <label style="display:block;color:#374151;font-size:10px;font-weight:700;letter-spacing:.06em;">
                        COLOR
                        <input type="text" data-new-del-color="${escapeHtml(po.id)}" value="${escapeHtml(s.color || '')}" style="display:block;box-sizing:border-box;width:100%;height:36px;margin-top:5px;padding:0 9px;color:#111827;font-size:12px;font-weight:400;letter-spacing:normal;background:#fff;border:1px solid #d1d5db;border-radius:4px;" />
                      </label>
                      <label style="display:block;color:#374151;font-size:10px;font-weight:700;letter-spacing:.06em;">
                        DELIVERY DATE
                        <input type="date" data-new-del-date="${escapeHtml(po.id)}" value="${escapeHtml(po.fobDate || s.fobDate || '')}" style="display:block;box-sizing:border-box;width:100%;height:36px;margin-top:5px;padding:0 9px;color:#111827;font-size:12px;font-weight:400;letter-spacing:normal;background:#fff;border:1px solid #d1d5db;border-radius:4px;" />
                      </label>
                      <label style="display:block;color:#374151;font-size:10px;font-weight:700;letter-spacing:.06em;">
                        LOCATION
                        <input type="text" data-new-del-loc="${escapeHtml(po.id)}" placeholder="e.g. Nhava Sheva / Buyer DC" style="display:block;box-sizing:border-box;width:100%;height:36px;margin-top:5px;padding:0 9px;color:#111827;font-size:12px;font-weight:400;letter-spacing:normal;background:#fff;border:1px solid #d1d5db;border-radius:4px;" />
                      </label>
                      <label style="display:block;color:#374151;font-size:10px;font-weight:700;letter-spacing:.06em;">
                        QTY
                        <input type="number" min="0" step="1" data-new-del-qty="${escapeHtml(po.id)}" placeholder="e.g. 5000" style="display:block;box-sizing:border-box;width:100%;height:36px;margin-top:5px;padding:0 9px;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;background:#fff;border:1px solid #d1d5db;border-radius:4px;" />
                      </label>
                      <button type="button" data-add-del-po="${escapeHtml(po.id)}" style="height:36px;padding:0 14px;white-space:nowrap;background:#111827;color:#fff;border:1px solid #111827;border-radius:4px;font-size:12px;font-weight:600;cursor:pointer;">
                        + Add Delivery Row
                      </button>
                    </div>

                    <table class="w-full text-left border-collapse text-xs" style="border:1px solid #e5e7eb;">
                        <thead>
                          <tr style="background:#f9fafb;color:#111827;border-bottom:1px solid #d1d5db;font-size:10px;font-weight:700;text-transform:uppercase;">
                            <th class="py-2 px-2.5">Color</th>
                            <th class="py-2 px-2.5">Delivery Date</th>
                            <th class="py-2 px-2.5">Location</th>
                            <th class="py-2 px-2.5 text-right">Qty</th>
                            <th class="py-2 px-2.5 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-200">
                          ${
                            deliveryRowsHtml ||
                            `<tr><td colspan="5" class="py-2 px-2.5 text-center text-[11px] text-slate-400">No delivery rows added for this PO yet.</td></tr>`
                          }
                        </tbody>
                        <tfoot>
                          <tr style="background:#f9fafb;border-top:1.5px solid #111827;font-weight:600;color:#111827;font-variant-numeric:tabular-nums;">
                            <td colspan="3" data-delivery-summary="${escapeHtml(po.id)}" style="padding:9px 10px;text-align:left;">TOTAL · Order Qty: ${formatInt(poTotalQty)} | Scheduled: ${formatInt(deliveryQtyTotal)} | Remaining: ${formatInt(Math.max(0, poTotalQty - deliveryQtyTotal))}</td>
                            <td data-delivery-total="${escapeHtml(po.id)}" style="padding:9px 10px;text-align:right;">${formatInt(deliveryQtyTotal)}</td>
                            <td></td>
                          </tr>
                        </tfoot>
                      </table>
                  </div>
                </td>
              </tr>
            `);
          }
        });

        dom.purchaseOrdersTableBody.innerHTML = htmlRows.join('');
        renderPoDeliveryFooter(s, activeSizes);
        renderShippingInvoices(s);
        loadDeliveryTracking(s);
      }

      function styleInvoiceMatches(s, inv) {
        const items = appInvoiceItems.filter((it) => it.invoice_id === inv.id);
        const styleKey = String(s.styleNumber || '').trim().toLowerCase();
        const poNos = new Set((s.purchaseOrders || []).map((p) => String(p.poNumber || '').trim().toLowerCase()).filter(Boolean));
        const invPo = String(inv.purchase_order_no || '').trim().toLowerCase();
        if (invPo && poNos.has(invPo)) return true;
        if (styleKey && items.some((it) => String(it.style_no || '').trim().toLowerCase() === styleKey)) return true;
        return false;
      }

      function renderShippingInvoices(s) {
        if (!dom.shippingInvoicesTableBody) return;
        const invoices = appInvoices.filter((inv) => styleInvoiceMatches(s, inv));
        if (!invoices.length) {
          dom.shippingInvoicesTableBody.innerHTML = `
            <tr><td colspan="7" class="py-6 px-3 text-center text-xs text-slate-500">
              No shipping invoices linked to this style yet. Click <strong>+ Add Invoice</strong> to create one.
            </td></tr>`;
          return;
        }
        dom.shippingInvoicesTableBody.innerHTML = invoices
          .map((inv) => {
            const items = appInvoiceItems.filter((it) => it.invoice_id === inv.id);
            const styleNos = [...new Set(items.map((it) => it.style_no).filter(Boolean))].join(', ');
            const total = Number(inv.grand_total != null ? inv.grand_total : inv.total_amount != null ? inv.total_amount : 0);
            const invDate = inv.invoice_date || inv.created_at || '';
            return `
              <tr class="hover:bg-slate-50">
                <td class="py-2 px-3 font-mono font-bold text-indigo-800 whitespace-nowrap">${escapeHtml(inv.invoice_no || inv.id)}</td>
                <td class="py-2 px-2 tabular-nums text-slate-700 whitespace-nowrap">${escapeHtml(String(invDate).slice(0, 10))}</td>
                <td class="py-2 px-2 font-mono text-slate-700 whitespace-nowrap">${escapeHtml(inv.purchase_order_no || '—')}</td>
                <td class="py-2 px-2 text-slate-800">${escapeHtml(styleNos || '—')}</td>
                <td class="py-2 px-2 whitespace-nowrap">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${String(inv.status || 'draft') === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'} border border-slate-200">${escapeHtml(inv.status || 'draft')}</span>
                </td>
                <td class="py-2 px-2 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">${formatInr(total)}</td>
                <td class="py-2 px-2 tabular-nums text-slate-600 whitespace-nowrap">${escapeHtml(String(inv.created_at || '').slice(0, 10))}</td>
              </tr>`;
          })
          .join('');
      }

      async function addShippingInvoice() {
        const s = getActiveStyle();
        if (!s || (appState.draftStyle && s.id === appState.draftStyle.id)) {
          showToast('Save the style first, then add a shipping invoice.');
          return;
        }
        if (!sbClient || !companyId) {
          showToast('Supabase is not connected.');
          return;
        }
        const po = (s.purchaseOrders || [])[0] || null;
        const invoiceNo = `INV-${Date.now().toString(36).toUpperCase()}`;
        const today = todayISO();
        const qty = Number(s.orderQuantity || 0);
        const amount = qty * Number(s.fobPriceEur || 0);
        const invoicePayload = {
          invoice_no: invoiceNo,
          invoice_date: today,
          company_id: companyId,
          status: 'draft',
          purchase_order_no: po ? po.poNumber : '',
          consignee_name: s.customer || '',
          consignee_id: s.customerId || null,
          manufacturer_id: companyId,
          created_by: currentUserId,
          subtotal: amount,
          grand_total: amount
        };
        let { data: invRow, error: invErr } = await sbClient
          .from('invoices')
          .insert(invoicePayload)
          .select('id')
          .single();
        if (invErr && invoicePayload.consignee_id) {
          invoicePayload.consignee_id = null;
          ({ data: invRow, error: invErr } = await sbClient
            .from('invoices')
            .insert(invoicePayload)
            .select('id')
            .single());
        }
        if (invErr) {
          showToast(`Could not create invoice: ${invErr.message}`);
          return;
        }
        const { error: itemErr } = await sbClient.from('invoice_items').insert({
          invoice_id: invRow.id,
          serial_no: 1,
          style_no: s.styleNumber || '',
          description: s.description || '',
          colour: s.color || '',
          quantity: qty,
          rate: Number(s.fobPriceEur || 0),
          amount
        });
        if (itemErr) {
          showToast(`Invoice created but item failed: ${itemErr.message}`);
        }
        try {
          const invoiceRows = await loadAllRows(
            sbClient.from('invoices').select('*').eq('company_id', companyId).order('created_at', { ascending: false }),
            'shipping invoices'
          );
          appInvoices = invoiceRows || [];
          const ids = appInvoices.map((r) => r.id).filter(Boolean);
          appInvoiceItems = ids.length
            ? await loadAllRows(sbClient.from('invoice_items').select('*').in('invoice_id', ids), 'invoice items') || []
            : [];
        } catch (e) { /* non-fatal */ }
        renderShippingInvoices(s);
        showToast(`Shipping invoice ${invoiceNo} created.`);
      }

      async function loadDeliveryTracking(s) {
        if (!dom.deliveryTrackingTableBody) return;
        deliveryTrackingRows = [];
        const poIds = (s.purchaseOrders || []).map((p) => p.id).filter(Boolean);
        if (!sbClient || !companyId || !poIds.length) {
          renderDeliveryTracking(s);
          return;
        }
        try {
          deliveryTrackingRows = await loadAllRows(
            sbClient.from('po_delivery_schedules').select('*').eq('company_id', companyId).in('purchase_order_id', poIds),
            'delivery schedules'
          );
        } catch (e) {
          showToast(`Could not load delivery tracking: ${e.message}`);
        }
        renderDeliveryTracking(s);
      }

      function renderDeliveryTracking(s) {
        if (!dom.deliveryTrackingTableBody) return;
        const poNoById = {};
        (s.purchaseOrders || []).forEach((p) => { poNoById[p.id] = p.poNumber; });
        if (!deliveryTrackingRows.length) {
          dom.deliveryTrackingTableBody.innerHTML = `
            <tr><td colspan="5" class="py-6 px-3 text-center text-xs text-slate-500">
              No scheduled deliveries found. Add delivery rows inside a PO, save, then Refresh.
            </td></tr>`;
          return;
        }
        const sorted = [...deliveryTrackingRows].sort((a, b) => String(a.delivery_date || '').localeCompare(String(b.delivery_date || '')));
        dom.deliveryTrackingTableBody.innerHTML = sorted
          .map((r) => {
            const qtyMap = r.size_quantities || {};
            const totalQty = r.total_quantity != null ? r.total_quantity : Object.values(qtyMap).reduce((a, b) => a + Number(b || 0), 0);
            return `
              <tr class="hover:bg-slate-50">
                <td class="py-2 px-3 font-mono font-bold text-indigo-800 whitespace-nowrap">${escapeHtml(poNoById[r.purchase_order_id] || r.purchase_order_id || '—')}</td>
                <td class="py-2 px-2 text-slate-800">${escapeHtml(r.color || '—')}</td>
                <td class="py-2 px-2 text-slate-700">${escapeHtml(r.location || '—')}</td>
                <td class="py-2 px-2 tabular-nums text-slate-700 whitespace-nowrap">${escapeHtml(String(r.delivery_date || '—').slice(0, 10))}</td>
                <td class="py-2 px-2 text-right font-bold tabular-nums text-slate-900">${formatInt(totalQty)}</td>
              </tr>`;
          })
          .join('');
      }

      function addPurchaseOrder() {
        const s = getActiveStyle();
        if (!s) return;
        if (!Array.isArray(s.purchaseOrders)) s.purchaseOrders = [];

        const group = getSelectedSizeGroup(s);
        const sizeQtys = {};
        const sizePrices = {};
        group.sizes.forEach((sz) => {
          sizeQtys[sz] = 0;
          sizePrices[sz] = Number(s.fobPriceEur || 0);
        });

        const newPurchaseOrder = {
          id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid(),
          poNumber: '',
          fobDate: s.fobDate || '',
          currency: 'EUR',
          expanded: true,
          sizeQtys,
          sizePrices,
          deliveries: []
        };
        s.purchaseOrders.push(newPurchaseOrder);

        saveStateToStorage();
        renderPoDeliveryTab();
        window.requestAnimationFrame(() => {
          const input = [...dom.purchaseOrdersTableBody.querySelectorAll('[data-po-number]')]
            .find(item => item.dataset.poNumber === newPurchaseOrder.id);
          input?.focus();
        });
        showToast('Added PO row. Enter the PO number supplied by the buyer.');
      }

      function exportPoToExcel() {
        const s = getActiveStyle();
        if (!s || !Array.isArray(s.purchaseOrders) || s.purchaseOrders.length === 0) {
          showToast('No purchase orders available to export.');
          return;
        }
        const group = getSelectedSizeGroup(s);
        const headers = ['PO Number', 'FOB Date', 'Deliveries', 'Currency / Sizes', ...group.sizes, 'Total'];
        const lines = [
          headers.join(','),
          ...s.purchaseOrders.map((po) => {
            const vals = group.sizes.map((sz) => Number((po.sizeQtys && po.sizeQtys[sz]) || 0));
            const total = vals.reduce((a, b) => a + b, 0);
            return [
              po.poNumber,
              po.fobDate,
              (po.deliveries || []).length,
              `${po.currency || 'EUR'} / ${group.code}`,
              ...vals,
              total
            ]
              .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
              .join(',');
          })
        ];

        const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Purchase_Orders_${s.styleNumber.replace(/\s+/g, '_')}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Exported Purchase Orders to Excel CSV.');
      }

      // MILESTONES RENDERING & HANDLERS
      function renderCostingTab() {
        const el = document.getElementById('costingContent');
        if (!el) return;
        const s = getMilestoneStyle();
        if (!s) {
          el.innerHTML = '<span class="text-slate-400">No style selected.</span>';
          return;
        }
        const qty = Number(s.orderQuantity || 0);
        const fob = Number(s.fobPriceEur || 0);
        const rate = Number(s.currencyRateInr || 0);
        const totalEur = qty * fob;
        const totalInr = totalEur * rate;
        const row = (label, value) => `
          <div class="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
            <span class="text-slate-500">${label}</span>
            <span class="font-semibold text-slate-800 tabular-nums">${value}</span>
          </div>`;
        el.innerHTML = `
          <div class="max-w-md">
            ${row('Order Quantity', formatInt(qty))}
            ${row('FOB Price (EUR/pc)', fob ? `€${fob.toFixed(2)}` : '—')}
            ${row('Exchange Rate (INR/EUR)', rate ? rate.toFixed(2) : '—')}
            ${row('Total FOB Value (EUR)', totalEur ? `€${totalEur.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—')}
            ${row('Total Value (INR)', totalInr ? `₹${totalInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—')}
          </div>`;
      }

      function renderApprovalsTab() {
        const el = document.getElementById('approvalsContent');
        if (!el) return;
        const s = getMilestoneStyle();
        if (!s) {
          el.innerHTML = '<span class="text-slate-400">No style selected.</span>';
          return;
        }
        const ms = Array.isArray(s.milestones) ? s.milestones : [];
        if (!ms.length) {
          el.innerHTML = '<span class="text-slate-400">No approval checkpoints for this style.</span>';
          return;
        }
        const badge = (st) => {
          const cls = st === 'Completed' ? 'bg-emerald-100 text-emerald-700'
            : st === 'Overdue' ? 'bg-red-100 text-red-700'
            : st === 'Due Soon' ? 'bg-amber-100 text-amber-700'
            : 'bg-slate-100 text-slate-600';
          return `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${cls}">${escapeHtml(st || 'Pending')}</span>`;
        };
        el.innerHTML = `
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-200">
                  <th class="py-2 pr-4 font-semibold">Checkpoint</th>
                  <th class="py-2 pr-4 font-semibold">Phase</th>
                  <th class="py-2 pr-4 font-semibold">Owner</th>
                  <th class="py-2 pr-4 font-semibold">Target Date</th>
                  <th class="py-2 pr-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${ms.map((m) => `
                  <tr>
                    <td class="py-2 pr-4 text-slate-800">${escapeHtml(m.checkpoint || '')}</td>
                    <td class="py-2 pr-4 text-slate-500">${escapeHtml(m.phase || '')}</td>
                    <td class="py-2 pr-4 text-slate-500">${escapeHtml(m.owner || m.department || '—')}</td>
                    <td class="py-2 pr-4 text-slate-500 whitespace-nowrap">${escapeHtml(m.targetDate || '—')}</td>
                    <td class="py-2 pr-4">${badge(m.status)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`;
      }

      function renderBomTab() {
        const el = document.getElementById('bomContent');
        if (!el) return;
        const s = getMilestoneStyle();
        if (!s) {
          el.innerHTML = '<span class="text-slate-400">No style selected.</span>';
          return;
        }
        const item = (label, value) => `
          <div class="py-2 border-b border-slate-100 last:border-0">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">${label}</div>
            <div class="text-sm text-slate-800 mt-0.5 whitespace-pre-wrap">${escapeHtml(value || '—')}</div>
          </div>`;
        el.innerHTML = `
          <div class="max-w-2xl">
            ${item('Fabric Composition', s.fabricComposition)}
            ${item('Fabric GSM', s.fabricGsm)}
            ${item('Trims & Accessories', s.trimsAccessories)}
            ${item('Construction Notes', s.constructionNotes)}
          </div>`;
      }

      function renderPurchaseOrderTab() {
        const el = document.getElementById('purchaseOrderContent');
        if (!el) return;
        const s = getMilestoneStyle();
        if (!s) {
          el.innerHTML = '<span class="text-slate-400">No style selected.</span>';
          return;
        }
        const pos = Array.isArray(s.purchaseOrders) ? s.purchaseOrders : [];
        if (!pos.length) {
          el.innerHTML = '<span class="text-slate-400">No purchase orders for this style. Add them in the POs &amp; Del tab.</span>';
          return;
        }
        el.innerHTML = `
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-200">
                  <th class="py-2 pr-4 font-semibold">PO Number</th>
                  <th class="py-2 pr-4 font-semibold">FOB Date</th>
                  <th class="py-2 pr-4 font-semibold">Currency</th>
                  <th class="py-2 pr-4 font-semibold">Deliveries</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${pos.map((po) => `
                  <tr>
                    <td class="py-2 pr-4 font-semibold text-slate-800">${escapeHtml(po.poNumber || '—')}</td>
                    <td class="py-2 pr-4 text-slate-500 whitespace-nowrap">${escapeHtml(po.fobDate || '—')}</td>
                    <td class="py-2 pr-4 text-slate-500">${escapeHtml(po.currency || '—')}</td>
                    <td class="py-2 pr-4 text-slate-500">${Array.isArray(po.deliveries) ? po.deliveries.length : 0}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <p class="text-xs text-slate-400 mt-2">Edit purchase orders in the <strong>POs &amp; Del</strong> tab.</p>`;
      }

      function renderMilestonesTab() {
        const msStyle = getMilestoneStyle();
        if (!msStyle) return;

        if (!Array.isArray(msStyle.milestones)) {
          msStyle.milestones = [];
        }
        const meta = msStyle.milestoneMeta || {};
        const exFobLabel = msStyle.exFactoryDate || msStyle.fobDate || '';

        dom.milestoneStyleSelect.value = msStyle.id;
        dom.msStatusBadge.textContent = meta.stageBadge || (msStyle.status || 'confirmed');
        dom.msBuyerSeasonLine.textContent = meta.buyerSeasonLabel || [msStyle.customer, msStyle.season].filter(Boolean).join(' · ') || '—';
        dom.msMetaDepartment.textContent = meta.department || msStyle.department || '—';
        dom.msMetaColor.textContent = meta.color || msStyle.color || '—';
        dom.msMetaOrderConf.textContent = meta.orderConfirmationLabel || formatDisplayDate(msStyle.orderConfirmationDate) || '—';
        dom.msMetaPcd.textContent = meta.pcdLabel || formatDisplayDate(msStyle.estPcdDate) || '—';
        dom.msMetaExFob.textContent = meta.exFactoryFobLabel || formatDisplayDate(exFobLabel) || '—';

        const allMs = msStyle.milestones;
        const overdueCnt = allMs.filter((m) => m.status === 'Overdue').length;
        const dueSoonCnt = allMs.filter((m) => m.status === 'Due Soon').length;
        const pendingCnt = allMs.filter((m) => m.status === 'Pending').length;
        const completedCnt = allMs.filter((m) => m.status === 'Completed').length;

        dom.msCountAll.textContent = allMs.length;
        dom.msCountOverdue.textContent = overdueCnt;
        dom.msCountDueSoon.textContent = dueSoonCnt;
        dom.msCountPending.textContent = pendingCnt;
        dom.msCountCompleted.textContent = completedCnt;

        dom.msFilterPills.forEach((pill) => {
          const active = pill.dataset.msfilter === appState.milestoneStatusFilter;
          pill.className = active
            ? 'ms-filter-pill px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-900 text-white cursor-pointer'
            : 'ms-filter-pill px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 cursor-pointer';
        });

        const selectedCount = allMs.filter((m) => m.selected).length;
        dom.msSelectAllLabel.textContent = `Select all (${selectedCount} selected)`;
        dom.msSelectAllCheckbox.checked = allMs.length > 0 && selectedCount === allMs.length;

        const matchesFilter = (m) =>
          appState.milestoneStatusFilter === 'All' || m.status === appState.milestoneStatusFilter;

        const ppmAll = allMs.filter((m) => m.phase === 'PPM Readiness');
        const shipmentAll = allMs.filter((m) => m.phase === 'Shipment Readiness');

        const ppmDone = ppmAll.filter((m) => m.status === 'Completed').length;
        const shipDone = shipmentAll.filter((m) => m.status === 'Completed').length;

        const ppmShown = ppmAll.filter(matchesFilter);
        const shipShown = shipmentAll.filter(matchesFilter);

        dom.ppmCompleteRatio.textContent = `${ppmDone}/${ppmAll.length} Complete`;
        dom.ppmShownText.textContent = `${ppmShown.length} checkpoints shown`;

        dom.shipmentCompleteRatio.textContent = `${shipDone}/${shipmentAll.length} Complete`;
        dom.shipmentShownText.textContent = `${shipShown.length} checkpoints shown`;

        const renderPhaseRows = (rows) => {
          if (rows.length === 0) {
            return `<tr><td colspan="8" class="py-5 px-3 text-center text-xs text-slate-400">No checkpoints in this status filter.</td></tr>`;
          }

          return rows
            .map((m) => {
              const stepBadges = [
                m.stepBadge
                  ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">${escapeHtml(m.stepBadge)}</span>`
                  : '',
                m.linkedLabel
                  ? `<span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">${escapeHtml(m.linkedLabel)}</span>`
                  : ''
              ]
                .filter(Boolean)
                .join(' ');

              const statusClasses = {
                Completed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
                Overdue: 'bg-rose-100 text-rose-900 border-rose-300',
                'Done Late': 'bg-amber-100 text-amber-900 border-amber-300',
                'Due Soon': 'bg-sky-100 text-sky-900 border-sky-300',
                Pending: 'bg-slate-100 text-slate-800 border-slate-300'
              };
              const stCls = statusClasses[m.status] || 'bg-slate-100 text-slate-800 border-slate-300';

              return `
                <tr class="hover:bg-slate-50">
                  <td class="py-2 px-2.5 text-center">
                    <input
                      type="checkbox"
                      data-ms-select="${escapeHtml(m.id)}"
                      ${m.selected ? 'checked' : ''}
                      class="rounded border-slate-300 text-blue-700 cursor-pointer"
                    />
                  </td>
                  <td class="py-2 px-2.5">
                    <div class="font-semibold text-slate-900">${escapeHtml(m.checkpoint)}</div>
                    ${stepBadges ? `<div class="mt-1 flex flex-wrap items-center gap-1">${stepBadges}</div>` : ''}
                  </td>
                  <td class="py-2 px-2.5">
                    <input
                      type="text"
                      data-ms-owner="${escapeHtml(m.id)}"
                      value="${escapeHtml(m.owner || '')}"
                      placeholder="Owner"
                      class="ms-owner-input w-40 px-1.5 py-0.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <input
                      type="text"
                      data-ms-dept="${escapeHtml(m.id)}"
                      value="${escapeHtml(m.department || '')}"
                      placeholder="Department"
                      class="ms-dept-input mt-1 w-40 px-1.5 py-0.5 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </td>
                  <td class="py-2 px-2.5 whitespace-nowrap">
                    <input
                      type="text"
                      data-ms-target="${escapeHtml(m.id)}"
                      value="${escapeHtml(m.targetDate || '')}"
                      class="ms-target-input w-28 px-1.5 py-1 text-xs tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </td>
                  <td class="py-2 px-2.5 whitespace-nowrap">
                    <select
                      data-ms-status="${escapeHtml(m.id)}"
                      class="ms-status-select px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${stCls}"
                    >
                      <option value="Overdue" ${m.status === 'Overdue' ? 'selected' : ''}>Overdue</option>
                      <option value="Done Late" ${m.status === 'Done Late' ? 'selected' : ''}>Done Late</option>
                      <option value="Due Soon" ${m.status === 'Due Soon' ? 'selected' : ''}>Due Soon</option>
                      <option value="Pending" ${m.status === 'Pending' ? 'selected' : ''}>Pending</option>
                      <option value="Completed" ${m.status === 'Completed' ? 'selected' : ''}>Completed</option>
                    </select>
                  </td>
                  <td class="py-2 px-2.5 whitespace-nowrap">
                    <input
                      type="text"
                      data-ms-compdate="${escapeHtml(m.id)}"
                      value="${escapeHtml(m.completionDate || '')}"
                      placeholder="—"
                      class="ms-compdate-input w-28 px-1.5 py-1 text-xs tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </td>
                  <td class="py-2 px-2.5">
                    <input
                      type="text"
                      data-ms-notes="${escapeHtml(m.id)}"
                      value="${escapeHtml(m.notes === '—' ? '' : m.notes || '')}"
                      placeholder="—"
                      class="ms-notes-input w-36 px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </td>
                  <td class="py-2 px-2.5 text-center whitespace-nowrap">
                    <button
                      type="button"
                      data-ms-complete-now="${escapeHtml(m.id)}"
                      class="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 border border-emerald-200 text-[10px] font-semibold cursor-pointer"
                    >
                      Complete
                    </button>
                  </td>
                </tr>
              `;
            })
            .join('');
        };

        dom.ppmReadinessTableBody.innerHTML = renderPhaseRows(ppmShown);
        dom.shipmentReadinessTableBody.innerHTML = renderPhaseRows(shipShown);
      }

      function downloadStyleStatusReport() {
        const msStyle = getMilestoneStyle();
        if (!msStyle) return;
        const lines = [
          `Style Status Report - ${msStyle.styleNumber}`,
          `Customer / Season: ${(msStyle.milestoneMeta && msStyle.milestoneMeta.buyerSeasonLabel) || msStyle.customer + ' · ' + msStyle.season}`,
          `Department: ${(msStyle.milestoneMeta && msStyle.milestoneMeta.department) || msStyle.department}`,
          `Color: ${(msStyle.milestoneMeta && msStyle.milestoneMeta.color) || msStyle.color}`,
          `Order Confirmation: ${(msStyle.milestoneMeta && msStyle.milestoneMeta.orderConfirmationLabel) || msStyle.orderConfirmationDate}`,
          `PCD: ${(msStyle.milestoneMeta && msStyle.milestoneMeta.pcdLabel) || msStyle.estPcdDate}`,
          `Ex-Factory / FOB: ${(msStyle.milestoneMeta && msStyle.milestoneMeta.exFactoryFobLabel) || msStyle.fobDate}`,
          '',
          'Phase,Checkpoint,Owner,Department,Target Date,Status,Completion Date,Notes',
          ...(msStyle.milestones || []).map((m) =>
            [m.phase, m.checkpoint, m.owner, m.department, m.targetDate, m.status, m.completionDate, m.notes]
              .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
              .join(',')
          )
        ];

        const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Style_Status_Report_${msStyle.styleNumber.replace(/\s+/g, '_')}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(`Downloaded Style Status Report for ${msStyle.styleNumber}.`);
      }

      function bindAllEvents() {
        dom.closeToastBtn.addEventListener('click', () => dom.toastBanner.classList.add('hidden'));

        dom.toggleArchivedBtn.addEventListener('click', () => {
          appState.showArchived = !appState.showArchived;
          renderOrdersTable();
          showToast(appState.showArchived ? 'Showing archived styles.' : 'Showing non-archived styles.');
        });

        dom.newStyleBtn.addEventListener('click', () => createNewStyleRecord(false));
        if (dom.clearAllStylesBtn) {
          dom.clearAllStylesBtn.addEventListener('click', async () => {
            const clearCompanyStyles = window.parent?.clearCompanyStyleOrders;
            if (typeof clearCompanyStyles !== 'function') {
              showToast('Company Style Order cleanup is unavailable. Refresh the application and try again.');
              return;
            }
            dom.clearAllStylesBtn.disabled = true;
            try {
              const cleared = await clearCompanyStyles();
              if (cleared === true) window.location.reload();
            } catch (error) {
              showToast(error instanceof Error ? error.message : 'Could not clear company Style Orders.');
            } finally {
              if (dom.clearAllStylesBtn.isConnected) dom.clearAllStylesBtn.disabled = false;
            }
          });
        }
        dom.collapseWorkbenchBtn.addEventListener('click', closeWorkbench);
        if (dom.backToListBtn) {
          dom.backToListBtn.addEventListener('click', closeWorkbench);
        }
        dom.saveAllWorkbenchBtn.addEventListener('click', () => {
          commitStyleInfoFormToModel(true);
        });

        if (dom.wbEditToggleBtn) {
          dom.wbEditToggleBtn.addEventListener('click', () => {
            const s = getActiveStyle();
            if (!s) return;
            if (styleInfoEditable) {
              commitStyleInfoFormToModel(false);
              setStyleInfoEditable(false);
            } else {
              setStyleInfoEditable(true);
            }
          });
        }

        dom.inlineWorkbenchPanel.addEventListener('change', (e) => {
          if (e.target === dom.wbCustomer) {
            populateDepartmentOptions(dom.wbCustomer.value);
            recalculateDateFieldsInForm();
            return;
          }
          const imgInput = e.target.closest('[data-style-img-input]');
          if (imgInput) {
            handleStyleImageUpload(imgInput);
            return;
          }
        });
        dom.inlineWorkbenchPanel.addEventListener('click', (e) => {
          const imgRemove = e.target.closest('[data-style-img-remove]');
          if (imgRemove) {
            handleStyleImageRemove(imgRemove.dataset.styleImgRemove);
            return;
          }
          const imgDl = e.target.closest('[data-style-img-download]');
          if (imgDl) {
            downloadStyleImage(imgDl.dataset.styleImgDownload);
          }
        });

        const styleImgLightbox = document.getElementById('styleImgLightbox');
        const styleImgLightboxImg = document.getElementById('styleImgLightboxImg');
        const styleImgLightboxDl = document.getElementById('styleImgLightboxDownload');
        const styleImgLightboxClose = document.getElementById('styleImgLightboxClose');
        let lightboxHideTimer = null;

        function styleImageFileName(key) {
          const s = getActiveStyle();
          const base = (s && (s.styleNumber || s.orderId || s.id)) || 'style';
          return `style-${String(base).replace(/[^a-z0-9_-]+/gi, '-')}-${key}.jpg`;
        }

        function showStyleImgLightbox(src, key) {
          if (!styleImgLightbox || !styleImgLightboxImg || !src) return;
          if (lightboxHideTimer) { clearTimeout(lightboxHideTimer); lightboxHideTimer = null; }
          styleImgLightboxImg.src = src;
          if (styleImgLightboxDl) {
            styleImgLightboxDl.href = src;
            styleImgLightboxDl.setAttribute('download', styleImageFileName(key));
          }
          styleImgLightbox.classList.remove('hidden');
        }

        function hideStyleImgLightbox() {
          if (!styleImgLightbox) return;
          styleImgLightbox.classList.add('hidden');
          if (styleImgLightboxImg) styleImgLightboxImg.removeAttribute('src');
        }

        document.querySelectorAll('[data-style-img-preview]').forEach((img) => {
          img.addEventListener('mouseenter', () => {
            const src = img.getAttribute('src');
            if (src) showStyleImgLightbox(src, img.dataset.styleImgPreview);
          });
          img.addEventListener('mouseleave', () => {
            lightboxHideTimer = setTimeout(hideStyleImgLightbox, 250);
          });
        });
        if (styleImgLightbox) {
          styleImgLightbox.addEventListener('mouseenter', () => {
            if (lightboxHideTimer) { clearTimeout(lightboxHideTimer); lightboxHideTimer = null; }
          });
          styleImgLightbox.addEventListener('mouseleave', hideStyleImgLightbox);
          styleImgLightbox.addEventListener('click', (e) => {
            if (e.target === styleImgLightbox) hideStyleImgLightbox();
          });
        }
        if (styleImgLightboxClose) {
          styleImgLightboxClose.addEventListener('click', hideStyleImgLightbox);
        }
        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && styleImgLightbox && !styleImgLightbox.classList.contains('hidden')) {
            hideStyleImgLightbox();
          }
        });

        function downloadStyleImage(key) {
          const s = getActiveStyle();
          const src = s ? s[STYLE_IMG_FIELD[key]] : '';
          if (!src) {
            showToast('No image to download for this view.');
            return;
          }
          const a = document.createElement('a');
          a.href = src;
          a.setAttribute('download', styleImageFileName(key));
          document.body.appendChild(a);
          a.click();
          a.remove();
        }

        if (dom.addInvoiceBtn) {
          dom.addInvoiceBtn.addEventListener('click', addShippingInvoice);
        }
        if (dom.refreshDeliveryBtn) {
          dom.refreshDeliveryBtn.addEventListener('click', () => {
            const s = getActiveStyle();
            if (s) loadDeliveryTracking(s);
          });
        }

        dom.restoreDefaultDataBtn.addEventListener('click', () => {
          showToast('Default sample data is not available; data is loaded from Supabase.');
        });

        dom.exportExcelBtn.addEventListener('click', () => {
          const rows = getFilteredTableStyles();
          if (!rows.length) {
            showToast('No rows in current view to export.');
            return;
          }
          const headers = [
            'Order ID',
            'Customer',
            'Style Number',
            'Indent No.',
            'Department',
            'Product Category',
            'Quantity',
            'Color',
            'Confirmation Date',
            'FOB Date',
            'Ex-Factory Date',
            'Description',
            'Style Type',
            'Order Stage',
            'Booking SAM / PC',
            'Currency Rate (INR/FCY)',
            'FOB Price (EUR)',
            'Total FOB Price (EUR)',
            'FOB Price (INR)',
            'Total FOB Price (INR)',
            'Est. PCD Date',
            'Season',
            'Team',
            'Created By',
            'Status'
          ];
          const csvLines = [
            headers.join(','),
            ...rows.map((s) => {
              const qty = Number(s.orderQuantity || 0);
              const fobEur = Number(s.fobPriceEur || 0);
              const rate = Number(s.currencyRateInr || 0);
              const totEur = qty * fobEur;
              return [
                s.orderId,
                s.customer,
                s.styleNumber,
                s.indentNo,
                s.department,
                s.productCategory,
                qty,
                s.color,
                s.orderConfirmationDate,
                s.fobDate,
                s.exFactoryDate,
                s.description,
                s.styleType,
                s.orderStage,
                s.bookingSam,
                rate,
                fobEur.toFixed(2),
                totEur.toFixed(2),
                (fobEur * rate).toFixed(2),
                (totEur * rate).toFixed(2),
                s.estPcdDate,
                s.season,
                s.team,
                s.createdBy,
                s.status
              ]
                .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
                .join(',');
            })
          ];
          const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Style_Orders_${appState.activeStatusTab.replace(/\s+/g, '_')}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast(`Exported ${rows.length} style order(s) to Excel CSV.`);
        });

        dom.exportPdfBtn.addEventListener('click', () => {
          showToast('Opening print / Save as PDF view...');
          window.print();
        });

        // Sub-tab switching
        dom.subtabButtons.forEach((btn) => {
          btn.addEventListener('click', () => {
            setSubTab(btn.dataset.subtab);
          });
        });

        dom.workbenchStyleSelector.addEventListener('change', (e) => {
          appState.selectedStyleId = e.target.value;
          loadStyleIntoStyleInfoForm();
          if (appState.activeSubTab === 'color-variants') renderColorVariantsTab();
          if (appState.activeSubTab === 'po-delivery') renderPoDeliveryTab();
        });

        // Auto-calc FOB totals on input
        [dom.wbOrderQuantity, dom.wbFobPriceEur, dom.wbCurrencyRateInr].forEach((inp) => {
          inp.addEventListener('input', recalculateFobFieldsInForm);
        });

        // Auto-calc dates / order stage
        [dom.wbFobDate, dom.wbOrderConfirmationDate].forEach((inp) => {
          inp.addEventListener('input', recalculateDateFieldsInForm);
          inp.addEventListener('change', recalculateDateFieldsInForm);
        });
        if (dom.wbDepartment) dom.wbDepartment.addEventListener('change', recalculateDateFieldsInForm);
        if (dom.wbStyleType) dom.wbStyleType.addEventListener('change', recalculateDateFieldsInForm);
        if (dom.wbStatusTab) {
          dom.wbStatusTab.addEventListener('change', async () => {
            const style = getActiveStyle();
            if (!style || dom.wbStatusTab.value !== 'Confirm Order' || style.status === 'Confirm Order') {
              recalculateDateFieldsInForm();
              return;
            }
            if (appState.draftStyle && style.id === appState.draftStyle.id) {
              dom.wbStatusTab.value = style.status || 'Buyer Enquiry';
              showToast('Save the new style record before confirming its order.');
              recalculateDateFieldsInForm();
              return;
            }
            if (!window.orderConfirmationModal || typeof window.orderConfirmationModal.open !== 'function') {
              dom.wbStatusTab.value = style.status || 'Buyer Enquiry';
              showToast('Order confirmation is unavailable. Refresh the application and try again.');
              recalculateDateFieldsInForm();
              return;
            }

            const previousStatus = style.status || 'Buyer Enquiry';
            const order = confirmationOrderFromWorkbench(style);
            dom.wbStatusTab.value = previousStatus;
            dom.wbStatusTab.disabled = true;
            try {
              const confirmation = await window.orderConfirmationModal.open(order);
              if (!confirmation) return;
              dom.wbStatusTab.value = 'Confirm Order';
              commitStyleInfoFormToModel(false);
              const activeStyle = getActiveStyle();
              if (!activeStyle) return;
              applyConfirmationToStyle(activeStyle, confirmation);
              saveStateToStorage();
              renderOrdersTable();
              populateStyleSelectors();
              loadStyleIntoStyleInfoForm();
              showToast(`Confirmed order "${activeStyle.styleNumber}".`);
            } catch (error) {
              dom.wbStatusTab.value = previousStatus;
              showToast(`Could not confirm order: ${error.message}`);
            } finally {
              dom.wbStatusTab.disabled = false;
              recalculateDateFieldsInForm();
            }
          });
        }

        // Color Variants events
        dom.addColorVariantBtn.addEventListener('click', addColorVariant);
        dom.syncOrderQtyFromColorsBtn.addEventListener('click', () => {
          const s = getActiveStyle();
          if (!s) return;
          const sum = (s.colorVariants || []).reduce((a, b) => a + Number(b.quantity || 0), 0);
          s.orderQuantity = sum;
          dom.wbOrderQuantity.value = sum;
          recalculateFobFieldsInForm();
          saveStateToStorage();
          renderOrdersTable();
          renderColorVariantsTab();
          showToast(`Updated Order Quantity to ${formatInt(sum)} from color variants.`);
        });

        dom.colorVariantsTableBody.addEventListener('input', (e) => {
          const s = getActiveStyle();
          if (!s) return;

          const inp = e.target.closest('.cv-qty-input');
          if (inp) {
            const cv = (s.colorVariants || []).find((item) => item.id === inp.dataset.cvId);
            if (!cv) return;
            cv.quantity = Math.max(0, parseInt(inp.value, 10) || 0);
            saveStateToStorage();
            const totalColorQty = (s.colorVariants || []).reduce((a, b) => a + Number(b.quantity || 0), 0);
            dom.cvTotalColorQty.textContent = formatInt(totalColorQty);
            dom.colorHelperNote.textContent = `Total color quantity: ${formatInt(totalColorQty)} (auto-updated from color variants)`;
            const st = computeColorSyncStatus(s.colorVariants.length, totalColorQty, Number(s.orderQuantity || 0));
            dom.cvStatusBadge.textContent = st.label;
            dom.cvStatusBadge.className = st.cls;
            return;
          }

          const notesInp = e.target.closest('.cv-notes-input');
          if (notesInp) {
            const cv = (s.colorVariants || []).find((item) => item.id === notesInp.dataset.cvNotesId);
            if (cv) {
              cv.notes = notesInp.value;
              saveStateToStorage();
            }
          }
        });

        dom.colorVariantsTableBody.addEventListener('click', (e) => {
          const btn = e.target.closest('button[data-remove-cv]');
          if (!btn) return;
          const s = getActiveStyle();
          if (!s) return;
          s.colorVariants = (s.colorVariants || []).filter((item) => item.id !== btn.dataset.removeCv);
          saveStateToStorage();
          renderColorVariantsTab();
          showToast('Deleted color variant.');
        });

        // PO & Size-Wise Delivery events
        dom.sizeGroupSelect.addEventListener('change', (e) => {
          const s = getActiveStyle();
          if (!s) return;
          s.sizeGroupId = e.target.value;
          saveStateToStorage();
          renderPoDeliveryTab();
        });

        dom.confirmSizeGroupBtn.addEventListener('click', () => {
          const s = getActiveStyle();
          if (!s) return;
          const grp = getSelectedSizeGroup(s);
          showToast(`Confirmed size group ${grp.code} (${grp.sizes.join(', ')}).`);
        });

        dom.toggleManageSizeGroupsBtn.addEventListener('click', () => {
          dom.manageSizeGroupsBox.classList.toggle('hidden');
        });

        dom.closeManageSizeGroupsBtn.addEventListener('click', () => {
          dom.manageSizeGroupsBox.classList.add('hidden');
        });

        dom.saveNewSizeGroupBtn.addEventListener('click', async () => {
          const code = dom.newSizeGroupCode.value.trim();
          const sizesRaw = dom.newSizeGroupSizes.value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 8);

          if (!code || sizesRaw.length === 0) {
            showToast('Enter a size group code and comma-separated sizes.');
            return;
          }

          const newGroup = {
            id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid(),
            code,
            sizes: sizesRaw
          };
          if (sbClient && companyId) {
            const { error } = await sbClient.from('size_groups').insert({
              id: newGroup.id,
              company_id: companyId,
              name: code,
              sizes: sizesRaw,
              is_active: true
            });
            if (error) {
              showToast(`Could not save size group: ${error.message}`);
              return;
            }
          }
          appState.sizeGroups.push(newGroup);
          const s = getActiveStyle();
          if (s) s.sizeGroupId = newGroup.id;
          dom.newSizeGroupCode.value = '';
          dom.newSizeGroupSizes.value = '';
          dom.manageSizeGroupsBox.classList.add('hidden');
          saveStateToStorage();
          renderPoDeliveryTab();
          showToast(`Saved size group "${code}".`);
        });

        if (dom.addPoShortBtn) dom.addPoShortBtn.addEventListener('click', addPurchaseOrder);
        dom.exportPoExcelBtn.addEventListener('click', exportPoToExcel);

        dom.purchaseOrdersTableBody.addEventListener('click', (e) => {
          const s = getActiveStyle();
          if (!s) return;

          const toggleBtn = e.target.closest('[data-toggle-po]');
          if (toggleBtn) {
            const po = (s.purchaseOrders || []).find((p) => p.id === toggleBtn.dataset.togglePo);
            if (po) {
              po.expanded = !po.expanded;
              saveStateToStorage();
              renderPoDeliveryTab();
            }
            return;
          }

          const delPoBtn = e.target.closest('[data-delete-po]');
          if (delPoBtn) {
            s.purchaseOrders = (s.purchaseOrders || []).filter((p) => p.id !== delPoBtn.dataset.deletePo);
            syncOrderQtyFromPurchaseOrders(s, { silent: true });
            saveStateToStorage();
            renderPoDeliveryTab();
            showToast('Deleted purchase order.');
            return;
          }

          const addDelBtn = e.target.closest('[data-add-del-po]');
          if (addDelBtn) {
            const poId = addDelBtn.dataset.addDelPo;
            const po = (s.purchaseOrders || []).find((p) => p.id === poId);
            if (!po) return;
            if (!String(po.poNumber || '').trim()) {
              showToast('Enter the PO number supplied by the buyer before adding deliveries.');
              dom.purchaseOrdersTableBody.querySelector(`[data-po-number="${poId}"]`)?.focus();
              return;
            }
            const colorInp = dom.purchaseOrdersTableBody.querySelector(`[data-new-del-color="${poId}"]`);
            const dateInp = dom.purchaseOrdersTableBody.querySelector(`[data-new-del-date="${poId}"]`);
            const locInp = dom.purchaseOrdersTableBody.querySelector(`[data-new-del-loc="${poId}"]`);
            const qtyInp = dom.purchaseOrdersTableBody.querySelector(`[data-new-del-qty="${poId}"]`);
            if (!Array.isArray(po.deliveries)) po.deliveries = [];
            po.deliveries.push({
              id: 'del-' + Date.now(),
              color: (colorInp && colorInp.value.trim()) || s.color || '',
              deliveryDate: (dateInp && dateInp.value) || po.fobDate || '',
              location: (locInp && locInp.value.trim()) || '',
              quantity: qtyInp && qtyInp.value !== '' ? Math.max(0, parseInt(qtyInp.value, 10) || 0) : null
            });
            syncOrderQtyFromPurchaseOrders(s, { silent: true });
            saveStateToStorage();
            renderPoDeliveryTab();
            showToast(`Added delivery row to ${po.poNumber}.`);
            return;
          }

          const remDelBtn = e.target.closest('[data-del-po]');
          if (remDelBtn) {
            const po = (s.purchaseOrders || []).find((p) => p.id === remDelBtn.dataset.delPo);
            if (!po) return;
            po.deliveries = (po.deliveries || []).filter((d) => d.id !== remDelBtn.dataset.delId);
            syncOrderQtyFromPurchaseOrders(s, { silent: true });
            saveStateToStorage();
            renderPoDeliveryTab();
            showToast('Removed delivery row.');
          }
        });

        dom.purchaseOrdersTableBody.addEventListener('change', (e) => {
          const s = getActiveStyle();
          if (!s) return;

          const poNumberInput = e.target.closest('[data-po-number]');
          if (poNumberInput) {
            const po = (s.purchaseOrders || []).find((item) => item.id === poNumberInput.dataset.poNumber);
            if (!po) return;
            const poNumber = String(poNumberInput.value || '').trim();
            if (!poNumber) {
              poNumberInput.value = po.poNumber || '';
              showToast('Enter the PO number supplied by the buyer.');
              poNumberInput.focus();
              return;
            }
            const duplicate = (s.purchaseOrders || []).some(item =>
              item.id !== po.id &&
              String(item.poNumber || '').trim().toLocaleLowerCase() === poNumber.toLocaleLowerCase()
            );
            if (duplicate) {
              poNumberInput.value = po.poNumber || '';
              showToast('This PO number is already used for this style.');
              poNumberInput.focus();
              return;
            }
            po.poNumber = poNumber;
            poNumberInput.value = poNumber;
            saveStateToStorage();
            renderPoDeliveryTab();
            showToast('Buyer PO number saved.');
            return;
          }

          const qtyInp = e.target.closest('.po-size-qty-input');
          if (qtyInp) {
            const po = (s.purchaseOrders || []).find((p) => p.id === qtyInp.dataset.poId);
            if (!po) return;
            if (!po.sizeQtys) po.sizeQtys = {};
            po.sizeQtys[qtyInp.dataset.size] = Math.max(0, parseInt(qtyInp.value, 10) || 0);
            syncOrderQtyFromPurchaseOrders(s, { silent: true });
            saveStateToStorage();
            renderPoDeliveryTab();
            return;
          }

          const priceInp = e.target.closest('.po-size-price-input');
          if (priceInp) {
            const po = (s.purchaseOrders || []).find((p) => p.id === priceInp.dataset.pricePo);
            if (!po) return;
            if (!po.sizePrices) po.sizePrices = {};
            po.sizePrices[priceInp.dataset.size] = Math.max(0, parseFloat(priceInp.value) || 0);
            saveStateToStorage();
            return;
          }

          const delQtyInp = e.target.closest('.del-qty-input');
          if (delQtyInp) {
            const po = (s.purchaseOrders || []).find((p) => p.id === delQtyInp.dataset.delQtyPo);
            const del = po && (po.deliveries || []).find((d) => d.id === delQtyInp.dataset.delQtyId);
            if (!del) return;
            del.quantity = delQtyInp.value === '' ? null : Math.max(0, parseInt(delQtyInp.value, 10) || 0);
            syncOrderQtyFromPurchaseOrders(s, { silent: true });
            saveStateToStorage();
          }
        });

        dom.purchaseOrdersTableBody.addEventListener('input', (e) => {
          if (!e.target.matches('.po-size-qty-input, .po-size-price-input, .del-qty-input')) return;
          const s = getActiveStyle();
          if (!s) return;
          const activeSizes = (getSelectedSizeGroup(s).sizes || [])
            .map(size => String(size).trim())
            .filter(Boolean)
            .slice(0, 8);
          renderPoDeliveryFooter(s, activeSizes, true);
        });

        // Milestones events
        dom.milestoneStyleSelect.addEventListener('change', (e) => {
          appState.milestoneStyleId = e.target.value;
          renderMilestonesTab();
        });

        dom.msFilterPills.forEach((pill) => {
          pill.addEventListener('click', () => {
            appState.milestoneStatusFilter = pill.dataset.msfilter;
            renderMilestonesTab();
          });
        });

        dom.msSelectAllCheckbox.addEventListener('change', (e) => {
          const msStyle = getMilestoneStyle();
          if (!msStyle) return;
          const checked = e.target.checked;
          (msStyle.milestones || []).forEach((m) => {
            m.selected = checked;
          });
          renderMilestonesTab();
        });

        dom.msBulkMarkCompletedBtn.addEventListener('click', async () => {
          const msStyle = getMilestoneStyle();
          if (!msStyle) return;
          const toComplete = (msStyle.milestones || []).filter((m) => m.selected);
          if (toComplete.length === 0) {
            showToast('Select at least one checkpoint first.');
            return;
          }
          for (const m of toComplete) {
            m.status = 'Completed';
            if (!m.completionDate || m.completionDate === '—') {
              m.completionDate = formatDisplayDate(todayISO());
            }
            m.selected = false;
            await persistMilestone(m, msStyle);
          }
          renderMilestonesTab();
          showToast(`Marked ${toComplete.length} checkpoint(s) as Completed.`);
        });

        dom.addMilestoneCheckpointBtn.addEventListener('click', async () => {
          const msStyle = getMilestoneStyle();
          if (!msStyle) return;
          if (!Array.isArray(msStyle.milestones)) msStyle.milestones = [];
          const nextNum = msStyle.milestones.length + 1;
          const checkpointName = `Custom Checkpoint #${nextNum}`;
          let defId = null;
          if (sbClient && companyId) {
            const maxOrder = milestoneDefinitions.reduce((mx, d) => Math.max(mx, Number(d.display_order || 0)), 0);
            const { data: defRow, error: defErr } = await sbClient
              .from('milestone_definitions')
              .insert({
                company_id: companyId,
                name: checkpointName,
                category: 'Shipment Readiness',
                department_name: 'Merchandising',
                display_order: maxOrder + 1,
                is_active: true
              })
              .select('id')
              .single();
            if (defErr) {
              showToast(`Could not add checkpoint: ${defErr.message}`);
              return;
            }
            defId = defRow.id;
            milestoneDefinitions.push({
              id: defId,
              company_id: companyId,
              name: checkpointName,
              category: 'Shipment Readiness',
              department_name: 'Merchandising',
              default_offset_days: 0,
              default_direction: 'before',
              default_reference_date: 'FOB Date',
              display_order: maxOrder + 1,
              is_active: true
            });
          }
          const m = {
            id: 'ms-' + Date.now(),
            milestoneDefinitionId: defId,
            phase: 'Shipment Readiness',
            stepBadge: `Step #${nextNum}`,
            linkedLabel: 'Linked to FOB',
            checkpoint: checkpointName,
            owner: '',
            department: 'Merchandising',
            targetDate: formatDisplayDate(todayISO()),
            _targetIso: todayISO(),
            status: 'Pending',
            _storedStatus: 'pending',
            completionDate: '—',
            _completedOn: null,
            notes: '',
            selected: false
          };
          msStyle.milestones.push(m);
          renderMilestonesTab();
          if (defId) await persistMilestone(m, msStyle);
          showToast('Added new milestone checkpoint.');
        });

        const handleMilestoneContainerChange = (e) => {
          const msStyle = getMilestoneStyle();
          if (!msStyle) return;

          const selBox = e.target.closest('input[data-ms-select]');
          if (selBox) {
            const m = (msStyle.milestones || []).find((x) => x.id === selBox.dataset.msSelect);
            if (m) {
              m.selected = selBox.checked;
              renderMilestonesTab();
            }
            return;
          }

          const stSelect = e.target.closest('select[data-ms-status]');
          if (stSelect) {
            const m = (msStyle.milestones || []).find((x) => x.id === stSelect.dataset.msStatus);
            if (m) {
              m.status = stSelect.value;
              if (m.status === 'Completed' && (!m.completionDate || m.completionDate === '—')) {
                m.completionDate = formatDisplayDate(todayISO());
              }
              persistMilestone(m, msStyle);
              renderMilestonesTab();
            }
            return;
          }

          const ownerInp = e.target.closest('input[data-ms-owner]');
          if (ownerInp) {
            const m = (msStyle.milestones || []).find((x) => x.id === ownerInp.dataset.msOwner);
            if (m) {
              m.owner = ownerInp.value.trim() || '';
              persistMilestone(m, msStyle);
            }
            return;
          }

          const deptInp = e.target.closest('input[data-ms-dept]');
          if (deptInp) {
            const m = (msStyle.milestones || []).find((x) => x.id === deptInp.dataset.msDept);
            if (m) {
              m.department = deptInp.value.trim();
              if (sbClient && companyId && m.milestoneDefinitionId) {
                sbClient.from('milestone_definitions')
                  .update({ department_name: m.department, updated_at: new Date().toISOString() })
                  .eq('id', m.milestoneDefinitionId)
                  .eq('company_id', companyId)
                  .then(({ error }) => {
                    if (error) showToast(`Could not save department: ${error.message}`);
                  });
                const def = milestoneDefinitions.find((d) => d.id === m.milestoneDefinitionId);
                if (def) def.department_name = m.department;
              }
            }
            return;
          }

          const targetInp = e.target.closest('input[data-ms-target]');
          if (targetInp) {
            const m = (msStyle.milestones || []).find((x) => x.id === targetInp.dataset.msTarget);
            if (m) {
              m.targetDate = targetInp.value.trim() || '—';
              m._targetIso = parseDisplayDate(m.targetDate) || m._targetIso;
              persistMilestone(m, msStyle);
            }
            return;
          }

          const compInp = e.target.closest('input[data-ms-compdate]');
          if (compInp) {
            const m = (msStyle.milestones || []).find((x) => x.id === compInp.dataset.msCompdate);
            if (m) {
              m.completionDate = compInp.value.trim() || '—';
              m._completedOn = parseDisplayDate(m.completionDate) || m._completedOn;
              persistMilestone(m, msStyle);
            }
            return;
          }

          const notesInp = e.target.closest('input[data-ms-notes]');
          if (notesInp) {
            const m = (msStyle.milestones || []).find((x) => x.id === notesInp.dataset.msNotes);
            if (m) {
              m.notes = notesInp.value.trim() || '';
              persistMilestone(m, msStyle);
            }
          }
        };

        const handleMilestoneContainerClick = (e) => {
          const btn = e.target.closest('button[data-ms-complete-now]');
          if (!btn) return;
          const msStyle = getMilestoneStyle();
          if (!msStyle) return;
          const m = (msStyle.milestones || []).find((x) => x.id === btn.dataset.msCompleteNow);
          if (m) {
            m.status = 'Completed';
            if (!m.completionDate || m.completionDate === '—') {
              m.completionDate = formatDisplayDate(todayISO());
            }
            persistMilestone(m, msStyle);
            renderMilestonesTab();
            showToast(`Completed "${m.checkpoint}".`);
          }
        };

        dom.ppmReadinessTableBody.addEventListener('change', handleMilestoneContainerChange);
        dom.shipmentReadinessTableBody.addEventListener('change', handleMilestoneContainerChange);
        dom.ppmReadinessTableBody.addEventListener('click', handleMilestoneContainerClick);
        dom.shipmentReadinessTableBody.addEventListener('click', handleMilestoneContainerClick);
        dom.downloadStyleStatusReportBtn.addEventListener('click', downloadStyleStatusReport);

        // Main Status Tabs
        dom.statusTabButtons.forEach((btn) => {
          btn.addEventListener('click', () => {
            appState.activeStatusTab = btn.dataset.status;
            renderOrdersTable();
          });
        });

        // Search & Filters
        const triggerSearch = () => {
          appState.searchQuery = dom.searchStylesInput.value;
          dom.clearSearchBtn.classList.toggle('hidden', appState.searchQuery.length === 0);
          renderOrdersTable();
        };

        dom.searchStylesInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            triggerSearch();
          }
        });
        dom.searchStylesInput.addEventListener('input', () => {
          dom.clearSearchBtn.classList.toggle('hidden', dom.searchStylesInput.value.length === 0);
        });
        dom.clearSearchBtn.addEventListener('click', () => {
          dom.searchStylesInput.value = '';
          appState.searchQuery = '';
          dom.clearSearchBtn.classList.add('hidden');
          renderOrdersTable();
        });
        dom.searchBtn.addEventListener('click', triggerSearch);

        dom.resetFiltersBtn.addEventListener('click', () => {
          appState.searchQuery = '';
          appState.customer = 'ALL';
          appState.team = 'ALL';
          appState.season = 'ALL';
          appState.product = 'ALL';
          appState.createdBy = 'ALL';
          dom.searchStylesInput.value = '';
          dom.clearSearchBtn.classList.add('hidden');
          renderOrdersTable();
          showToast('Reset all search and filter selections.');
        });

        dom.filterCustomer.addEventListener('change', (e) => {
          appState.customer = e.target.value;
          renderOrdersTable();
        });
        dom.filterTeam.addEventListener('change', (e) => {
          appState.team = e.target.value;
          renderOrdersTable();
        });
        dom.filterSeason.addEventListener('change', (e) => {
          appState.season = e.target.value;
          renderOrdersTable();
        });
        dom.filterProduct.addEventListener('change', (e) => {
          appState.product = e.target.value;
          renderOrdersTable();
        });
        dom.filterCreatedBy.addEventListener('change', (e) => {
          appState.createdBy = e.target.value;
          renderOrdersTable();
        });

        // Table Row Click & Actions
        dom.styleOrdersTableBody.addEventListener('mousedown', (e) => {
          if (e.target.closest('select[data-row-status]')) {
            e.stopPropagation();
          }
        });
        dom.styleOrdersTableBody.addEventListener('click', (e) => {
          if (e.target.closest('select[data-row-status]')) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          const btn = e.target.closest('button[data-row-action]');
          if (btn) {
            e.preventDefault();
            e.stopPropagation();
            const action = btn.dataset.rowAction;
            const id = btn.dataset.id;
            if (!id) return;

            if (action === 'view' || action === 'edit') {
              const target = appState.styles.find((s) => String(s.id) === String(id));
              if (!target) {
                console.warn(`[StyleOrdersV2] Style not found for id: ${id}`);
                showToast('Could not find that style record.');
                return;
              }
              openWorkbench(id, 'style-info');
              setStyleInfoEditable(true);
            } else if (action === 'duplicate') {
              const source = appState.styles.find((s) => s.id === id);
              if (!source) return;
              const copy = JSON.parse(JSON.stringify(source));
              const newId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid();
              copy.id = newId;
              copy.orderId = `V2-${Date.now().toString(36).toUpperCase()}`;
              copy.indentNo = `${source.indentNo || ''}-COPY`;
              copy.colorVariants = (copy.colorVariants || []).map((cv) => ({
                ...cv,
                id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid()
              }));
              copy.purchaseOrders = (copy.purchaseOrders || []).map((po) => ({
                ...po,
                id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : generateUuid()
              }));
              copy.milestones = [];
              appState.styles.unshift(copy);
              appState.selectedStyleId = copy.id;
              saveStateToStorage();
              renderOrdersTable();
              openWorkbench(copy.id, 'style-info');
              showToast(`Duplicated style "${source.styleNumber}".`);
            } else if (action === 'delete') {
              const rec = appState.styles.find((s) => s.id === id);
              appState.styles = appState.styles.filter((s) => s.id !== id);
              if (appState.selectedStyleId === id) {
                appState.selectedStyleId = appState.styles[0] ? appState.styles[0].id : '';
              }
              saveStateToStorage();
              renderOrdersTable();
              populateStyleSelectors();
              loadStyleIntoStyleInfoForm();
              showToast(`Deleted style "${rec ? rec.styleNumber : id}".`);
            }
            return;
          }

          const tr = e.target.closest('tr[data-row-id]');
          if (tr && tr.dataset.rowId) {
            openWorkbench(tr.dataset.rowId, appState.activeSubTab || 'style-info');
          }
        });

        dom.styleOrdersTableBody.addEventListener('change', async (e) => {
          const sel = e.target.closest('select[data-row-status]');
          if (!sel) return;
          const rec = appState.styles.find((s) => s.id === sel.dataset.rowStatus);
          if (!rec || rec.status === sel.value) return;
          if (sel.value === 'Confirm Order') {
            const previousStatus = rec.status;
            sel.value = previousStatus;
            if (!window.orderConfirmationModal || typeof window.orderConfirmationModal.open !== 'function') {
              showToast('Order confirmation is unavailable. Refresh the application and try again.');
              return;
            }
            sel.disabled = true;
            try {
              const confirmation = await window.orderConfirmationModal.open(rec);
              if (!confirmation) return;
              applyConfirmationToStyle(rec, confirmation);
              saveStateToStorage();
              renderOrdersTable();
              populateStyleSelectors();
              loadStyleIntoStyleInfoForm();
              showToast(`Confirmed order "${rec.styleNumber}".`);
            } catch (error) {
              showToast(`Could not confirm order: ${error.message}`);
            } finally {
              sel.disabled = false;
            }
            return;
          }
          rec.status = sel.value;
          saveStateToStorage();
          renderOrdersTable();
          populateStyleSelectors();
          loadStyleIntoStyleInfoForm();
          showToast(`Moved "${rec.styleNumber}" to ${rec.status}.`);
        });
      }

      async function init() {
        bindAllEvents();
        try {
          const ok = await initSupabase();
          if (ok) {
            await loadFromSupabase();
          }
        } catch (err) {
          console.error('V2 init error:', err);
          showToast(`Could not load style orders: ${err.message}`);
        }
        if (appState.styles.length) {
          if (!appState.selectedStyleId) appState.selectedStyleId = appState.styles[0].id;
          const ms = appState.styles.find((s) => s.id === appState.milestoneStyleId);
          if (!ms) appState.milestoneStyleId = appState.styles[0].id;
        }
        populateStyleSelectors();
        renderOrdersTable();
        loadStyleIntoStyleInfoForm();
        renderColorVariantsTab();
        renderPoDeliveryTab();
        renderMilestonesTab();
        createNewStyleRecord(true);
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
      } else {
        init();
      }
    })();
