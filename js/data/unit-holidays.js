(function() {
  const pageSize = 500;

  function getTenantScope() {
    if (!window.tenantContext ||
        typeof window.tenantContext.getCompanyId !== 'function' ||
        typeof window.tenantContext.getSelectedUnitId !== 'function') {
      throw new Error('Tenant information is unavailable. Sign in again and select one manufacturing unit.');
    }
    return {
      companyId: window.tenantContext.getCompanyId(),
      unitId: window.tenantContext.getSelectedUnitId()
    };
  }

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  function validDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1]) &&
      date.getUTCMonth() === Number(match[2]) - 1 &&
      date.getUTCDate() === Number(match[3]);
  }

  function explainError(action, error) {
    const message = String(error?.message || error || 'Unknown database error');
    if (/unit_holidays/i.test(message) &&
        (/does not exist|schema cache|could not find.*table/i.test(message) || error?.code === 'PGRST205')) {
      return new Error('Unit holiday storage is not installed. Run database/migrations/074_unit_holidays.sql in the Supabase SQL Editor, then refresh the schema cache and reload the app.');
    }
    return new Error(`${action}: ${message}`);
  }

  async function listForSelectedUnit() {
    const scope = getTenantScope();
    const client = await getClient();
    const rows = [];
    try {
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await client.from('unit_holidays')
          .select('id, holiday_date, holiday_name')
          .eq('company_id', scope.companyId)
          .eq('unit_id', scope.unitId)
          .order('holiday_date', { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) return rows;
      }
    } catch (error) {
      throw explainError('Could not load unit holidays', error);
    }
  }

  async function addForSelectedUnit(holidayDate, holidayName) {
    const scope = getTenantScope();
    const date = String(holidayDate || '');
    const name = String(holidayName || '').trim();
    if (!validDate(date)) throw new Error('Choose a valid holiday date.');
    if (!name) throw new Error('Enter a holiday name.');
    if (name.length > 120) throw new Error('Holiday name must be 120 characters or fewer.');
    const client = await getClient();
    try {
      const { data, error } = await client.from('unit_holidays')
        .insert({
          company_id: scope.companyId,
          unit_id: scope.unitId,
          holiday_date: date,
          holiday_name: name
        })
        .select('id, holiday_date, holiday_name')
        .single();
      if (error) throw error;
      if (!data?.id) throw new Error('The holiday was saved without returning its ID.');
      return data;
    } catch (error) {
      throw explainError('Could not save unit holiday', error);
    }
  }

  async function deleteForSelectedUnit(holidayId) {
    const scope = getTenantScope();
    if (!holidayId) throw new Error('Select a holiday to remove.');
    const client = await getClient();
    try {
      const { data, error } = await client.from('unit_holidays')
        .delete()
        .eq('id', holidayId)
        .eq('company_id', scope.companyId)
        .eq('unit_id', scope.unitId)
        .select('id')
        .single();
      if (error) throw error;
      if (!data?.id) throw new Error('The holiday was not found for the selected unit.');
      return true;
    } catch (error) {
      throw explainError('Could not remove unit holiday', error);
    }
  }

  window.unitHolidayApi = { listForSelectedUnit, addForSelectedUnit, deleteForSelectedUnit };
})();
