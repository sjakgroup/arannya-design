(function (root) {
  const monthNumbers = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10,
    october: 10, nov: 11, november: 11, dec: 12, december: 12
  };
  const formulaErrorPattern = /^#(?:REF!|VALUE!|NAME\?|N\/A|DIV\/0!|NUM!|NULL!|SPILL!|CALC!|CIRC!|FIELD!|BLOCKED!|UNKNOWN!|GETTING_DATA)\s*$/i;

  function isFormulaError(value) {
    if (typeof value === 'string') return formulaErrorPattern.test(value.trim());
    if (!value || typeof value !== 'object') return false;
    if (typeof value.error === 'string' && formulaErrorPattern.test(value.error.trim())) return true;
    return Object.prototype.hasOwnProperty.call(value, 'result') && isFormulaError(value.result);
  }

  function cellValue(worksheet, rowIndex, columnIndex) {
    const value = worksheet.getRow(rowIndex).getCell(columnIndex).value;
    if (isFormulaError(value)) return null;
    if (value && typeof value === 'object') {
      if (value instanceof Date) return value;
      if (Object.prototype.hasOwnProperty.call(value, 'result')) {
        return isFormulaError(value.result) ? null : value.result;
      }
      if (Array.isArray(value.richText)) {
        return value.richText.map(part => part.text || '').join('');
      }
      if (typeof value.text === 'string') return value.text;
      if (value.hyperlink) return value.text || value.hyperlink;
      return null;
    }
    return value === undefined ? null : value;
  }

  function cellHasFormulaError(cell) {
    return Boolean(cell && (cell.type === 8 || isFormulaError(cell.value)));
  }

  function countFormulaErrors(worksheet) {
    let count = 0;
    worksheet.eachRow({ includeEmpty: false }, row => {
      row.eachCell({ includeEmpty: false }, cell => {
        if (cellHasFormulaError(cell)) count += 1;
      });
    });
    return count;
  }

  function textValue(value) {
    if (value === null || value === undefined) return '';
    return String(value).trim();
  }

  function numericValue(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    const normalized = value.replace(/,/g, '').replace(/%$/, '').trim();
    if (!normalized) return null;
    const number = Number(normalized);
    return Number.isFinite(number) ? number : null;
  }

  function efficiencyPercent(value) {
    const number = numericValue(value);
    if (number === null) return null;
    return Math.abs(number) <= 1 ? number * 100 : number;
  }

  function isoDate(value) {
    if (value instanceof Date && Number.isFinite(value.getTime())) {
      return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
    }
    const numeric = numericValue(value);
    if (numeric !== null && numeric >= 30000 && numeric <= 60000) {
      const date = new Date(Date.UTC(1899, 11, 30) + Math.round(numeric * 86400000));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
    }
    const match = textValue(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) return '';
    return `${match[1]}-${String(Number(match[2])).padStart(2, '0')}-${String(Number(match[3])).padStart(2, '0')}`;
  }

  function monthFromText(value) {
    const match = textValue(value).match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s*['’.-]?\s*(\d{2,4})\b/i);
    if (!match) return '';
    const month = monthNumbers[match[1].toLowerCase()];
    const rawYear = Number(match[2]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    return `${year}-${String(month).padStart(2, '0')}`;
  }

  function columnText(worksheet, rowIndex, columnIndex) {
    return textValue(cellValue(worksheet, rowIndex, columnIndex));
  }

  function normalizedHeader(value) {
    return textValue(value).toLowerCase().replace(/[^a-z0-9]+/g, '');
  }

  function findColumn(worksheet, headerRow, start, end, aliases) {
    for (let column = start; column <= end; column += 1) {
      const header = normalizedHeader(columnText(worksheet, headerRow, column));
      if (aliases.some(alias => header === alias || header.startsWith(alias))) return column;
    }
    return 0;
  }

  function rowDate(worksheet, rowIndex) {
    return isoDate(cellValue(worksheet, rowIndex, 1));
  }

  function rowHasValues(worksheet, rowIndex, start, end) {
    for (let column = start; column <= end; column += 1) {
      const value = cellValue(worksheet, rowIndex, column);
      if (value !== null && value !== '') return true;
    }
    return false;
  }

  function normalizeRecord(record) {
    const output = numericValue(record.outputPerDay);
    return {
      ...record,
      outputPerDay: output,
      cumulativeOutput: numericValue(record.cumulativeOutput),
      sam: numericValue(record.sam),
      efficiency: efficiencyPercent(record.efficiency),
      earnedMinutes: numericValue(record.earnedMinutes),
      tailors: numericValue(record.tailors),
      manpower: numericValue(record.manpower),
      helpers: numericValue(record.helpers),
      kb: numericValue(record.kb),
      actualOutput: numericValue(record.actualOutput),
      variance: numericValue(record.variance),
      working: output !== null && output > 0
    };
  }

  function parseSummary(worksheet) {
    const headerRow = worksheet.getRow(2);
    const categories = new Map();
    headerRow.eachCell({ includeEmpty: false }, (cell, column) => {
      const name = textValue(cell.value);
      if (name) categories.set(column, name);
    });
    const metrics = [];
    for (let rowIndex = 3; rowIndex <= worksheet.rowCount; rowIndex += 1) {
      const label = textValue(cellValue(worksheet, rowIndex, 1));
      if (!label) continue;
      const values = {};
      categories.forEach((name, column) => {
        const value = numericValue(cellValue(worksheet, rowIndex, column));
        if (value !== null) values[name] = value;
      });
      if (Object.keys(values).length) metrics.push({ label, values });
    }
    return metrics;
  }

  function parseGSLinePlan(worksheet) {
    const headerRow = 4;
    const maxColumn = worksheet.columnCount;
    const starts = [];
    for (let column = 2; column <= maxColumn; column += 1) {
      const lineLabel = columnText(worksheet, 3, column);
      const samHeader = normalizedHeader(columnText(worksheet, headerRow, column + 1));
      if (/^\s*\d+(?:\s*[&,/-]\s*\d+)*\s*$/.test(lineLabel) && ['sam', 'smv'].includes(samHeader)) {
        starts.push(column);
      }
    }
    const rows = [];
    const lineNames = [];
    starts.forEach((start, index) => {
      const end = (starts[index + 1] || maxColumn + 1) - 1;
      const line = columnText(worksheet, 3, start) || `Line group ${index + 1}`;
      const offsetColumn = offset => start + offset <= end ? start + offset : 0;
      const columns = {
        style: start,
        sam: findColumn(worksheet, headerRow, start + 1, end, ['sam', 'smv']) || offsetColumn(1),
        efficiency: findColumn(worksheet, headerRow, start + 1, end, ['effi', 'efficiency', 'eff']) || offsetColumn(2),
        outputPerDay: findColumn(worksheet, headerRow, start + 1, end, ['outputday']) || offsetColumn(3),
        cumulativeOutput: findColumn(worksheet, headerRow, start + 1, end, ['cumoutput', 'cumulativeoutput']) || offsetColumn(4),
        earnedMinutes: findColumn(worksheet, headerRow, start + 1, end, ['earnedminutes', 'min']) || offsetColumn(5),
        buyer: findColumn(worksheet, headerRow, start + 1, end, ['buyer', 'byr']) || offsetColumn(6),
        tailors: findColumn(worksheet, headerRow, start + 1, end, ['tailor', 'tailors']),
        manpower: findColumn(worksheet, headerRow, start + 1, end, ['manpower', 'mp']),
        helpers: findColumn(worksheet, headerRow, start + 1, end, ['helper', 'helpers']) || offsetColumn(7),
        actualOutput: findColumn(worksheet, headerRow, start + 1, end, ['actual']) || offsetColumn(8),
        variance: findColumn(worksheet, headerRow, start + 1, end, ['variance']) || offsetColumn(9),
        file: findColumn(worksheet, headerRow, start + 1, end, ['file'])
      };
      lineNames.push(line);
      let previousStyle = '';
      let previousBuyer = '';
      for (let rowIndex = 5; rowIndex <= worksheet.rowCount; rowIndex += 1) {
        const date = rowDate(worksheet, rowIndex);
        if (!date || !rowHasValues(worksheet, rowIndex, start, end)) continue;
        const currentStyle = columns.style ? textValue(cellValue(worksheet, rowIndex, columns.style)) : '';
        const currentBuyer = columns.buyer ? textValue(cellValue(worksheet, rowIndex, columns.buyer)) : '';
        if (currentStyle) previousStyle = currentStyle;
        if (currentBuyer) previousBuyer = currentBuyer;
        const value = column => column ? cellValue(worksheet, rowIndex, column) : null;
        rows.push(normalizeRecord({
          date,
          line,
          style: currentStyle || previousStyle,
          buyer: currentBuyer || previousBuyer,
          file: textValue(value(columns.file)),
          sam: value(columns.sam),
          efficiency: value(columns.efficiency),
          outputPerDay: value(columns.outputPerDay),
          cumulativeOutput: value(columns.cumulativeOutput),
          earnedMinutes: value(columns.earnedMinutes),
          tailors: value(columns.tailors),
          manpower: value(columns.manpower),
          helpers: value(columns.helpers),
          actualOutput: value(columns.actualOutput),
          variance: value(columns.variance)
        }));
      }
    });
    return { rows, lineNames };
  }

  function parseSamplingPlan(worksheet) {
    const starts = [];
    const maxColumn = worksheet.columnCount;
    for (let column = 2; column <= maxColumn; column += 1) {
      const line = columnText(worksheet, 2, column);
      const previousLine = columnText(worksheet, 2, column - 1);
      if (/^line\s*-?\s*\d+/i.test(line) && !/#/.test(line) &&
          !/\btotal\b/i.test(line) && line !== previousLine) starts.push(column);
    }
    const rows = [];
    const lineNames = [];
    starts.forEach((start, index) => {
      const line = columnText(worksheet, 2, start) || `Line group ${index + 1}`;
      lineNames.push(line.replace(/^line\s*/i, '').replace(/^\s*-\s*/, ''));
      const end = Math.min(start + 4, worksheet.columnCount);
      let previousStyle = '';
      for (let rowIndex = 4; rowIndex <= worksheet.rowCount; rowIndex += 1) {
        const date = rowDate(worksheet, rowIndex);
        if (!date || !rowHasValues(worksheet, rowIndex, start, end)) continue;
        const currentStyle = textValue(cellValue(worksheet, rowIndex, start));
        if (currentStyle) previousStyle = currentStyle;
        rows.push(normalizeRecord({
          date,
          line: line.replace(/^line\s*/i, '').replace(/^\s*-\s*/, ''),
          style: currentStyle || previousStyle,
          buyer: '',
          file: '',
          sam: cellValue(worksheet, rowIndex, start + 1),
          efficiency: cellValue(worksheet, rowIndex, start + 2),
          outputPerDay: cellValue(worksheet, rowIndex, start + 3),
          cumulativeOutput: cellValue(worksheet, rowIndex, start + 4),
          earnedMinutes: null,
          tailors: null,
          manpower: null,
          helpers: null,
          actualOutput: null,
          variance: null
        }));
      }
    });
    return { rows, lineNames };
  }

  function parseBagPlan(worksheet) {
    let headerRow = 0;
    for (let rowIndex = 1; rowIndex <= Math.min(worksheet.rowCount, 10); rowIndex += 1) {
      const headers = [];
      worksheet.getRow(rowIndex).eachCell({ includeEmpty: false }, cell => {
        headers.push(normalizedHeader(cell.value));
      });
      if (headers.includes('date') && headers.includes('style')) {
        headerRow = rowIndex;
        break;
      }
    }
    if (!headerRow) return { rows: [], lineNames: [] };
    const maxColumn = worksheet.columnCount;
    const columns = {
      style: findColumn(worksheet, headerRow, 1, maxColumn, ['style']),
      sam: findColumn(worksheet, headerRow, 1, maxColumn, ['sam', 'smv']),
      efficiency: findColumn(worksheet, headerRow, 1, maxColumn, ['effi', 'efficiency']),
      outputPerDay: findColumn(worksheet, headerRow, 1, maxColumn, ['day']),
      cumulativeOutput: findColumn(worksheet, headerRow, 1, maxColumn, ['cum']),
      tailors: findColumn(worksheet, headerRow, 1, maxColumn, ['tailor', 'tailors']),
      manpower: findColumn(worksheet, headerRow, 1, maxColumn, ['manpower', 'mp']),
      kb: findColumn(worksheet, headerRow, 1, maxColumn, ['kb']),
      helpers: findColumn(worksheet, headerRow, 1, maxColumn, ['helper', 'helpers']),
      actualOutput: findColumn(worksheet, headerRow, 1, maxColumn, ['actual']),
      variance: findColumn(worksheet, headerRow, 1, maxColumn, ['variance']),
      earnedMinutes: findColumn(worksheet, headerRow - 1, 1, maxColumn, ['earnedminutes'])
    };
    const line = columnText(worksheet, 3, 2) || 'Bag Division';
    const rows = [];
    let previousStyle = '';
    for (let rowIndex = headerRow + 1; rowIndex <= worksheet.rowCount; rowIndex += 1) {
      const date = rowDate(worksheet, rowIndex);
      if (!date) continue;
      const currentStyle = columns.style ? textValue(cellValue(worksheet, rowIndex, columns.style)) : '';
      if (currentStyle) previousStyle = currentStyle;
      const value = column => column ? cellValue(worksheet, rowIndex, column) : null;
      if (!rowHasValues(worksheet, rowIndex, 2, maxColumn)) continue;
      rows.push(normalizeRecord({
        date,
        line,
        style: currentStyle || previousStyle,
        buyer: '',
        file: '',
        sam: value(columns.sam),
        efficiency: value(columns.efficiency),
        outputPerDay: value(columns.outputPerDay),
        cumulativeOutput: value(columns.cumulativeOutput),
        earnedMinutes: value(columns.earnedMinutes),
        tailors: value(columns.tailors),
        manpower: value(columns.manpower),
        helpers: value(columns.helpers),
        kb: value(columns.kb),
        actualOutput: value(columns.actualOutput),
        variance: value(columns.variance)
      }));
    }
    return { rows, lineNames: [line] };
  }

  function titleText(worksheet) {
    for (let rowIndex = 1; rowIndex <= Math.min(worksheet.rowCount, 3); rowIndex += 1) {
      for (let column = 1; column <= Math.min(worksheet.columnCount, 5); column += 1) {
        const value = cellValue(worksheet, rowIndex, column);
        if (typeof value === 'string' && value.trim()) return value.trim();
      }
    }
    return '';
  }

  function parseSheet(worksheet, filenameMonth) {
    const title = titleText(worksheet);
    const titleMonth = monthFromText(title) || filenameMonth;
    const isSummary = /summary/i.test(worksheet.name);
    let parsed = { rows: [], lineNames: [] };
    if (/^gs line plan$/i.test(worksheet.name)) parsed = parseGSLinePlan(worksheet);
    else if (/^sampling line plan$/i.test(worksheet.name)) parsed = parseSamplingPlan(worksheet);
    else if (/^bag division line plan$/i.test(worksheet.name)) parsed = parseBagPlan(worksheet);
    const firstDateRow = /^gs line plan$/i.test(worksheet.name) ? 5
      : /^sampling line plan$/i.test(worksheet.name) ? 4
        : /^bag division line plan$/i.test(worksheet.name) ? 6 : 1;
    const dates = [];
    for (let rowIndex = firstDateRow; rowIndex <= worksheet.rowCount; rowIndex += 1) {
      const date = rowDate(worksheet, rowIndex);
      if (date) dates.push(date);
    }
    dates.sort();
    const minDate = dates[0] || '';
    const maxDate = dates[dates.length - 1] || '';
    const mismatch = Boolean(titleMonth && dates.some(date => date.slice(0, 7) !== titleMonth));
    return {
      name: worksheet.name,
      title,
      titleMonth,
      isSummary,
      summaryMetrics: isSummary ? parseSummary(worksheet) : [],
      rows: parsed.rows,
      lineNames: parsed.lineNames,
      minDate,
      maxDate,
      formulaErrorCount: countFormulaErrors(worksheet),
      dateMismatch: mismatch
    };
  }

  async function parseWorkbook(file) {
    if (!root.ExcelJS || typeof root.ExcelJS.Workbook !== 'function') {
      throw new Error('The local Excel workbook parser did not load. Refresh the app and try again.');
    }
    if (!file || typeof file.arrayBuffer !== 'function') {
      throw new Error('Choose a valid .xlsx workbook to import.');
    }
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('MIS workbook files must be 25 MB or smaller.');
    }
    const workbook = new root.ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const filenameMonth = monthFromText(file.name);
    const sheets = workbook.worksheets.map(worksheet => parseSheet(worksheet, filenameMonth));
    const summarySheet = sheets.find(sheet => sheet.isSummary) || null;
    if (!sheets.some(sheet => sheet.rows.length) && !summarySheet) {
      throw new Error('The workbook contains no supported MIS sheets or date-wise line rows.');
    }
    const totalFormulaErrors = sheets.reduce((sum, sheet) => sum + sheet.formulaErrorCount, 0);
    return {
      filename: file.name,
      filenameMonth,
      sheets,
      summaryMetrics: summarySheet?.summaryMetrics || [],
      totalFormulaErrors
    };
  }

  const api = { parseWorkbook };
  root.LinePlanMISReport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
