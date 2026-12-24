(function() {
  window.companyUserData = {
    async createUser(userDetails) {
      const client = typeof window.ensureSupabaseClient === 'function'
        ? await window.ensureSupabaseClient()
        : window.supabaseClient;

      if (!client?.functions?.invoke) {
        throw new Error('User creation service is unavailable. Please refresh and try again.');
      }

      const { data, error } = await client.functions.invoke('create-company-user', {
        body: userDetails
      });

      if (error) {
        let detail = error.message;
        try {
          if (error.context && typeof error.context.json === 'function') {
            const body = await error.context.json();
            if (body && body.error) detail = body.error;
          }
        } catch (_) { /* keep generic message */ }
        throw new Error(`Could not create user: ${detail}`);
      }
      if (!data?.success || !data.user?.id) {
        throw new Error(data?.error || 'The server did not confirm user creation.');
      }

      return data.user;
    }
  };
})();
