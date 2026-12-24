(function() {
  const state = {
    raw: null,
    data: null,
    chart: null,
    lineCurveChart: null,
    source: 'supabase',
    warnings: [],
    loading: false,
    initialized: false
  };
  const monthFormatter = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });
  const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
  const currencyFormat = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  });
  const preciseCurrencyFormat = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function firstDefined(...values) {
    return values.find(value => value !== undefined && value !== null && value !== '');
  }

  function normalizeHeaders(record) {
    const aliases = {
      name: 'name',
      id: 'id',
      lines: 'lines',
      linecount: 'lineCount',
      linestart: 'lineStart',
      hoursperday: 'hoursPerDay',
      dayspermonth: 'daysPerMonth',
      dailycapacity: 'dailyCapacity',
      dailystitchingcapacity: 'dailyStitchingCapacity',
      avgefficiency: 'avgEfficiency',
      monthlyactualsam: 'monthlyActualSam',
      sam: 'sam',
      buyer: 'buyer',
      color: 'color',
      status: 'status',
      quantity: 'quantity',
      orderquantity: 'orderQuantity',
      orderid: 'orderId',
      factories: 'factories',
      floors: 'floors',
      units: 'units',
      styleorders: 'styleOrders',
      allocations: 'allocations',
      manpowerplans: 'manpowerPlans',
      manpowermatrix: 'manpowerMatrix',
      manpowerdesignations: 'manpowerDesignations',
      warnings: 'warnings',
      factorycapacitymaster: 'factory_capacity_master',
      factoryallocations: 'factory_allocations',
      factorymanpowerplans: 'factory_manpower_plans',
      productionplans: 'productionPlans',
      factoryid: 'factoryId',
      factoryname: 'factoryName',
      floornameornumber: 'floorName',
      floorname: 'floorName',
      floorid: 'floorId',
      linenumber: 'lineNumber',
      lineno: 'lineNumber',
      styleorderid: 'styleOrderId',
      dailyoperatinghours: 'dailyOperatingHours',
      numberofworkingdays: 'numberOfWorkingDays',
      allocatedquantity: 'allocatedQuantity',
      allocatedqty: 'allocatedQuantity',
      garmentsam: 'garmentSam',
      componentsam: 'componentSam',
      targetefficiency: 'targetEfficiency',
      targetefficiencypercent: 'targetEfficiency',
      stylenumber: 'styleNumber',
      deliverydate: 'deliveryDate',
      completiondate: 'completionDate',
      deliverycompletiondate: 'completionDate',
      stylename: 'styleName',
      stylecode: 'styleCode',
      stylenamecode: 'styleName',
      buyername: 'buyerName',
      productcategory: 'productCategory',
      dailyoutput: 'dailyOutput',
      linesrequired: 'linesRequired',
      planneddays: 'plannedDays',
      startdate: 'startDate',
      enddate: 'endDate',
      unitprice: 'unitPrice',
      productionvalue: 'productionValue',
      shippedquantity: 'shippedQuantity',
      shippingvalue: 'shippingValue',
      createdat: 'createdAt',
      grade: 'grade',
      efficiencyfactor: 'efficiencyFactor',
      dailywage: 'dailyWage',
      monthlybasesalary: 'monthly_base_salary',
      workingdayspermonth: 'working_days_per_month',
      designationcounts: 'designation_counts',
      grademixpercent: 'gradeMixPercent',
      gradelabel: 'gradeLabel',
      sammin: 'samMin',
      sammax: 'samMax',
      helperdailywage: 'helperDailyWage',
      checkerdailywage: 'checkerDailyWage',
      pressmandailywage: 'pressmanDailyWage',
      helpertotailorratio: 'helperToTailorRatio',
      checkertotailorratio: 'checkerToTailorRatio',
      pressmantotailorratio: 'pressmanToTailorRatio',
      totalorderquantity: 'totalOrderQuantity'
    };
    const normalized = { ...record };
    Object.entries(record).forEach(([key, value]) => {
      const compact = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (aliases[compact]) normalized[aliases[compact]] = value;
    });
    return normalized;
  }

  function asNumber(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function normalizeEfficiency(value) {
    const efficiency = asNumber(value);
    if (efficiency === null) return null;
    return efficiency > 1 ? efficiency / 100 : efficiency;
  }

  function normalizeFactory(record) {
    return {
      id: String(firstDefined(record.id, record.factoryId, record.factory_id, '')),
      name: String(firstDefined(record.name, record.unit_name, record.factoryName, record.factory_name, '')),
      hours: asNumber(firstDefined(record.dailyOperatingHours, record.daily_operating_hours, record.hours_per_day, record.hoursPerDay)),
      workingDays: asNumber(firstDefined(record.numberOfWorkingDays, record.number_of_working_days, record.days_per_month, record.daysPerMonth)),
      lines: asNumber(firstDefined(record.lines, record.lineCount, record.line_count)),
      dailyCapacity: asNumber(firstDefined(record.dailyStitchingCapacity, record.daily_stitching_capacity, record.dailyCapacity)),
      efficiency: normalizeEfficiency(firstDefined(record.targetEfficiency, record.target_efficiency, record.avg_efficiency, record.avgEfficiency)),
      monthlySamMinutes: asNumber(firstDefined(record.monthly_actual_sam, record.monthlySamMinutes, record.monthlyActualSam))
    };
  }

  function normalizeFloor(record, factories) {
    const factoryId = String(firstDefined(record.factoryId, record.factory_id, record.factory_capacity_master_id, ''));
    const factory = factories.find(item => item.id && item.id === factoryId);
    return {
      id: String(firstDefined(record.id, record.unit_id, record.floorId, '')),
      name: String(firstDefined(record.floorName, record.floor_name, record.name, '')),
      factoryId,
      factoryName: String(firstDefined(record.factoryName, record.factory_name, factory?.name, '')),
      lineStart: asNumber(firstDefined(record.lineStart, record.line_start)) || 1,
      lines: asNumber(firstDefined(record.lines, record.lineCount, record.line_count)) || 0,
      hours: asNumber(firstDefined(record.dailyOperatingHours, record.daily_operating_hours, record.hoursPerDay, factory?.hours)),
      workingDays: asNumber(firstDefined(record.numberOfWorkingDays, record.number_of_working_days, record.daysPerMonth, factory?.workingDays)),
      dailyCapacity: asNumber(firstDefined(record.dailyStitchingCapacity, record.daily_stitching_capacity)),
      efficiency: normalizeEfficiency(firstDefined(record.targetEfficiency, record.target_efficiency, factory?.efficiency))
    };
  }

  function normalizeAllocation(record, styleOrders, factories) {
    const orderId = String(firstDefined(record.styleOrderId, record.style_order_id, record.orderId, record.order_id, ''));
    const order = styleOrders.find(item => String(item.id || '') === orderId) || {};
    const factoryNameValue = String(firstDefined(record.factoryName, record.factory_name, record.factory, ''));
    const factoryName = factoryNameValue.split(/\s+\(/, 1)[0].trim();
    const factoryId = String(firstDefined(record.factoryId, record.factory_id, ''));
    const encodedFloor = factoryNameValue.match(/\(([^:]+):/);
    const lineNumbers = [...new Set(
      (factoryNameValue.match(/\bLine\s+0*\d+\b/gi) || [])
        .map(line => Number(line.match(/\d+/)?.[0]))
        .filter(Number.isFinite)
    )];
    const factory = factories.find(item =>
      (factoryId && item.id === factoryId) ||
      (factoryName && item.name.toLowerCase() === factoryName.toLowerCase())
    );
    const status = String(firstDefined(record.status, 'allocated')).toLowerCase();
    const targetEfficiency = normalizeEfficiency(firstDefined(
      record.targetEfficiency, record.target_efficiency,
      order.target_efficiency, order.targetEfficiency, factory?.efficiency
    ));
    const samAllocation = asNumber(firstDefined(
      record.garmentSam, record.garment_sam, record.sam, record.booking_sam
    ));
    const samStyleOrder = asNumber(firstDefined(
      order.garment_sam, order.garmentSam, order.booking_sam, order.bookingSam, order.sam
    ));
    const samComponent = asNumber(firstDefined(
      record.componentSam, record.component_sam, order.component_sam
    ));
    const quantity = asNumber(firstDefined(
      record.allocatedQuantity, record.allocated_quantity, record.allocation_quantity,
      record.allocQty, record.alloc_qty, record.order_quantity, record.orderQuantity, record.quantity
    ));
    const unitPrice = asNumber(firstDefined(
      record.unitPrice, record.unit_price, record.price_per_piece, record.fob_price,
      order.unitPrice, order.unit_price, order.price_per_piece, order.fob_price
    ));
    const explicitValue = asNumber(firstDefined(record.productionValue, record.production_value, order.production_value));
    const startDate = String(firstDefined(record.startDate, record.start_date, record.planned_start_date, ''));
    const endDate = String(firstDefined(
      record.completionDate, record.completion_date, record.deliveryDate, record.delivery_date,
      record.plannedPcd, record.planned_pcd, record.endDate, record.end_date,
      record.fob_date, order.completionDate, order.deliveryDate, order.fob_date, ''
    ));

    return {
      id: String(firstDefined(record.id, `${orderId}:${record.style_number || record.styleName || ''}`)),
      orderId,
      styleName: String(firstDefined(record.styleName, record.style_name, record.styleCode, record.style_code, record.styleNumber, record.style_number, order.styleName, order.styleNumber, order.style_number, order.style_code, '')),
      buyer: String(firstDefined(record.buyerName, record.buyer_name, record.buyer, order.buyerName, order.buyer_name, order.customer, '')),
      product: String(firstDefined(record.productCategory, record.product_category, record.product, order.productCategory, order.product_category, order.product, '')),
      color: String(firstDefined(record.color, record.style_color, order.color, order.style_color, '')),
      quantity: quantity !== null && status === 'allocated' ? quantity : 0,
      sam: samAllocation ?? samStyleOrder,
      samAllocation: samAllocation ?? samStyleOrder,
      samStyleOrder,
      samComponent,
      targetEfficiency,
      factoryId: factory?.id || factoryId,
      factoryName: factoryName || factory?.name || '',
      floorId: String(firstDefined(record.floorId, record.floor_id, '')),
      floorName: String(firstDefined(record.floorName, record.floor_name, record.floor, encodedFloor?.[1], '')),
      lineNumber: firstDefined(record.lineNumber, record.line_number, record.line, lineNumbers.length === 1 ? lineNumbers[0] : ''),
      lineNumbers,
      linesRequired: asNumber(firstDefined(record.linesRequired, record.lines_required)),
      dailyOutput: asNumber(firstDefined(record.dailyOutput, record.daily_output)),
      startDate,
      endDate,
      createdAt: String(firstDefined(record.createdAt, record.created_at, order.created_at, '')),
      unitPrice,
      productionValue: explicitValue !== null ? explicitValue : unitPrice !== null && quantity !== null ? unitPrice * quantity : null,
      shippedQuantity: asNumber(firstDefined(record.shippedQuantity, record.shipped_quantity, order.shippedQuantity, order.shipped_quantity)),
      shippingValue: asNumber(firstDefined(record.shippingValue, record.shipping_value, order.shippingValue, order.shipping_value)),
      status,
      source: record
    };
  }

  function normalizeManpowerPlan(record) {
    return {
      id: String(record.id || ''),
      allocationId: String(firstDefined(record.factory_allocation_id, record.allocationId, '')),
      unitId: String(firstDefined(record.unit_id, record.unitId, '')),
      gradeA: Number(record.tailor_grade_a || 0) + Number(record.tailor_grade_a_plus || 0) + Number(record.tailor_grade_a_double_plus || 0),
      gradeB: Number(record.tailor_grade_b || 0),
      gradeC: Number(record.tailor_grade_c || 0),
      helpers: Number(firstDefined(record.helper_count, record.helpers, 0)) || 0,
      checkers: Number(firstDefined(record.checker_count, record.checkers, 0)) || 0,
      pressmen: Number(firstDefined(record.pressman_count, record.pressmen, 0)) || 0,
      designationCounts: record.designation_counts && typeof record.designation_counts === 'object' ? record.designation_counts : {},
      plannedQuantity: asNumber(record.planned_quantity),
      dailyCost: asNumber(record.daily_manufacturing_cost),
      totalCost: asNumber(record.total_manufacturing_cost),
      costPerPiece: asNumber(record.per_piece_manufacturing_cost),
      source: record
    };
  }

  function normalizeProductionPlan(record) {
    return {
      id: String(record.id || ''),
      allocationId: String(firstDefined(record.factory_allocation_id, record.allocationId, '')),
      style: String(firstDefined(record.style, record.style_number, '')),
      manufacturingUnit: String(firstDefined(record.manufacturing_unit, record.manufacturingUnit, '')),
      lineNumber: asNumber(firstDefined(record.line_number, record.lineNumber)),
      dailyOutput: asNumber(firstDefined(record.daily_output, record.dailyOutput)),
      orderQuantity: asNumber(firstDefined(record.order_quantity, record.orderQuantity)),
      peakEfficiency: normalizeEfficiency(firstDefined(record.peak_efficiency_percent, record.peakEfficiency)),
      daysToPeak: asNumber(firstDefined(record.days_to_peak, record.daysToPeak)),
      startDate: String(firstDefined(record.start_date, record.startDate, '')),
      includeSundays: record.include_sundays === true || record.includeSundays === true,
      manufacturingUnit: String(firstDefined(record.manufacturing_unit, record.manufacturingUnit, ''))
    };
  }

  function normalizeData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Import must be a JSON object containing factories, allocations, and optional manpowerMatrix arrays.');
    }
    const input = normalizeHeaders(data);
    const sourceFactories = input.factories || input.factory_capacity_master || [];
    const sourceFloors = input.floors || input.units || [];
    const sourceOrders = input.styleOrders || input.style_orders || [];
    const sourceAllocations = input.allocations || input.factory_allocations || [];
    const sourcePlans = input.manpowerPlans || input.factory_manpower_plans || [];
    const sourceProductionPlans = input.productionPlans || input.production_plans || [];
    const sourceDesignations = input.manpowerDesignations || input.manpower_designations || [];
    if (![sourceFactories, sourceFloors, sourceOrders, sourceAllocations, sourcePlans, sourceProductionPlans].every(Array.isArray)) {
      throw new Error('Factories, floors, style orders, allocations, and manpower plans must be arrays when provided.');
    }
    if (!Array.isArray(sourceDesignations)) {
      throw new Error('Manpower designations must be an array when provided.');
    }
    const factories = sourceFactories.map(normalizeHeaders).map(normalizeFactory).filter(factory => factory.id || factory.name);
    const floors = sourceFloors.map(normalizeHeaders).map(record => normalizeFloor(record, factories)).filter(floor => floor.name || floor.lines);
    const styleOrders = sourceOrders.map(normalizeHeaders);
    const allocations = sourceAllocations
      .map(normalizeHeaders)
      .map(record => normalizeAllocation(record, styleOrders, factories))
      .filter(allocation => allocation.status === 'allocated' && allocation.quantity > 0);
    const plans = sourcePlans.map(normalizeHeaders).map(normalizeManpowerPlan);
    const productionPlans = sourceProductionPlans.map(normalizeHeaders).map(normalizeProductionPlan);
    const designations = sourceDesignations.map(normalizeHeaders);
    const rawMatrix = input.manpowerMatrix || input.manpower_matrix || {};
    const matrixRows = Array.isArray(rawMatrix) ? rawMatrix.map(normalizeHeaders) : [];
    const firstMatrixRow = matrixRows[0] || {};
    const matrix = Array.isArray(rawMatrix)
      ? {
        ...firstMatrixRow,
        grades: matrixRows,
        helperToTailorRatio: firstDefined(firstMatrixRow.helperToTailorRatio, firstMatrixRow.helper_to_tailor_ratio),
        checkerToTailorRatio: firstDefined(firstMatrixRow.checkerToTailorRatio, firstMatrixRow.checker_to_tailor_ratio),
        pressmanToTailorRatio: firstDefined(firstMatrixRow.pressmanToTailorRatio, firstMatrixRow.pressman_to_tailor_ratio),
        helperDailyWage: firstDefined(firstMatrixRow.helperDailyWage, firstMatrixRow.helper_daily_wage),
        checkerDailyWage: firstDefined(firstMatrixRow.checkerDailyWage, firstMatrixRow.checker_daily_wage),
        pressmanDailyWage: firstDefined(firstMatrixRow.pressmanDailyWage, firstMatrixRow.pressman_daily_wage)
      }
      : {
        ...normalizeHeaders(rawMatrix),
        grades: Array.isArray(rawMatrix.grades) ? rawMatrix.grades.map(normalizeHeaders) : []
      };
    return {
      factories,
      floors,
      allocations,
      plans,
      productionPlans,
      designations,
      matrix,
      sourceStyleOrders: styleOrders,
      warnings: Array.isArray(input.warnings) ? input.warnings.map(String) : []
    };
  }

  function getRoot() {
    return document.getElementById('ppc-dashboard-section');
  }

  function setStatus(message, isError = false) {
    const status = getRoot()?.querySelector('[data-ppc-status]');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('ppc-number-bad', isError);
  }

  function formatQuantity(value) {
    return value === null || !Number.isFinite(value) ? '—' : numberFormat.format(value);
  }

  function formatMoney(value) {
    return value === null || !Number.isFinite(value) ? '—' : currencyFormat.format(value);
  }

  function formatPreciseMoney(value) {
    return value === null || !Number.isFinite(value) ? '—' : preciseCurrencyFormat.format(value);
  }

  function dateOf(value) {
    if (!value) return null;
    const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function monthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthLabel(key) {
    const [year, month] = key.split('-').map(Number);
    return monthFormatter.format(new Date(year, month - 1, 1));
  }

  function getPeriodDate(allocation) {
    return getAllocationProductionStart(allocation) ||
      dateOf(allocation.endDate) ||
      dateOf(allocation.createdAt);
  }

  function getEffectiveSam(allocation) {
    const source = getRoot()?.querySelector('[data-ppc-filter="sam"]')?.value || 'allocation';
    if (source === 'style-order') return allocation.samStyleOrder;
    if (source === 'component') return allocation.samComponent;
    return allocation.samAllocation;
  }

  function getFilteredAllocations() {
    if (!state.data) return [];
    const root = getRoot();
    if (!root) return state.data.allocations;
    const selectedYear = root.querySelector('[data-ppc-filter="year"]')?.value || 'all';
    const selectedMonth = root.querySelector('[data-ppc-filter="month"]')?.value || 'all';
    const selectedFactory = root.querySelector('[data-ppc-filter="factory"]')?.value || 'all';
    const selectedFloor = root.querySelector('[data-ppc-filter="floor"]')?.value || 'all';
    const selectedBuyer = root.querySelector('[data-ppc-filter="buyer"]')?.value || 'all';
    return state.data.allocations.filter(allocation => {
      const date = getPeriodDate(allocation);
      if (selectedYear !== 'all' && (!date || String(date.getFullYear()) !== selectedYear)) return false;
      if (selectedMonth !== 'all' && (!date || String(date.getMonth() + 1) !== selectedMonth)) return false;
      if (selectedFactory !== 'all' && (allocation.factoryId || allocation.factoryName) !== selectedFactory) return false;
      if (selectedFloor !== 'all' && getFloorLabel(allocation) !== selectedFloor) return false;
      if (selectedBuyer !== 'all' && allocation.buyer !== selectedBuyer) return false;
      return true;
    });
  }

  function refreshFilterOptions() {
    const root = getRoot();
    if (!root || !state.data) return;
    const filters = {
      year: [...new Set(state.data.allocations.map(getPeriodDate).filter(Boolean).map(date => String(date.getFullYear())))].sort().reverse(),
      month: [...new Set(state.data.allocations.map(getPeriodDate).filter(Boolean).map(date => String(date.getMonth() + 1)))].sort((a, b) => Number(a) - Number(b)),
      sam: [
        ['allocation', 'Allocation / style order SAM'],
        ['style-order', 'Style order SAM'],
        ['component', 'Component SAM']
      ].filter(([source]) => state.data.allocations.some(allocation => {
        if (source === 'style-order') return allocation.samStyleOrder !== null;
        if (source === 'component') return allocation.samComponent !== null;
        return allocation.samAllocation !== null;
      })),
      factory: [...new Map([
        ...state.data.factories.map(factory => [factory.id || factory.name, factory.name]),
        ...state.data.allocations
          .filter(allocation => allocation.factoryName)
          .map(allocation => [allocation.factoryId || allocation.factoryName, allocation.factoryName])
      ].filter(([id, name]) => id && name))],
      floor: [...new Set([
        ...state.data.floors.map(floor => floor.name),
        ...state.data.allocations.map(allocation => allocation.floorName)
      ].filter(Boolean))].sort((a, b) => a.localeCompare(b)),
      buyer: [...new Set(state.data.allocations.map(allocation => allocation.buyer).filter(Boolean))].sort((a, b) => a.localeCompare(b))
    };
    const labels = { year: 'All years', month: 'All months', factory: 'All units', floor: 'All floors', buyer: 'All buyers' };
    Object.entries(filters).forEach(([name, values]) => {
      const select = root.querySelector(`[data-ppc-filter="${name}"]`);
      if (!select) return;
      const previous = select.value;
      select.replaceChildren(...(name === 'sam' ? [] : [new Option(labels[name], 'all')]));
      values.forEach(value => {
        if (Array.isArray(value)) select.add(new Option(value[1], value[0]));
        else select.add(new Option(name === 'month' ? new Date(2000, Number(value) - 1, 1).toLocaleString('en', { month: 'long' }) : value, value));
      });
      if ([...select.options].some(option => option.value === previous)) select.value = previous;
    });
  }

  function getFactoriesFor(allocations) {
    const usedIds = new Set(allocations.map(row => row.factoryId).filter(Boolean));
    const usedNames = new Set(allocations.map(row => row.factoryName).filter(Boolean));
    return state.data.factories.filter(factory => usedIds.has(factory.id) || usedNames.has(factory.name));
  }

  function getFactoryForAllocation(allocation) {
    return state.data.factories.find(factory =>
      (allocation.factoryId && factory.id === allocation.factoryId) ||
      (allocation.factoryName && factory.name.toLowerCase() === allocation.factoryName.toLowerCase())
    );
  }

  function getFloorForAllocation(allocation) {
    return state.data.floors.find(floor =>
      (allocation.floorId && floor.id === allocation.floorId) ||
      (allocation.floorName && floor.name.toLowerCase() === allocation.floorName.toLowerCase() &&
        (!allocation.factoryId || floor.factoryId === allocation.factoryId) &&
        (!allocation.factoryName || !floor.factoryName || floor.factoryName === allocation.factoryName))
    );
  }

  function getFloorLabel(allocation) {
    return allocation.floorName || getFloorForAllocation(allocation)?.name || 'Floor not specified';
  }

  function getPlannedDays(allocation, factory) {
    const explicit = asNumber(firstDefined(allocation.source.plannedDays, allocation.source.planned_days));
    if (explicit && explicit > 0) return explicit;
    return factory?.workingDays > 0 ? factory.workingDays : null;
  }

  function parseRatio(value) {
    if (typeof value === 'string' && value.includes(':')) {
      const [numerator, denominator] = value.split(':').map(Number);
      if (numerator > 0 && denominator > 0) return numerator / denominator;
      return null;
    }
    const ratio = asNumber(value);
    return ratio !== null && ratio >= 0 ? ratio : null;
  }

  function isTailorDesignation(designation) {
    if (typeof designation?.is_tailor_grade === 'boolean') return designation.is_tailor_grade;
    const grade = String(designation?.grade_label || '').trim();
    return /^(?:grade\s*)?[a-c](?:\+{1,2})?(?:\s|$|[-:])/i.test(grade) ||
      /tailor/i.test(designation?.designation_name || '');
  }

  function getRoleCategory(item) {
    if (item.tailor) {
      const grade = item.grade.toUpperCase().replace(/^GRADE\s*/, '').trim();
      if (/^A(?:\+{0,2})(?:\s|$|[-:])/.test(grade)) return 'gradeA';
      if (/^B(?:\s|$|[-:])/.test(grade)) return 'gradeB';
      if (/^C(?:\s|$|[-:])/.test(grade)) return 'gradeC';
      return 'otherTailor';
    }
    const role = `${item.name} ${item.grade}`.toLowerCase();
    if (/helper/.test(role)) return 'helpers';
    if (/checker|quality|qa|qc/.test(role)) return 'checkers';
    if (/press|iron/.test(role)) return 'pressmen';
    return 'otherStaff';
  }

  function getProductionPlan(allocation) {
    return state.data.productionPlans.find(plan => plan.allocationId === allocation.id) || null;
  }

  function getAllocationLineNumbers(allocation, productionPlan = getProductionPlan(allocation)) {
    if (productionPlan?.lineNumber) return [productionPlan.lineNumber];
    if (allocation.lineNumbers?.length) return allocation.lineNumbers;
    if (allocation.lineNumber) {
      const lineNumber = Number(String(allocation.lineNumber).match(/\d+/)?.[0]);
      return Number.isFinite(lineNumber) && lineNumber > 0 ? [lineNumber] : [];
    }
    return [];
  }

  function getAllocationProductionStart(allocation, productionPlan = getProductionPlan(allocation)) {
    return dateOf(productionPlan?.startDate) || dateOf(allocation.startDate);
  }

  function getProductionSchedule(allocation) {
    const productionPlan = getProductionPlan(allocation);
    const start = getAllocationProductionStart(allocation, productionPlan);
    const assignedLines = getAllocationLineNumbers(allocation, productionPlan).length;
    const lines = Math.max(1, Number(assignedLines || allocation.linesRequired || 1));
    const dailyOutputPerLine = asNumber(productionPlan?.dailyOutput ?? allocation.dailyOutput);
    const dailyCapacity = dailyOutputPerLine && dailyOutputPerLine > 0
      ? dailyOutputPerLine * lines
      : null;
    if (!start || !dailyCapacity || !allocation.quantity || allocation.quantity <= 0) {
      return { productionPlan, start, finish: null, leadWorkdays: null, leadCalendarDays: null, lines, dailyCapacity, days: [] };
    }

    const daysToPeak = Math.max(1, Math.floor(productionPlan?.daysToPeak || 1));
    const includeSundays = productionPlan?.includeSundays === true;
    const days = [];
    let remaining = allocation.quantity;
    let workday = 0;
    const cursor = new Date(start);
    while (remaining > 0 && days.length < 10000) {
      const working = includeSundays || cursor.getDay() !== 0;
      if (working) {
        workday++;
        const ramp = Math.min(workday / daysToPeak, 1);
        const capacity = dailyCapacity * ramp;
        const output = Math.min(remaining, capacity);
        days.push({
          date: new Date(cursor),
          output,
          capacity,
          costFraction: capacity > 0 ? output / capacity : 0
        });
        remaining -= output;
      }
      if (remaining > 0) cursor.setDate(cursor.getDate() + 1);
    }
    if (remaining > 0 || !days.length) {
      return { productionPlan, start, finish: null, leadWorkdays: null, leadCalendarDays: null, lines, dailyCapacity, days: [] };
    }
    const finish = days[days.length - 1].date;
    return {
      productionPlan,
      start,
      finish,
      leadWorkdays: days.length,
      leadCalendarDays: Math.floor((finish - start) / 86400000) + 1,
      lines,
      dailyCapacity,
      days
    };
  }

  function getManpowerProductionDays(allocation, plannedQuantity = allocation.quantity) {
    const productionPlan = getProductionPlan(allocation);
    const dailyOutput = asNumber(productionPlan?.dailyOutput ?? allocation.dailyOutput);
    const assignedLines = getAllocationLineNumbers(allocation, productionPlan).length;
    const lineCount = Math.max(1, Number(assignedLines || allocation.linesRequired || 1));
    return plannedQuantity > 0 && dailyOutput > 0
      ? plannedQuantity / (dailyOutput * lineCount)
      : null;
  }

  function getPlanRoleItems(plan, allocation) {
    if (!plan) return [];
    const counts = { ...plan.designationCounts };
    const unitDesignations = state.data.designations.filter(item =>
      String(item.unit_id || '') === plan.unitId
    );
    const legacyFields = [
      ['tailor_grade_a_double_plus', /a\+\+/i, true],
      ['tailor_grade_a_plus', /a\+(?!\+)/i, true],
      ['tailor_grade_a', /(^|[^a-z])a([^a-z]|$)/i, true],
      ['tailor_grade_b', /(^|[^a-z])b([^a-z]|$)/i, true],
      ['tailor_grade_c', /(^|[^a-z])c([^a-z]|$)/i, true],
      ['helper_count', /helper/i, false],
      ['checker_count', /checker/i, false],
      ['pressman_count', /pressman/i, false]
    ];
    legacyFields.forEach(([field, pattern, tailor]) => {
      const legacyCount = asNumber(plan.source[field]);
      if (!legacyCount) return;
      const designation = unitDesignations.find(item => {
        const label = item.grade_label || item.designation_name || '';
        return isTailorDesignation(item) === tailor && pattern.test(label);
      });
      if (designation && !Number(counts[designation.id] || 0)) {
        counts[designation.id] = legacyCount;
      }
    });

    const plannedQuantity = plan.plannedQuantity > 0 ? plan.plannedQuantity : allocation.quantity;
    const productionDays = getManpowerProductionDays(allocation, plannedQuantity);
    const items = Object.entries(counts).map(([designationId, rawCount]) => {
      const count = Math.max(0, asNumber(rawCount) || 0);
      if (!count) return null;
      const designation = unitDesignations.find(item => String(item.id) === designationId);
      const workingDays = asNumber(designation?.working_days_per_month);
      const monthlySalary = asNumber(designation?.monthly_base_salary);
      const dailyRate = workingDays > 0 && monthlySalary !== null
        ? monthlySalary / workingDays
        : null;
      const dailyCost = dailyRate === null ? null : dailyRate * count;
      return {
        designationId,
        name: String(firstDefined(designation?.designation_name, 'Saved role')),
        grade: String(firstDefined(designation?.grade_label, isTailorDesignation(designation) ? 'Tailor' : 'Other staff')),
        tailor: isTailorDesignation(designation),
        count,
        dailyRate,
        dailyCost,
        totalCost: dailyCost === null || productionDays === null ? null : dailyCost * productionDays
      };
    }).filter(Boolean);
    const savedCategoryCounts = {
      gradeA: plan.gradeA,
      gradeB: plan.gradeB,
      gradeC: plan.gradeC,
      helpers: plan.helpers,
      checkers: plan.checkers,
      pressmen: plan.pressmen
    };
    Object.entries(savedCategoryCounts).forEach(([category, rawCount]) => {
      const savedCount = Math.max(0, asNumber(rawCount) || 0);
      const mappedCount = items.filter(item => getRoleCategory(item) === category)
        .reduce((sum, item) => sum + item.count, 0);
      const missingCount = Math.max(0, savedCount - mappedCount);
      if (!missingCount) return;
      const labels = {
        gradeA: ['Grade A', true],
        gradeB: ['Grade B', true],
        gradeC: ['Grade C', true],
        helpers: ['Helper', false],
        checkers: ['Checker / QA', false],
        pressmen: ['Pressman', false]
      };
      const [grade, tailor] = labels[category];
      items.push({
        designationId: '',
        name: grade,
        grade,
        tailor,
        count: missingCount,
        dailyRate: null,
        dailyCost: null,
        totalCost: null
      });
    });
    return items;
  }

  function getManpowerCostSummary(plan, allocation, items = getPlanRoleItems(plan, allocation)) {
    const savedDaily = plan?.dailyCost > 0 ? plan.dailyCost : null;
    const savedTotal = plan?.totalCost > 0 ? plan.totalCost : null;
    const savedPerPiece = plan?.costPerPiece > 0 ? plan.costPerPiece : null;
    const hasItems = items.length > 0;
    const dailyComplete = hasItems && items.every(item => item.dailyCost !== null);
    const calculatedDaily = dailyComplete
      ? items.reduce((sum, item) => sum + item.dailyCost, 0)
      : null;
    const dailyCost = savedDaily ?? calculatedDaily;
    const plannedQuantity = plan?.plannedQuantity > 0 ? plan.plannedQuantity : allocation.quantity;
    const productionDays = getManpowerProductionDays(allocation, plannedQuantity);
    const calculatedTotal = calculatedDaily !== null && productionDays !== null
      ? calculatedDaily * productionDays
      : null;
    const totalCost = savedTotal ?? calculatedTotal;
    if (totalCost !== null && calculatedTotal > 0) {
      const savedCostScale = totalCost / calculatedTotal;
      items.forEach(item => {
        if (item.totalCost !== null) item.totalCost *= savedCostScale;
      });
    }
    return {
      dailyCost,
      totalCost,
      perPieceCost: savedPerPiece ??
        (totalCost !== null && plannedQuantity > 0 ? totalCost / plannedQuantity : null),
      productionDays,
      items
    };
  }

  function calculateAllocationManpower(allocation) {
    const matrix = state.data.matrix;
    const grades = Array.isArray(matrix.grades) ? matrix.grades : [];
    const factory = getFactoryForAllocation(allocation);
    const floor = getFloorForAllocation(allocation);
    const operatingHours = floor?.hours || factory?.hours;
    const workingDays = getPlannedDays(allocation, factory);
    const plannedQty = allocation.quantity;
    const sam = getEffectiveSam(allocation);
    const existingPlan = state.data.plans.find(plan => plan.allocationId === allocation.id);
    const roleItems = getPlanRoleItems(existingPlan, allocation);
    const costSummary = getManpowerCostSummary(existingPlan, allocation, roleItems);
    const result = {
      tailorTotal: existingPlan
        ? existingPlan.gradeA + existingPlan.gradeB + existingPlan.gradeC
        : null,
      gradeA: existingPlan?.gradeA ?? null,
      gradeB: existingPlan?.gradeB ?? null,
      gradeC: existingPlan?.gradeC ?? null,
      helpers: existingPlan?.helpers ?? null,
      checkers: existingPlan?.checkers ?? null,
      pressmen: existingPlan?.pressmen ?? null,
      estimatedCost: costSummary.totalCost,
      dailyCost: costSummary.dailyCost,
      gradeCosts: roleItems.reduce((totals, item) => {
        const key = item.grade.toUpperCase();
        if (item.totalCost !== null) totals[key] = (totals[key] || 0) + item.totalCost;
        return totals;
      }, {}),
      roleItems,
      perPieceCost: costSummary.perPieceCost,
      recordedPlan: existingPlan
    };
    if (existingPlan) return result;
    if (!grades.length || operatingHours === null || !operatingHours || !workingDays || !sam || sam <= 0) {
      return result;
    }
    const dailySamDemand = plannedQty * sam / workingDays;
    const minuteSupply = operatingHours * 60;
    const hasGradeBands = grades.some(grade =>
      asNumber(firstDefined(grade.samMin, grade.sam_min)) !== null ||
      asNumber(firstDefined(grade.samMax, grade.sam_max)) !== null
    );
    const samMatchedGrade = hasGradeBands
      ? grades.find(grade => {
        const minimum = asNumber(firstDefined(grade.samMin, grade.sam_min));
        const maximum = asNumber(firstDefined(grade.samMax, grade.sam_max));
        return sam >= (minimum ?? -Infinity) && sam <= (maximum ?? Infinity);
      })
      : null;
    const shares = grades.map(grade => asNumber(firstDefined(grade.gradeMixPercent, grade.grade_mix_percent)));
    const allShares = shares.every(value => value !== null && value >= 0) &&
      Math.abs(shares.reduce((sum, value) => sum + value, 0) - 100) < 0.01;
    let gradeCounts = new Map();
    if (samMatchedGrade) {
      const efficiency = normalizeEfficiency(firstDefined(samMatchedGrade.efficiencyFactor, samMatchedGrade.efficiency_factor));
      if (!efficiency || efficiency <= 0) return result;
      const count = Math.ceil(dailySamDemand / (minuteSupply * efficiency));
      result.tailorTotal = count;
      gradeCounts.set(String(firstDefined(samMatchedGrade.grade, samMatchedGrade.gradeLabel, samMatchedGrade.grade_label, '')).toUpperCase(), count);
    } else if (allShares) {
      const productivity = grades.reduce((sum, grade, index) => {
        const factor = normalizeEfficiency(firstDefined(grade.efficiencyFactor, grade.efficiency_factor));
        return factor && factor > 0 ? sum + (shares[index] / 100) * factor : NaN;
      }, 0);
      if (!Number.isFinite(productivity) || productivity <= 0) return result;
      const count = Math.ceil(dailySamDemand / (minuteSupply * productivity));
      result.tailorTotal = count;
      let assigned = 0;
      grades.forEach((grade, index) => {
        const label = String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')).toUpperCase();
        const gradeCount = index === grades.length - 1 ? count - assigned : Math.floor(count * shares[index] / 100);
        gradeCounts.set(label, gradeCount);
        assigned += gradeCount;
      });
    } else {
      return result;
    }
    result.gradeA = grades.reduce((sum, grade) =>
      /^(A|GRADE A)/i.test(String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')))
        ? sum + (gradeCounts.get(String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')).toUpperCase()) || 0)
        : sum, 0);
    result.gradeB = grades.reduce((sum, grade) =>
      /^(B|GRADE B)/i.test(String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')))
        ? sum + (gradeCounts.get(String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')).toUpperCase()) || 0)
        : sum, 0);
    result.gradeC = grades.reduce((sum, grade) =>
      /^(C|GRADE C)/i.test(String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')))
        ? sum + (gradeCounts.get(String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')).toUpperCase()) || 0)
        : sum, 0);
    const helperRatio = parseRatio(firstDefined(matrix.helperToTailorRatio, matrix.helper_to_tailor_ratio));
    const checkerRatio = parseRatio(firstDefined(matrix.checkerToTailorRatio, matrix.checker_to_tailor_ratio));
    const pressmanRatio = parseRatio(firstDefined(matrix.pressmanToTailorRatio, matrix.pressman_to_tailor_ratio));
    result.helpers = helperRatio === null ? null : Math.ceil(result.tailorTotal * helperRatio);
    result.checkers = checkerRatio === null ? null : Math.ceil(result.tailorTotal * checkerRatio);
    result.pressmen = pressmanRatio === null ? null : Math.ceil(result.tailorTotal * pressmanRatio);

    const dailyCost = grades.reduce((sum, grade) => {
      const label = String(firstDefined(grade.grade, grade.gradeLabel, grade.grade_label, '')).toUpperCase();
      const count = gradeCounts.get(label) || 0;
      const wage = asNumber(firstDefined(grade.dailyWage, grade.daily_wage));
      if (!count) return sum;
      return wage === null ? NaN : sum + count * wage;
    }, 0);
    const helperWage = asNumber(firstDefined(matrix.helperDailyWage, matrix.helper_daily_wage));
    const checkerWage = asNumber(firstDefined(matrix.checkerDailyWage, matrix.checker_daily_wage));
    const pressmanWage = asNumber(firstDefined(matrix.pressmanDailyWage, matrix.pressman_daily_wage));
    const helperCost = result.helpers === 0 ? 0 : helperWage === null ? NaN : result.helpers * helperWage;
    const checkerCost = result.checkers === 0 ? 0 : checkerWage === null ? NaN : result.checkers * checkerWage;
    const pressmanCost = result.pressmen === 0 ? 0 : pressmanWage === null ? NaN : result.pressmen * pressmanWage;
    if ([dailyCost, helperCost, checkerCost, pressmanCost].every(Number.isFinite)) {
      result.estimatedCost = (dailyCost + helperCost + checkerCost + pressmanCost) * workingDays;
    } else if (costSummary.totalCost !== null) {
      result.estimatedCost = costSummary.totalCost;
    }
    return result;
  }

  function calculateManpower(allocations = getFilteredAllocations()) {
    const floors = new Map();
    allocations.forEach(allocation => {
      const floorName = getFloorLabel(allocation);
      const floorKey = `${allocation.factoryId || allocation.factoryName}::${floorName}`;
      if (!floors.has(floorKey)) floors.set(floorKey, []);
      floors.get(floorKey).push(allocation);
    });
    const results = [...floors.values()].map(rows => {
      const floorName = getFloorLabel(rows[0]);
      const name = rows[0].factoryName ? `${rows[0].factoryName} · ${floorName}` : floorName;
      const requirements = rows.map(calculateAllocationManpower);
      const sumField = field => requirements.every(item => item[field] !== null)
        ? requirements.reduce((sum, item) => sum + item[field], 0)
        : null;
      const sumRoleCosts = predicate => {
        const items = requirements.flatMap(item => item.roleItems);
        const matching = items.filter(predicate);
        return matching.length && matching.every(item => item.totalCost !== null)
          ? matching.reduce((sum, item) => sum + item.totalCost, 0)
          : null;
      };
      const gradeCost = category => sumRoleCosts(item => getRoleCategory(item) === category);
      const sumSavedRoleCount = category => requirements.every(item => item.recordedPlan)
        ? requirements.reduce((sum, item) => sum + item.roleItems
          .filter(role => getRoleCategory(role) === category)
          .reduce((roleSum, role) => roleSum + role.count, 0), 0)
        : null;
      const savedTailors = ['gradeA', 'gradeB', 'gradeC', 'otherTailor']
        .every(category => sumSavedRoleCount(category) !== null)
        ? ['gradeA', 'gradeB', 'gradeC', 'otherTailor']
          .reduce((sum, category) => sum + sumSavedRoleCount(category), 0)
        : null;
      const lineKeys = new Set(rows.flatMap(row => {
        if (row.lineNumbers?.length) {
          return row.lineNumbers.map(number => `${row.factoryId}:${name}:${number}`);
        }
        if (row.lineNumber !== '' && row.lineNumber !== null && row.lineNumber !== undefined) {
          return [`${row.factoryId}:${name}:${row.lineNumber}`];
        }
        const count = Number(row.linesRequired || 0);
        return Array.from({ length: count }, (_, index) => `${row.factoryId}:${name}:${row.id}:${index}`);
      }));
      const recordedCosts = requirements.map(item => item.estimatedCost).filter(value => Number.isFinite(value) && value > 0);
      const factoryIds = new Set(rows.map(row => row.factoryId).filter(Boolean));
      const registeredLines = state.data.floors
        .filter(floor => floor.name === floorName && factoryIds.has(floor.factoryId))
        .reduce((sum, floor) => sum + floor.lines, 0);
      return {
        name,
        rows,
        runningLines: registeredLines || lineKeys.size,
        tailors: savedTailors ?? sumField('tailorTotal'),
        gradeA: sumSavedRoleCount('gradeA') ?? sumField('gradeA'),
        gradeB: sumSavedRoleCount('gradeB') ?? sumField('gradeB'),
        gradeC: sumSavedRoleCount('gradeC') ?? sumField('gradeC'),
        gradeACost: gradeCost('gradeA'),
        gradeBCost: gradeCost('gradeB'),
        gradeCCost: gradeCost('gradeC'),
        helpers: sumSavedRoleCount('helpers') ?? sumField('helpers'),
        checkers: sumSavedRoleCount('checkers') ?? sumField('checkers'),
        pressmen: sumSavedRoleCount('pressmen') ?? sumField('pressmen'),
        otherStaffCount: sumSavedRoleCount('otherStaff'),
        otherStaffCost: sumRoleCosts(item => ['helpers', 'checkers', 'pressmen', 'otherStaff'].includes(getRoleCategory(item))),
        dailyCost: requirements.every(item => item.dailyCost !== null)
          ? requirements.reduce((sum, item) => sum + item.dailyCost, 0)
          : null,
        estimatedCost: requirements.every(item => item.estimatedCost !== null)
          ? requirements.reduce((sum, item) => sum + item.estimatedCost, 0)
          : recordedCosts.length === requirements.length
            ? recordedCosts.reduce((sum, amount) => sum + amount, 0)
            : null
      };
    });
    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  function updateKPIs(allocations = getFilteredAllocations()) {
    const root = getRoot();
    const holder = root?.querySelector('[data-ppc-kpis]');
    if (!holder) return;
    const qty = allocations.reduce((sum, allocation) => sum + allocation.quantity, 0);
    const productionValueAvailable = allocations.length > 0 && allocations.every(allocation => allocation.productionValue !== null);
    const productionValue = productionValueAvailable
      ? allocations.reduce((sum, allocation) => sum + allocation.productionValue, 0)
      : null;
    const shippedRows = allocations.filter(allocation => allocation.shippedQuantity !== null);
    const shippingQty = shippedRows.length ? shippedRows.reduce((sum, allocation) => sum + allocation.shippedQuantity, 0) : null;
    const shippingValues = allocations.filter(allocation => allocation.shippingValue !== null);
    const shippingValue = shippingValues.length === allocations.length && allocations.length
      ? shippingValues.reduce((sum, allocation) => sum + allocation.shippingValue, 0)
      : null;
    const styles = new Set(allocations.map(allocation => allocation.orderId || allocation.styleName).filter(Boolean));
    const selectedYear = root.querySelector('[data-ppc-filter="year"]')?.value || 'all';
    const selectedMonth = root.querySelector('[data-ppc-filter="month"]')?.value || 'all';
    const newStyles = new Set(allocations.filter(allocation => {
      const created = dateOf(allocation.createdAt);
      if (!created) return false;
      if (selectedYear !== 'all' && String(created.getFullYear()) !== selectedYear) return false;
      if (selectedMonth !== 'all' && String(created.getMonth() + 1) !== selectedMonth) return false;
      return true;
    }).map(allocation => allocation.orderId || allocation.styleName)).size;
    const manpower = calculateManpower(allocations);
    const labor = manpower.length && manpower.every(floor => floor.estimatedCost !== null)
      ? manpower.reduce((sum, floor) => sum + floor.estimatedCost, 0)
      : null;
    const consumedSamRows = allocations.filter(allocation => getEffectiveSam(allocation) !== null);
    const consumedSam = consumedSamRows.length
      ? consumedSamRows.reduce((sum, allocation) => sum + allocation.quantity * getEffectiveSam(allocation), 0)
      : null;
    const monthKeys = [...new Set(allocations.map(getPeriodDate).filter(Boolean).map(monthKey))];
    const availableMinutes = monthKeys.reduce((sum, key) => {
      const [year, month] = key.split('-').map(Number);
      const factories = getFactoriesFor(allocations);
      const monthMinutes = factories.reduce((factorySum, factory) => {
        const lines = state.data.floors
          .filter(floor => floor.factoryId === factory.id)
          .reduce((lineSum, floor) => lineSum + floor.lines, 0) || factory.lines;
        if (!factory.hours || !factory.workingDays || !lines) return factorySum;
        return factorySum + factory.hours * 60 * factory.workingDays * lines;
      }, 0);
      return sum + (Number.isFinite(year) && Number.isFinite(month) ? monthMinutes : 0);
    }, 0);
    const samUtilization = consumedSam !== null && availableMinutes > 0
      ? consumedSam / availableMinutes * 100
      : null;
    const cards = [
      ['Total production qty', `${formatQuantity(qty)} pcs`, `${styles.size} unique styles`],
      ['Production value', productionValue === null ? 'Not available' : `${formatMoney(productionValue / 10000000)} Cr`, 'Requires live order price'],
      ['Shipping quantity', shippingQty === null ? 'Not available' : `${formatQuantity(shippingQty)} pcs`, 'Requires shipment quantity data'],
      ['Shipping value', shippingValue === null ? 'Not available' : formatMoney(shippingValue), 'Requires shipment value data'],
      ['New styles', formatQuantity(newStyles), 'Created within selected period'],
      ['Monthly SAM utilization', samUtilization === null ? 'Not available' : `${samUtilization.toFixed(1)}%`, consumedSam === null ? 'SAM data unavailable' : `${formatQuantity(consumedSam)} / ${formatQuantity(availableMinutes)} min`],
      ['Direct labor budget', labor === null ? 'Not available' : formatMoney(labor), 'From configured wages or saved manpower cost']
    ];
    holder.innerHTML = cards.map(([label, value, note]) => `
      <article class="ppc-kpi">
        <div class="ppc-kpi-label">${escapeHtml(label)}</div>
        <div class="ppc-kpi-value">${escapeHtml(value)}</div>
        <div class="ppc-kpi-note">${escapeHtml(note)}</div>
      </article>`).join('');
  }

  function renderManpower(allocations = getFilteredAllocations()) {
    const tbody = getRoot()?.querySelector('[data-ppc-manpower-body]');
    if (!tbody) return;
    const rows = calculateManpower(allocations);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="16" class="ppc-empty">No allocated plans match the selected filters.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((floor, index) => {
      const values = [
        floor.tailors, floor.helpers, floor.checkers, floor.pressmen, floor.otherStaffCount
      ];
      const total = values.every(value => value !== null)
        ? values.reduce((sum, value) => sum + value, 0)
        : null;
      const detail = floor.rows.map(allocation => {
        const requirement = calculateAllocationManpower(allocation);
        const plan = requirement.recordedPlan;
        const schedule = getProductionSchedule(allocation);
        const productionPlan = schedule.productionPlan;
        const roleRows = requirement.roleItems.map(item => `<tr>
          <td>${escapeHtml(item.name)}${item.grade && item.grade !== item.name ? ` (${escapeHtml(item.grade)})` : ''}</td>
          <td>${formatQuantity(item.count)}</td>
          <td>${formatPreciseMoney(item.dailyRate)}</td>
          <td>${formatPreciseMoney(item.dailyCost)}</td>
          <td>${formatPreciseMoney(item.totalCost)}</td>
        </tr>`).join('');
        const status = plan ? 'Saved manpower plan' : 'No saved manpower plan';
        return `<article class="ppc-plan-detail">
          <div class="ppc-plan-detail__heading">
            <strong>${escapeHtml(allocation.styleName || 'Style not specified')} · ${escapeHtml(allocation.color || 'Color not specified')}</strong>
            <span>${escapeHtml(status)}</span>
          </div>
          <p>${escapeHtml(allocation.buyer || 'Buyer not specified')} · ${formatQuantity(allocation.quantity)} pcs · ${schedule.leadWorkdays === null ? 'Lead time unavailable' : `${schedule.leadWorkdays} working days`} · ${productionPlan ? 'Saved production plan' : 'Estimated from allocation output'}</p>
          ${roleRows
            ? `<div class="ppc-plan-detail__table-wrap"><table class="ppc-plan-detail__table">
                <thead><tr><th>Designation / grade</th><th>Headcount</th><th>Rate/person/day</th><th>Daily grade cost</th><th>Plan total cost</th></tr></thead>
                <tbody>${roleRows}</tbody>
                <tfoot><tr><th colspan="3">Saved plan total</th><th>${formatPreciseMoney(requirement.dailyCost)}</th><th>${formatPreciseMoney(requirement.estimatedCost)}</th></tr></tfoot>
              </table></div>`
            : `<div class="ppc-plan-detail__empty">${plan ? 'Designation counts are saved, but matching designation wage details are not available.' : 'No saved designation counts or role costs for this allocation.'} Saved plan values are shown only when available.</div>`}
        </article>`;
      }).join('');
      return `<tr>
        <td><button class="ppc-floor-toggle" type="button" data-ppc-toggle-floor="${index}" aria-expanded="true">${escapeHtml(floor.name)} <i class="fas fa-chevron-down"></i></button></td>
        <td>${formatQuantity(floor.runningLines)}</td>
        <td>${formatQuantity(floor.tailors)}</td>
        <td>${formatQuantity(floor.gradeA)}</td><td>${formatPreciseMoney(floor.gradeACost)}</td>
        <td>${formatQuantity(floor.gradeB)}</td><td>${formatPreciseMoney(floor.gradeBCost)}</td>
        <td>${formatQuantity(floor.gradeC)}</td><td>${formatPreciseMoney(floor.gradeCCost)}</td>
        <td>${formatQuantity(floor.helpers)}</td><td>${formatQuantity(floor.checkers)}</td><td>${formatQuantity(floor.pressmen)}</td>
        <td>${formatQuantity(floor.otherStaffCount)}</td><td>${formatQuantity(total)}</td><td>${formatPreciseMoney(floor.dailyCost)}</td>
        <td>${formatPreciseMoney(floor.estimatedCost)}</td>
      </tr>
      <tr data-ppc-floor-detail="${index}"><td colspan="16"><div class="ppc-floor-detail">${detail || 'No allocation detail.'}</div></td></tr>`;
    }).join('');
  }

  function getLineStatus(loadPct, hasPlan) {
    if (!hasPlan) return 'idle';
    if (loadPct > 100) return 'over';
    if (loadPct >= 80) return 'balanced';
    return 'under';
  }

  function getTargetOutputPerDay(allocation) {
    const floor = getFloorForAllocation(allocation);
    const factory = getFactoryForAllocation(allocation);
    const operatingMinutes = Number(floor?.hours || factory?.hours || 0) * 60;
    const sam = getEffectiveSam(allocation);
    if (!sam || sam <= 0 || allocation.targetEfficiency === null || operatingMinutes <= 0) return null;
    const assignedLines = getAllocationLineNumbers(allocation).length;
    const lineCount = Number(assignedLines || allocation.linesRequired || floor?.lines || 0);
    if (!lineCount) return null;
    return operatingMinutes / sam * allocation.targetEfficiency * lineCount;
  }

  function renderFloorGrid(allocations = getFilteredAllocations()) {
    const holder = getRoot()?.querySelector('[data-ppc-floor-grid]');
    if (!holder) return;
    const root = getRoot();
    const selectedFactory = root.querySelector('[data-ppc-filter="factory"]').value;
    const selectedFloor = root.querySelector('[data-ppc-filter="floor"]').value;
    const lineScopeAllocations = state.data.allocations.filter(allocation =>
      (selectedFactory === 'all' || allocation.factoryId === selectedFactory || allocation.factoryName === selectedFactory) &&
      (selectedFloor === 'all' || getFloorLabel(allocation) === selectedFloor)
    );
    const floors = state.data.floors.filter(floor =>
      (selectedFactory === 'all' || floor.factoryId === selectedFactory || floor.factoryName === selectedFactory) &&
      (selectedFloor === 'all' || floor.name === selectedFloor)
    );
    if (!floors.length) {
      holder.innerHTML = '<div class="ppc-table-wrap"><div class="ppc-empty">No live floor/line master records match the selected filters.</div></div>';
      return;
    }
    const cards = [];
    floors.forEach(floor => {
      for (let offset = 0; offset < floor.lines; offset++) {
        const lineNumber = floor.lineStart + offset;
        const lineAllocations = lineScopeAllocations.filter(allocation =>
          ((allocation.factoryId && allocation.factoryId === floor.factoryId) ||
            (allocation.factoryName && allocation.factoryName === floor.factoryName)) &&
          (allocation.floorId && allocation.floorId === floor.id || allocation.floorName === floor.name) &&
          getAllocationLineNumbers(allocation).includes(lineNumber)
        );
        const factory = state.data.factories.find(item => item.id === floor.factoryId);
        const lineCapacity = floor.dailyCapacity
          ? floor.dailyCapacity / Math.max(1, floor.lines)
          : factory?.dailyCapacity && factory?.lines
            ? factory.dailyCapacity / factory.lines
            : null;
        const dailyOutputByDate = new Map();
        let scheduleComplete = lineAllocations.length > 0;
        lineAllocations.forEach(allocation => {
          const schedule = getProductionSchedule(allocation);
          const assignedLineCount = Math.max(1, getAllocationLineNumbers(allocation, schedule.productionPlan).length || schedule.lines);
          if (!schedule.days.length) {
            scheduleComplete = false;
            return;
          }
          schedule.days.forEach(day => {
            const dateKey = `${day.date.getFullYear()}-${day.date.getMonth()}-${day.date.getDate()}`;
            dailyOutputByDate.set(dateKey, (dailyOutputByDate.get(dateKey) || 0) + day.output / assignedLineCount);
          });
        });
        const outputTarget = dailyOutputByDate.size ? Math.max(...dailyOutputByDate.values()) : null;
        const capacityLoad = lineCapacity && scheduleComplete && outputTarget !== null
          ? outputTarget / lineCapacity * 100
          : null;
        const status = getLineStatus(capacityLoad, lineAllocations.length > 0);
        const label = `Line ${lineNumber}`;
        cards.push(`<article class="ppc-line-card ppc-line-card--${status}">
          <h3>${escapeHtml(floor.factoryName || 'Factory not specified')} · ${escapeHtml(floor.name)} · ${escapeHtml(label)}</h3>
          ${lineAllocations.length
            ? lineAllocations.map(allocation => `<p><strong>${escapeHtml(allocation.styleName)}</strong> · ${escapeHtml(allocation.buyer || '')}</p><p>${formatQuantity(allocation.quantity)} pcs · SAM ${formatQuantity(getEffectiveSam(allocation))}</p>`).join('')
            : '<p>No explicit live line allocation.</p>'}
          <div class="ppc-line-capacity"><span>${capacityLoad === null ? 'Capacity not available' : `${capacityLoad.toFixed(1)}% load`}</span><span>${lineCapacity === null ? '—' : `${formatQuantity(lineCapacity)} pcs/day`}</span></div>
          ${capacityLoad === null ? '' : `<div class="ppc-line-progress"><span style="width:${Math.min(capacityLoad, 100)}%"></span></div>`}
        </article>`);
      }
    });
    holder.innerHTML = cards.join('') || '<div class="ppc-table-wrap"><div class="ppc-empty">No registered production lines were found.</div></div>';
  }

  function getMonthlyRows(allocations = getFilteredAllocations()) {
    const grouped = new Map();
    allocations.forEach(allocation => {
      const date = getPeriodDate(allocation);
      if (!date) return;
      const factory = getFactoryForAllocation(allocation);
      const factoryKey = allocation.factoryId || allocation.factoryName || 'factory-not-specified';
      const key = `${monthKey(date)}::${factoryKey}`;
      if (!grouped.has(key)) {
        const floors = state.data.floors.filter(floor => floor.factoryId === factory?.id);
        const lineCount = floors.reduce((sum, floor) => sum + floor.lines, 0) || factory?.lines || 0;
        const workingDays = factory?.workingDays;
        const hours = factory?.hours;
        const productionDays = workingDays;
        const availableMinutes = hours && lineCount && workingDays
          ? hours * 60 * lineCount * workingDays
          : null;
        const floorDailyCapacity = floors.reduce((sum, floor) => sum + Number(floor.dailyCapacity || 0), 0);
        const dailyCapacity = factory?.dailyCapacity || (floorDailyCapacity || null);
        const productionCapacity = dailyCapacity && productionDays
          ? dailyCapacity * productionDays
          : null;
        grouped.set(key, {
          month: monthKey(date),
          factoryName: factory?.name || allocation.factoryName || 'Factory not specified',
          productionCapacity,
          productionLoad: 0,
          minutesConsumed: 0,
          hasSam: false,
          availableMinutes,
          styles: new Set()
        });
      }
      const row = grouped.get(key);
      row.productionLoad += allocation.quantity;
      const sam = getEffectiveSam(allocation);
      if (sam !== null) {
        row.minutesConsumed += allocation.quantity * sam;
        row.hasSam = true;
      }
      row.styles.add(allocation.orderId || allocation.styleName);
    });
    return [...grouped.values()].sort((a, b) =>
      a.month.localeCompare(b.month) || a.factoryName.localeCompare(b.factoryName)
    );
  }

  function renderCapacityTable(allocations = getFilteredAllocations()) {
    const tbody = getRoot()?.querySelector('[data-ppc-capacity-body]');
    if (!tbody) return [];
    const rows = getMonthlyRows(allocations);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="ppc-empty">No dated production allocations match the selected filters.</td></tr>';
      return rows;
    }
    tbody.innerHTML = rows.map(row => {
      const productionUtilization = row.productionCapacity > 0 ? row.productionLoad / row.productionCapacity * 100 : null;
      const samUtilization = row.availableMinutes > 0 && row.hasSam
        ? row.minutesConsumed / row.availableMinutes * 100
        : null;
      return `<tr>
        <td>${escapeHtml(monthLabel(row.month))}</td><td>${escapeHtml(row.factoryName)}</td>
        <td>${formatQuantity(row.productionCapacity)}</td><td>${formatQuantity(row.productionLoad)}</td>
        <td>${productionUtilization === null ? '—' : `${productionUtilization.toFixed(1)}%`}</td>
        <td>${row.hasSam ? formatQuantity(row.minutesConsumed) : '—'}</td>
        <td>${formatQuantity(row.availableMinutes)}</td>
        <td>${samUtilization === null ? '—' : `${samUtilization.toFixed(1)}%`}</td>
        <td>${formatQuantity(row.styles.size)}</td>
      </tr>`;
    }).join('');
    return rows;
  }

  function getMonthlyProductionRows(allocations = getFilteredAllocations()) {
    const grouped = new Map();
    allocations.forEach(allocation => {
      const schedule = getProductionSchedule(allocation);
      if (!schedule.days.length) return;
      const requirement = calculateAllocationManpower(allocation);
      const groupKeyBase = allocation.factoryId || allocation.factoryName || 'factory-not-specified';
      const fractions = schedule.days.reduce((sum, day) => sum + day.costFraction, 0);
      const perDayCost = requirement.estimatedCost !== null && fractions > 0
        ? requirement.estimatedCost / fractions
        : requirement.dailyCost;
      schedule.days.forEach(day => {
        const month = monthKey(day.date);
        const key = `${month}::${groupKeyBase}`;
        if (!grouped.has(key)) {
          grouped.set(key, {
            month,
            factoryName: allocation.factoryName || 'Factory not specified',
            styles: new Set(),
            output: 0,
            cost: 0,
            costComplete: true,
            manpower: new Map()
          });
        }
        const row = grouped.get(key);
        row.styles.add(allocation.styleName || allocation.orderId || allocation.id);
        row.output += day.output;
        if (perDayCost === null) row.costComplete = false;
        else row.cost += perDayCost * day.costFraction;
        const dayKey = day.date.toISOString().slice(0, 10);
        if (!row.manpower.has(dayKey)) {
          row.manpower.set(dayKey, {
            gradeA: 0,
            gradeB: 0,
            gradeC: 0,
            helpers: 0,
            checkers: 0,
            pressmen: 0,
            otherStaff: 0,
            total: 0,
            complete: true
          });
        }
        const daily = row.manpower.get(dayKey);
        if (!requirement.recordedPlan) {
          daily.complete = false;
          return;
        }
        requirement.roleItems.forEach(item => {
          const category = getRoleCategory(item);
          if (category in daily && category !== 'complete') daily[category] += item.count;
          daily.total += item.count;
        });
      });
    });

    return [...grouped.values()].map(row => {
      const days = [...row.manpower.values()];
      const peak = field => days.length && days.every(day => day.complete)
        ? Math.max(...days.map(day => day[field]))
        : null;
      return {
        ...row,
        gradeA: peak('gradeA'),
        gradeB: peak('gradeB'),
        gradeC: peak('gradeC'),
        helpers: peak('helpers'),
        checkers: peak('checkers'),
        pressmen: peak('pressmen'),
        otherStaff: peak('otherStaff'),
        totalManpower: peak('total')
      };
    }).sort((a, b) => a.month.localeCompare(b.month) || a.factoryName.localeCompare(b.factoryName));
  }

  function renderMonthlyProductionTable(allocations = getFilteredAllocations()) {
    const tbody = getRoot()?.querySelector('[data-ppc-monthly-production-body]');
    if (!tbody) return [];
    const rows = getMonthlyProductionRows(allocations);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="13" class="ppc-empty">Production month totals need saved start dates, daily output and line/quantity data.</td></tr>';
      return rows;
    }
    tbody.innerHTML = rows.map(row => `<tr>
      <td>${escapeHtml(monthLabel(row.month))}</td>
      <td>${escapeHtml(row.factoryName)}</td>
      <td>${formatQuantity(row.styles.size)}</td>
      <td>${formatQuantity(row.output)}</td>
      <td>${formatQuantity(row.gradeA)}</td><td>${formatQuantity(row.gradeB)}</td><td>${formatQuantity(row.gradeC)}</td>
      <td>${formatQuantity(row.helpers)}</td><td>${formatQuantity(row.checkers)}</td><td>${formatQuantity(row.pressmen)}</td>
      <td>${formatQuantity(row.otherStaff)}</td><td>${formatQuantity(row.totalManpower)}</td>
      <td>${row.costComplete ? formatPreciseMoney(row.cost) : 'Partial / unavailable'}</td>
    </tr>`).join('');
    return rows;
  }

  function getLineReleaseRows(allocations = getFilteredAllocations()) {
    const byLine = new Map();
    const root = getRoot();
    const selectedFactory = root?.querySelector('[data-ppc-filter="factory"]')?.value || 'all';
    const selectedFloor = root?.querySelector('[data-ppc-filter="floor"]')?.value || 'all';
    const lineScopeAllocations = state.data.allocations.filter(allocation =>
      (selectedFactory === 'all' || allocation.factoryId === selectedFactory || allocation.factoryName === selectedFactory) &&
      (selectedFloor === 'all' || getFloorLabel(allocation) === selectedFloor)
    );
    const scopeFloors = state.data.floors.filter(floor =>
      (selectedFactory === 'all' || floor.factoryId === selectedFactory || floor.factoryName === selectedFactory) &&
      (selectedFloor === 'all' || floor.name === selectedFloor)
    );
    const unassigned = [];
    lineScopeAllocations.forEach(allocation => {
      const schedule = getProductionSchedule(allocation);
      const productionPlan = schedule.productionPlan;
      const lineNumbers = getAllocationLineNumbers(allocation, productionPlan);
      if (!lineNumbers.length) {
        unassigned.push({ allocation, schedule });
        return;
      }
      lineNumbers.forEach(lineNumber => {
        const factory = allocation.factoryName || productionPlan?.manufacturingUnit || 'Factory not specified';
        const floor = getFloorLabel(allocation);
        const key = `${factory}::${floor}::${lineNumber}`;
        if (!byLine.has(key)) byLine.set(key, []);
        byLine.get(key).push({ allocation, schedule, factory, floor, lineNumber });
      });
    });

    scopeFloors.forEach(floor => {
      for (let offset = 0; offset < floor.lines; offset++) {
        const lineNumber = floor.lineStart + offset;
        const factory = floor.factoryName ||
          state.data.factories.find(item => item.id === floor.factoryId)?.name ||
          'Factory not specified';
        const key = `${factory}::${floor.name}::${lineNumber}`;
        if (!byLine.has(key)) byLine.set(key, []);
      }
    });

    const rows = [];
    byLine.forEach((assignments, key) => {
      if (!assignments.length) {
        const [factory, floor, lineNumber] = key.split('::');
        rows.push({
          factory,
          floor,
          lineNumber: Number(lineNumber),
          allocation: null,
          schedule: {},
          releaseDate: new Date(new Date().setHours(0, 0, 0, 0)),
          next: null,
          hasConflict: false,
          freeNow: true
        });
        return;
      }
      assignments.sort((a, b) =>
        (a.schedule.start?.getTime() ?? Infinity) - (b.schedule.start?.getTime() ?? Infinity)
      );
      assignments.forEach((assignment, index) => {
        const next = assignments[index + 1];
        const releaseDate = assignment.schedule.finish
          ? new Date(assignment.schedule.finish)
          : null;
        if (releaseDate) {
          releaseDate.setDate(releaseDate.getDate() + 1);
          while (!assignment.schedule.productionPlan?.includeSundays && releaseDate.getDay() === 0) {
            releaseDate.setDate(releaseDate.getDate() + 1);
          }
        }
        const hasConflict = Boolean(next?.schedule.start && assignment.schedule.finish &&
          next.schedule.start <= assignment.schedule.finish);
        const today = new Date(new Date().setHours(0, 0, 0, 0));
        rows.push({
          factory: assignment.factory,
          floor: assignment.floor,
          lineNumber: assignment.lineNumber,
          allocation: assignment.allocation,
          schedule: assignment.schedule,
          releaseDate,
          next,
          hasConflict,
          freeNow: Boolean(releaseDate && releaseDate <= today && !hasConflict &&
            (!next?.schedule.start || next.schedule.start > today))
        });
      });
    });
    unassigned.forEach(({ allocation, schedule }) => rows.push({
      factory: allocation.factoryName || 'Factory not specified',
      floor: getFloorLabel(allocation),
      lineNumber: null,
      allocation,
      schedule,
      releaseDate: null,
      next: null,
      hasConflict: false
    }));
    return rows.sort((a, b) =>
      a.factory.localeCompare(b.factory) ||
      a.floor.localeCompare(b.floor) ||
      (a.lineNumber ?? Infinity) - (b.lineNumber ?? Infinity) ||
      (a.schedule.start?.getTime() ?? Infinity) - (b.schedule.start?.getTime() ?? Infinity)
    );
  }

  function renderLineReleaseTable(allocations = getFilteredAllocations()) {
    const tbody = getRoot()?.querySelector('[data-ppc-line-release-body]');
    if (!tbody) return [];
    const rows = getLineReleaseRows(allocations);
    const summary = getRoot()?.querySelector('[data-ppc-line-release-summary]');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="11" class="ppc-empty">No registered line or allocated style matches the selected factory/floor.</td></tr>';
      if (summary) summary.textContent = 'No matching lines';
      return rows;
    }
    tbody.innerHTML = rows.map(row => {
      const status = row.hasConflict
        ? 'Overlapping line plans'
        : row.freeNow
          ? 'Free now'
        : row.releaseDate
          ? 'Free after sewing'
          : 'Release date unavailable';
      const nextStyle = row.hasConflict
        ? 'Resolve overlapping assignments'
        : row.next
          ? `${row.next.allocation.styleName || 'Style not specified'} · ${row.next.allocation.buyer || 'Buyer not specified'}${row.next.schedule.start ? ` · ${dateFormat(row.next.schedule.start)}` : ''}`
          : 'No later booking in loaded data';
      const schedule = row.schedule;
      const leadTime = schedule.leadWorkdays === null
        ? '—'
        : `${schedule.leadWorkdays} working / ${schedule.leadCalendarDays} calendar days`;
      return `<tr>
        <td>${escapeHtml(row.factory)}</td><td>${escapeHtml(row.floor)}</td>
        <td>${row.lineNumber ? `Line ${formatQuantity(row.lineNumber)}` : 'Not assigned'}</td>
        <td>${row.allocation ? `${escapeHtml(row.allocation.styleName || 'Style not specified')} · ${escapeHtml(row.allocation.color || '—')}` : 'No current booking'}</td>
        <td>${escapeHtml(row.allocation?.buyer || '—')}</td>
        <td>${schedule.start ? escapeHtml(dateFormat(schedule.start)) : '—'}</td>
        <td>${schedule.finish ? escapeHtml(dateFormat(schedule.finish)) : '—'}</td>
        <td>${leadTime}</td>
        <td>${row.releaseDate ? escapeHtml(dateFormat(row.releaseDate)) : '—'}</td>
        <td>${escapeHtml(nextStyle)}</td>
        <td>${escapeHtml(status)}</td>
      </tr>`;
    }).join('');
    if (summary) {
      const freeNow = rows.filter(row => row.lineNumber && row.freeNow).length;
      const unassigned = rows.filter(row => !row.lineNumber).length;
      summary.textContent = `${freeNow} line(s) free now${unassigned ? ` · ${unassigned} allocation(s) need line assignment` : ''}`;
    }
    return rows;
  }

  function renderStyleLeadTimeTable(allocations = getFilteredAllocations()) {
    const tbody = getRoot()?.querySelector('[data-ppc-style-lead-body]');
    if (!tbody) return;
    if (!allocations.length) {
      tbody.innerHTML = '<tr><td colspan="10" class="ppc-empty">No allocated styles match the selected filters.</td></tr>';
      return;
    }
    tbody.innerHTML = allocations.map(allocation => {
      const schedule = getProductionSchedule(allocation);
      const requirement = calculateAllocationManpower(allocation);
      const productionPlan = schedule.productionPlan;
      const crew = requirement.roleItems.length
        ? requirement.roleItems.map(item => `${item.grade || item.name}: ${formatQuantity(item.count)}`).join(' · ')
        : 'Manpower plan not saved';
      const lines = getAllocationLineNumbers(allocation, schedule.productionPlan);
      const location = [
        allocation.factoryName,
        getFloorLabel(allocation),
        lines.length ? lines.map(line => `Line ${line}`).join(', ') : 'Line not assigned'
      ].filter(Boolean).join(' / ');
      return `<tr>
        <td><strong>${escapeHtml(allocation.styleName || 'Style not specified')}</strong><br>${escapeHtml(allocation.color || '—')}</td>
        <td>${escapeHtml(allocation.buyer || 'Buyer not specified')}</td>
        <td>${escapeHtml(location)}</td>
        <td>${formatQuantity(allocation.quantity)}</td>
        <td>${schedule.start ? escapeHtml(dateFormat(schedule.start)) : '—'}</td>
        <td>${schedule.finish ? escapeHtml(dateFormat(schedule.finish)) : '—'}</td>
        <td>${schedule.leadWorkdays === null ? '—' : `${schedule.leadWorkdays} working / ${schedule.leadCalendarDays} calendar days`}</td>
        <td>${escapeHtml(crew)}</td>
        <td>${formatPreciseMoney(requirement.dailyCost)}</td>
        <td>${formatPreciseMoney(requirement.estimatedCost)}</td>
      </tr>`;
    }).join('');
  }

  function renderGantt(allocations = getFilteredAllocations()) {
    const holder = getRoot()?.querySelector('[data-ppc-gantt]');
    const period = getRoot()?.querySelector('[data-ppc-timeline-period]');
    if (!holder) return;
    const dated = allocations.map(allocation => ({
      allocation,
      schedule: getProductionSchedule(allocation)
    })).filter(item => item.schedule.start && item.schedule.finish);
    if (!dated.length) {
      holder.innerHTML = '<div class="ppc-table-wrap"><div class="ppc-empty">Add a production start date, allocated quantity and saved daily output to estimate the sewing timeline.</div></div>';
      if (period) period.textContent = 'No dated allocations';
      return;
    }
    const start = new Date(Math.min(...dated.map(item => item.schedule.start.getTime())));
    const end = new Date(Math.max(...dated.map(item => item.schedule.finish.getTime())));
    const totalDays = Math.max(1, Math.ceil((end - start) / 86400000) + 1);
    const months = [];
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      const offset = Math.max(0, (new Date(cursor.getFullYear(), cursor.getMonth(), 1) - start) / 86400000);
      months.push(`<span style="left:${Math.max(0, Math.min(100, offset / totalDays * 100))}%">${escapeHtml(monthFormatter.format(cursor))}</span>`);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    const rows = dated.map(({ allocation, schedule }) => {
      const rowStart = schedule.start;
      const rowEnd = schedule.finish;
      const left = Math.max(0, (rowStart - start) / 86400000) / totalDays * 100;
      const width = Math.max(1, (rowEnd - rowStart) / 86400000 + 1) / totalDays * 100;
      const lineNumbers = getAllocationLineNumbers(allocation, schedule.productionPlan);
      const lineLabel = lineNumbers.length ? lineNumbers.map(line => `Line ${line}`).join(', ') : 'Line unassigned';
      const label = `${allocation.styleName || 'Style'} · ${formatQuantity(allocation.quantity)} pcs`;
      return `<div class="ppc-gantt-row">
        <div class="ppc-gantt-label">${escapeHtml(`${allocation.factoryName || 'Factory'} / ${getFloorLabel(allocation)} / ${lineLabel}`)}</div>
        <div class="ppc-gantt-track"><div class="ppc-gantt-bar" title="${escapeHtml(label)}" style="left:${left}%;width:${Math.min(width, 100 - left)}%">${escapeHtml(label)}</div></div>
      </div>`;
    }).join('');
    holder.innerHTML = `<div class="ppc-gantt">
      <div class="ppc-gantt-axis"><span></span><div class="ppc-gantt-month">${months.join('')}</div></div>
      ${rows}
    </div>`;
    if (period) period.textContent = `${dateFormat(start)} – ${dateFormat(end)}`;
  }

  function dateFormat(value) {
    return value.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function renderChart(rows) {
    const canvas = getRoot()?.querySelector('[data-ppc-capacity-chart]');
    if (!canvas || typeof window.Chart !== 'function') return;
    if (state.chart) state.chart.destroy();
    state.chart = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels: rows.map(row => `${monthLabel(row.month)} · ${row.factoryName}`),
        datasets: [
          {
            label: 'Production capacity (pcs)',
            data: rows.map(row => row.productionCapacity),
            backgroundColor: 'rgba(59,130,246,.72)',
            borderRadius: 4
          },
          {
            label: 'Production load (pcs)',
            data: rows.map(row => row.productionLoad),
            backgroundColor: 'rgba(16,185,129,.72)',
            borderRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { color: '#64748b', maxRotation: 45 }, grid: { color: '#e5e7eb' } },
          y: { beginAtZero: true, ticks: { color: '#64748b' }, grid: { color: '#e5e7eb' } }
        },
        plugins: { legend: { labels: { color: '#475569', boxWidth: 10, font: { size: 10 } } } }
      }
    });
  }

  function getLineCurveSeries(allocations = getFilteredAllocations()) {
    return state.data.productionPlans.flatMap(plan => {
      const allocation = allocations.find(item => item.id === plan.allocationId);
      if (!allocation) return [];
      const dailyOutput = plan.dailyOutput ?? allocation.dailyOutput;
      const peakEfficiency = plan.peakEfficiency;
      const daysToPeak = plan.daysToPeak;
      if (!dailyOutput || dailyOutput <= 0 || !peakEfficiency || peakEfficiency <= 0 ||
          !Number.isInteger(daysToPeak) || daysToPeak <= 0) return [];
      const lineNumber = plan.lineNumber ??
        (allocation.lineNumber ? Number(String(allocation.lineNumber).match(/\d+/)?.[0]) || null : null);
      return [{
        plan,
        allocation,
        lineNumber,
        dailyOutput,
        peakEfficiency,
        daysToPeak
      }];
    });
  }

  function renderLineCurve(allocations = getFilteredAllocations()) {
    const canvas = getRoot()?.querySelector('[data-ppc-line-curve]');
    const empty = getRoot()?.querySelector('[data-ppc-line-curve-empty]');
    if (state.lineCurveChart) {
      state.lineCurveChart.destroy();
      state.lineCurveChart = null;
    }
    if (!canvas || typeof window.Chart !== 'function') return;
    const series = getLineCurveSeries(allocations);
    if (!series.length) {
      if (empty) {
        empty.hidden = false;
        empty.textContent = 'No linked production plans with saved daily output, peak efficiency, and days-to-peak values are available for these filters.';
      }
      return;
    }
    if (empty) empty.hidden = true;
    const days = Math.max(...series.map(item => item.daysToPeak));
    const colors = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2'];
    const datasets = series.flatMap((item, index) => {
      const color = colors[index % colors.length];
      const line = item.lineNumber ? `Line ${item.lineNumber}` : 'Line not specified';
      const label = `${item.allocation.styleName || item.plan.style || 'Style'} · ${line}`;
      return [
        {
          label: `${label} output (pcs/day)`,
          data: Array.from({ length: days }, (_, position) => {
            const ramp = Math.min((position + 1) / item.daysToPeak, 1);
            return position < item.daysToPeak
              ? Math.min(item.allocation.quantity, Math.max(1, Math.round(item.dailyOutput * ramp)))
              : null;
          }),
          borderColor: color,
          backgroundColor: color,
          tension: .3,
          pointRadius: 2,
          yAxisID: 'y'
        },
        {
          label: `${label} efficiency (%)`,
          data: Array.from({ length: days }, (_, position) =>
            position < item.daysToPeak
              ? Number((Math.min((position + 1) / item.daysToPeak, 1) * item.peakEfficiency * 100).toFixed(2))
              : null
          ),
          borderColor: color,
          backgroundColor: color,
          borderDash: [5, 4],
          tension: .3,
          pointRadius: 0,
          yAxisID: 'yEfficiency'
        }
      ];
    });
    state.lineCurveChart = new window.Chart(canvas, {
      type: 'line',
      data: {
        labels: Array.from({ length: days }, (_, index) => `Day ${index + 1}`),
        datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { color: '#64748b' }, grid: { color: '#e5e7eb' } },
          y: {
            beginAtZero: true,
            title: { display: true, text: 'Output (pcs/day)', color: '#475569' },
            ticks: { color: '#64748b' },
            grid: { color: '#e5e7eb' }
          },
          yEfficiency: {
            beginAtZero: true,
            position: 'right',
            title: { display: true, text: 'Efficiency (%)', color: '#475569' },
            ticks: { color: '#64748b' },
            grid: { drawOnChartArea: false }
          }
        },
        plugins: {
          legend: { labels: { color: '#475569', boxWidth: 12, font: { size: 10 } } }
        }
      }
    });
  }

  function renderAllocationTable(allocations = getFilteredAllocations()) {
    const tbody = getRoot()?.querySelector('[data-ppc-allocation-body]');
    if (!tbody) return;
    if (!allocations.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="ppc-empty">No live confirmed allocations match the selected filters.</td></tr>';
      return;
    }
    tbody.innerHTML = allocations.map(allocation => {
      const location = [allocation.factoryName, getFloorLabel(allocation),
        allocation.lineNumber ? `Line ${allocation.lineNumber}` : 'Line not specified'].filter(Boolean).join(' / ');
      const efficiency = allocation.targetEfficiency === null ? '—' : `${(allocation.targetEfficiency * 100).toFixed(1)}%`;
      const dates = [allocation.startDate, allocation.endDate].filter(Boolean).join(' – ') || 'Not scheduled';
      return `<tr>
        <td><strong>${escapeHtml(allocation.styleName || 'Style not specified')}</strong><br>${escapeHtml(allocation.buyer || 'Buyer not specified')}</td>
        <td>${escapeHtml(allocation.product || '—')}</td><td>${escapeHtml(location)}</td>
        <td>${formatQuantity(allocation.quantity)}</td><td>${formatQuantity(getEffectiveSam(allocation))}</td>
        <td>${escapeHtml(efficiency)}</td><td>${formatQuantity(getTargetOutputPerDay(allocation))}</td>
        <td>${escapeHtml(dates)}</td><td>${formatQuantity(allocation.shippedQuantity)}</td>
      </tr>`;
    }).join('');
  }

  function renderWarnings() {
    const holder = getRoot()?.querySelector('[data-ppc-warnings]');
    if (!holder) return;
    const warnings = [...state.warnings];
    const linkedManpowerPlans = state.data?.allocations.filter(allocation =>
      state.data.plans.some(plan => plan.allocationId === allocation.id)
    ).length || 0;
    const hasConfiguredSkillMatrix = Array.isArray(state.data?.matrix?.grades) && state.data.matrix.grades.length > 0;
    if (!linkedManpowerPlans && state.data?.allocations.length) {
      warnings.push('No saved Manpower Plan is linked to these allocations. Style details remain visible, but actual role counts and plan costs cannot be shown until the allocation is planned.');
    } else if (linkedManpowerPlans < state.data.allocations.length) {
      warnings.push(`${linkedManpowerPlans} of ${state.data.allocations.length} allocations have linked saved Manpower Plans; missing styles are marked individually.`);
    }
    if (!hasConfiguredSkillMatrix && !linkedManpowerPlans) {
      warnings.push('No skill-efficiency matrix was provided, so unplanned manpower projections are unavailable.');
    }
    if (!state.data?.factories.length) warnings.push('No factory capacity master records were loaded. Line capacity and available minutes are unavailable.');
    holder.innerHTML = warnings.map(message => `<div class="ppc-warning">${escapeHtml(message)}</div>`).join('');
  }

  function renderAll() {
    if (!state.data) return;
    const allocations = getFilteredAllocations();
    updateKPIs(allocations);
    renderManpower(allocations);
    renderFloorGrid(allocations);
    renderLineReleaseTable(allocations);
    renderStyleLeadTimeTable(allocations);
    const monthlyRows = renderCapacityTable(allocations);
    renderMonthlyProductionTable(allocations);
    renderGantt(allocations);
    renderChart(monthlyRows);
    renderLineCurve(allocations);
    renderAllocationTable(allocations);
    renderWarnings();
  }

  function setData(data, source) {
    const normalized = normalizeData(data);
    state.raw = data;
    state.data = normalized;
    state.source = source;
    state.warnings = normalized.warnings;
    refreshFilterOptions();
    const badge = getRoot()?.querySelector('[data-ppc-manpower-source]');
    if (badge) badge.textContent = source === 'supabase' ? 'Live company data' : 'Imported live input';
    renderAll();
    setStatus(`${normalized.allocations.length.toLocaleString('en-IN')} allocated plan row(s) loaded from ${source === 'supabase' ? 'Supabase' : 'the selected file'}.`);
  }

  async function load() {
    const root = getRoot();
    if (!root || state.loading) return;
    root.style.display = 'grid';
    state.loading = true;
    setStatus('Loading company-scoped production data…');
    try {
      if (!window.tenantContext?.getCompanyId) {
        throw new Error('Company information is unavailable. Sign in again before loading production data.');
      }
      const companyId = window.tenantContext.getCompanyId();
      if (!companyId) throw new Error('Company information is unavailable. Sign in again before loading production data.');
      if (!window.ppcDashboardApi?.load) throw new Error('The PPC data service is unavailable. Refresh the application and retry.');
      const data = await window.ppcDashboardApi.load();
      setData(data, 'supabase');
      state.warnings = data.warnings || [];
      renderWarnings();
    } catch (error) {
      state.data = null;
      if (state.chart) {
        state.chart.destroy();
        state.chart = null;
      }
      if (state.lineCurveChart) {
        state.lineCurveChart.destroy();
        state.lineCurveChart = null;
      }
      setStatus(error.message || 'Unable to load live production data.', true);
      const root = getRoot();
      root?.querySelector('[data-ppc-kpis]')?.replaceChildren();
      root?.querySelector('[data-ppc-warnings]')?.replaceChildren();
      root?.querySelector('[data-ppc-manpower-body]')?.replaceChildren();
      root?.querySelector('[data-ppc-floor-grid]')?.replaceChildren();
      root?.querySelector('[data-ppc-line-release-body]')?.replaceChildren();
      root?.querySelector('[data-ppc-style-lead-body]')?.replaceChildren();
      root?.querySelector('[data-ppc-monthly-production-body]')?.replaceChildren();
      root?.querySelector('[data-ppc-capacity-body]')?.replaceChildren();
      root?.querySelector('[data-ppc-gantt]')?.replaceChildren();
      root?.querySelector('[data-ppc-allocation-body]')?.replaceChildren();
    } finally {
      state.loading = false;
    }
  }

  function loadLiveData(data) {
    setData(data, 'import');
    return state.data;
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let index = 0; index < text.length; index++) {
      const character = text[index];
      if (character === '"' && quoted && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = !quoted;
      } else if (character === ',' && !quoted) {
        row.push(field);
        field = '';
      } else if ((character === '\n' || character === '\r') && !quoted) {
        if (character === '\r' && text[index + 1] === '\n') index++;
        row.push(field);
        if (row.some(value => value.trim())) rows.push(row);
        row = [];
        field = '';
      } else {
        field += character;
      }
    }
    row.push(field);
    if (row.some(value => value.trim())) rows.push(row);
    if (rows.length < 2) throw new Error('CSV file must contain a header row and at least one data row.');
    const headers = rows.shift().map(header => header.trim().replace(/^\uFEFF/, ''));
    return rows.map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
  }

  async function readImportFile(file) {
    const extension = file.name.split('.').pop().toLowerCase();
    if (extension === 'json') {
      const content = JSON.parse(await file.text());
      loadLiveData(content);
      return;
    }
    if (extension === 'csv') {
      loadLiveData({ allocations: parseCsv(await file.text()) });
      return;
    }
    if (extension === 'xlsx' || extension === 'xls') {
      if (!window.XLSX) throw new Error('Excel import is unavailable because the workbook library did not load.');
      const workbook = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const data = {};
      const names = {
        factories: ['factories', 'factory_capacity_master'],
        floors: ['floors', 'units'],
        styleOrders: ['styleorders', 'style_orders'],
        allocations: ['allocations', 'factory_allocations'],
        manpowerPlans: ['manpowerplans', 'factory_manpower_plans'],
        productionPlans: ['productionplans', 'production_plans'],
        manpowerMatrix: ['manpowermatrix', 'manpower_matrix']
      };
      workbook.SheetNames.forEach(sheetName => {
        const key = sheetName.toLowerCase().replace(/[^a-z0-9_]/g, '');
        const target = Object.keys(names).find(name => names[name].includes(key));
        if (target) {
          const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
          data[target] = rows;
        }
      });
      if (!data.allocations && workbook.SheetNames.length === 1) {
        data.allocations = window.XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' });
      }
      loadLiveData(data);
      return;
    }
    throw new Error('Choose a JSON, CSV, XLS, or XLSX file.');
  }

  function exportToExcel() {
    if (!state.data) {
      setStatus('Load live or imported data before exporting.', true);
      return;
    }
    if (!window.XLSX) {
      setStatus('Excel export is unavailable because the workbook library did not load.', true);
      return;
    }
    const rows = getMonthlyRows().map(row => ({
      Month: monthLabel(row.month),
      'Manufacturing Unit': row.factoryName,
      'Production Capacity': row.productionCapacity ?? '',
      'Production Load': row.productionLoad,
      'Production Utilization %': row.productionCapacity > 0 ? Number((row.productionLoad / row.productionCapacity * 100).toFixed(2)) : '',
      'Minutes Consumed': row.hasSam ? row.minutesConsumed : '',
      'Available Minutes': row.availableMinutes ?? '',
      'Minutes Utilization %': row.availableMinutes > 0 && row.hasSam ? Number((row.minutesConsumed / row.availableMinutes * 100).toFixed(2)) : '',
      'Unique Styles': row.styles.size
    }));
    if (!rows.length) {
      setStatus('There are no dated capacity rows to export.', true);
      return;
    }
    const worksheet = window.XLSX.utils.json_to_sheet(rows);
    const workbook = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Monthly Capacity');
    window.XLSX.writeFile(workbook, 'ppc-monthly-capacity.xlsx');
  }

  function resetFilters() {
    getRoot()?.querySelectorAll('[data-ppc-filter]').forEach(select => {
      select.value = 'all';
    });
    renderAll();
  }

  function bindEvents() {
    const root = getRoot();
    if (!root || root.dataset.ppcEventsBound === 'true') return;
    root.addEventListener('change', async event => {
      if (event.target.matches('[data-ppc-filter]')) {
        renderAll();
        return;
      }
      if (event.target.matches('[data-ppc-import]')) {
        const [file] = event.target.files || [];
        if (!file) return;
        try {
          await readImportFile(file);
        } catch (error) {
          setStatus(error.message || 'Could not import the selected file.', true);
        } finally {
          event.target.value = '';
        }
      }
    });
    root.addEventListener('click', event => {
      if (event.target.closest('[data-ppc-refresh]')) load();
      if (event.target.closest('[data-ppc-import-trigger]')) root.querySelector('[data-ppc-import]').click();
      if (event.target.closest('[data-ppc-reset]')) resetFilters();
      if (event.target.closest('[data-ppc-export]')) exportToExcel();
      const floorButton = event.target.closest('[data-ppc-toggle-floor]');
      if (floorButton) {
        const detail = root.querySelector(`[data-ppc-floor-detail="${floorButton.dataset.ppcToggleFloor}"]`);
        if (detail) {
          detail.hidden = !detail.hidden;
          floorButton.setAttribute('aria-expanded', String(!detail.hidden));
        }
      }
    });
    root.dataset.ppcEventsBound = 'true';
  }

  window.PPCDashboard = {
    load,
    loadLiveData,
    calculateManpower,
    updateKPIs,
    renderFloorGrid,
    renderLineReleaseTable,
    renderStyleLeadTimeTable,
    renderCapacityTable,
    renderMonthlyProductionTable,
    renderLineCurve,
    exportToExcel
  };
  window.loadLiveData = loadLiveData;

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    state.initialized = true;
  });
})();
