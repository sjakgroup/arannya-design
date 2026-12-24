(function() {
  window.LinePlan = {
    load() {
      if (typeof window.ProductionPlanVsAllocation?.loadLinePlan !== 'function') {
        window.showAppNotification?.('Line Plan is unavailable. Refresh the application and retry.', 'error');
        return Promise.resolve();
      }
      return window.ProductionPlanVsAllocation.loadLinePlan();
    }
  };
})();
