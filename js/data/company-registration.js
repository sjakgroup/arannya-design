(function() {
  window.companyRegistrationData = {
    async registerCompany(registrationDetails) {
      const client = window.supabaseClient || window.supabase;
      if (!client?.functions?.invoke) {
        throw new Error('Company registration service is unavailable. Please refresh and try again.');
      }

      const { data, error } = await client.functions.invoke('register-company', {
        body: registrationDetails
      });

      if (error) {
        let message = error.message || 'Company registration failed.';
        if (error.context?.json) {
          const details = await error.context.json();
          if (details?.error) message = details.error;
        }
        throw new Error(message);
      }
      if (!data?.success || data.approval_status !== 'pending') {
        throw new Error(data?.error || 'The server did not confirm pending company registration.');
      }

      return data;
    }
  };
})();
