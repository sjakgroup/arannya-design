(function() {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let companyId = null;
  let selectedUnitId = null;

  function selectedUnitStorageKey(company) {
    return `tenant-selected-unit:${company}`;
  }

  window.tenantContext = {
    setProfile(profile) {
      const nextCompanyId = profile?.company_id;
      if (typeof nextCompanyId !== 'string' || !uuidPattern.test(nextCompanyId)) {
        companyId = null;
        selectedUnitId = null;
        throw new Error('Your account is not associated with a valid company.');
      }
      if (companyId !== nextCompanyId) {
        const storedUnitId = window.sessionStorage.getItem(selectedUnitStorageKey(nextCompanyId));
        selectedUnitId = uuidPattern.test(storedUnitId || '')
          ? storedUnitId
          : (uuidPattern.test(profile?.unit_id || '') ? profile.unit_id : null);
      }
      companyId = nextCompanyId;
    },
    getCompanyId() {
      if (!companyId) {
        throw new Error('Company information is unavailable. Please sign in again.');
      }
      return companyId;
    },
    setSelectedUnitId(unitId) {
      if (unitId === null || unitId === '') {
        selectedUnitId = null;
        if (companyId) window.sessionStorage.removeItem(selectedUnitStorageKey(companyId));
        return;
      }
      if (typeof unitId !== 'string' || !uuidPattern.test(unitId)) {
        selectedUnitId = null;
        throw new Error('Select a valid manufacturing unit before continuing.');
      }
      if (!companyId) {
        throw new Error('Company information is unavailable. Sign in before selecting a manufacturing unit.');
      }
      window.sessionStorage.setItem(selectedUnitStorageKey(companyId), unitId);
      selectedUnitId = unitId;
    },
    getSelectedUnitId() {
      if (!selectedUnitId) {
        throw new Error('Select one manufacturing unit before continuing.');
      }
      return selectedUnitId;
    },
    getSelectedUnitIdOrNull() {
      return selectedUnitId;
    },
    clear() {
      if (companyId) window.sessionStorage.removeItem(selectedUnitStorageKey(companyId));
      companyId = null;
      selectedUnitId = null;
    }
  };
})();
