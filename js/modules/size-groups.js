(function () {
  window.handleAddSizeGroup = async function (event) {
    event.preventDefault();

    const form = document.getElementById('newSizeGroupForm');
    const submitButton = form?.querySelector('button[type="submit"]');
    const nameInput = document.getElementById('newSizeGroupName');
    const sizesInput = document.getElementById('newHiddenSizesInput');
    const name = nameInput?.value.trim() || '';
    const sizes = [...new Set((sizesInput?.value || '')
      .split(',')
      .map(size => size.trim())
      .filter(Boolean))];

    if (!name || !sizes.length) {
      window.showToast('Enter a size group name and add at least one size.', 'error');
      return;
    }
    if (!window.sizeGroupsApi) {
      window.showToast('Size Groups service is unavailable. Refresh the page and try again.', 'error');
      return;
    }

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Saving...';
    }

    try {
      const createdGroup = await window.sizeGroupsApi.create(name, sizes);
      const groups = await window.sizeGroupsApi.list();
      if (!groups.some(group => group.id === createdGroup.id)) {
        window.showToast("The group was saved, but is not visible in this company's Size Groups list. Check the selected company and migration 012.", 'error');
        return;
      }

      form.reset();
      const tags = document.getElementById('newSizeTags');
      if (tags) tags.replaceChildren();
      const placeholder = document.getElementById('newSizesPlaceholder');
      if (placeholder) placeholder.style.display = 'block';
      const formCard = document.getElementById('addSizeGroupFormCard');
      if (formCard) formCard.style.display = 'none';
      const table = document.querySelector('#size-groups-page .table-responsive');
      if (table) table.style.display = 'block';

      if (typeof window.loadSizeGroupsFromMaster === 'function') {
        const refreshedGroups = await window.loadSizeGroupsFromMaster();
        if (!refreshedGroups) return;
      } else {
        window.showToast('The group was saved, but the Size Groups list could not be refreshed. Reopen the list to verify it.', 'error');
        return;
      }
      window.showToast('Size group created successfully.', 'success');
    } catch (error) {
      console.error('Could not add Size Group:', error);
      window.showToast(error.message || 'Could not create size group.', 'error');
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Create';
      }
    }
  };

  window.handleEditSizeGroup = async function (event) {
    event.preventDefault();

    const form = document.getElementById('editSizeGroupForm');
    const submitButton = form?.querySelector('button[type="submit"]');
    const id = document.getElementById('editSizeGroupId')?.value;
    const name = document.getElementById('editSizeGroupName')?.value.trim() || '';
    const sizes = [...new Set((document.getElementById('editHiddenSizesInput')?.value || '')
      .split(',')
      .map(size => size.trim())
      .filter(Boolean))];

    if (!id || !name || !sizes.length) {
      window.showToast('Enter a size group name and add at least one size.', 'error');
      return;
    }
    if (!window.sizeGroupsApi) {
      window.showToast('Size Groups service is unavailable. Refresh the page and try again.', 'error');
      return;
    }

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Saving...';
    }

    try {
      await window.sizeGroupsApi.update(id, name, sizes);
      const groups = await window.sizeGroupsApi.list();
      const savedGroup = groups.find(group => group.id === id);
      if (!savedGroup || savedGroup.name !== name || JSON.stringify(savedGroup.sizes) !== JSON.stringify(sizes)) {
        window.showToast('The update was not confirmed in the Size Groups list. Reopen the group and check its saved sizes.', 'error');
        return;
      }

      if (typeof window.loadSizeGroupsFromMaster === 'function') {
        const refreshedGroups = await window.loadSizeGroupsFromMaster();
        if (!refreshedGroups) return;
      }
      form.reset();
      const tags = document.getElementById('editSizeTags');
      if (tags) tags.replaceChildren();
      const placeholder = document.getElementById('editSizesPlaceholder');
      if (placeholder) placeholder.style.display = 'block';
      const formCard = document.getElementById('editSizeGroupFormCard');
      if (formCard) formCard.style.display = 'none';
      const table = document.querySelector('#size-groups-page .table-responsive');
      if (table) table.style.display = 'block';
      window.showToast('Size group updated successfully.', 'success');
    } catch (error) {
      console.error('Could not update Size Group:', error);
      window.showToast(error.message || 'Could not update size group.', 'error');
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Update';
      }
    }
  };
})();
