import React, { useState, useEffect } from 'react';
import { userService } from '../../services/userService';
import { showNotification } from '../../utils/notifications';
import { formatDate } from '../../utils/helpers';
import AddUserModal from './AddUserModal';

const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [roles, setRoles] = useState([]);
  const [factories, setFactories] = useState([]);
  const [isUpdatingRole, setIsUpdatingRole] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1
  });

  // Fetch users
  const fetchUsers = async (page = 1) => {
    try {
      setLoading(true);
      const { data, pagination: paginationData } = await userService.getUsers({
        page,
        pageSize: pagination.pageSize,
        include_factories: true
      });
      
      setUsers(data);
      setPagination({
        ...pagination,
        page,
        total: paginationData.totalItems,
        totalPages: paginationData.totalPages
      });
    } catch (error) {
      showNotification(`Failed to load users: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Fetch roles and factories
  const fetchData = async () => {
    try {
      const [rolesRes, factoriesRes] = await Promise.all([
        userService.getRoles(),
        userService.getFactories()
      ]);
      
      if (rolesRes.success) setRoles(rolesRes.data);
      if (factoriesRes.success) setFactories(factoriesRes.data);
      
      // Get current user for permission checks
      const currentUserRes = await userService.getCurrentUser();
      if (currentUserRes.success) setCurrentUser(currentUserRes.data);
      
    } catch (error) {
      showNotification(`Failed to load data: ${error.message}`, 'error');
    }
  };

  useEffect(() => {
    fetchData();
    fetchUsers();
  }, []);

  // Handle user creation
  const handleAddUser = async (userData) => {
    try {
      const result = await userService.createUser(userData);
      if (result.success) {
        showNotification('User created successfully', 'success');
        setShowAddModal(false);
        fetchUsers(pagination.page);
      } else {
        throw new Error(result.error || 'Failed to create user');
      }
    } catch (error) {
      showNotification(error.message, 'error');
    }
  };

  // Toggle user status
  const toggleUserStatus = async (user) => {
    if (!window.confirm(`Are you sure you want to ${user.is_active ? 'deactivate' : 'activate'} this user?`)) {
      return;
    }
    
    try {
      const result = await userService.updateUser(user.id, {
        is_active: !user.is_active
      });
      
      if (result.success) {
        showNotification(`User ${user.is_active ? 'deactivated' : 'activated'}`, 'success');
        fetchUsers(pagination.page);
      }
    } catch (error) {
      showNotification(error.message, 'error');
    }
  };

  // Update user role
  const updateUserRole = async (userId, roleId) => {
    if (!roleId) return;
    
    try {
      setIsUpdatingRole(userId);
      const result = await userService.updateUser(userId, { role_id: roleId });
      
      if (result.success) {
        showNotification('User role updated successfully', 'success');
        // Update local state to reflect the change immediately
        setUsers(users.map(user => 
          user.id === userId ? { ...user, role_id: roleId, role: roles.find(r => r.id === roleId) } : user
        ));
      }
    } catch (error) {
      showNotification(`Failed to update role: ${error.message}`, 'error');
    } finally {
      setIsUpdatingRole(null);
    }
  };

  // Check if current user can edit
  const canEdit = currentUser?.permissions?.users?.includes('edit') || currentUser?.is_superadmin;
  const canDelete = currentUser?.permissions?.users?.includes('delete') || currentUser?.is_superadmin;

  return (
    <div className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">User Management</h1>
        {canEdit && (
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 flex items-center"
          >
            <span className="mr-2">+</span> Add User
          </button>
        )}
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">Loading users...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Factories</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {users.map((user) => (
                  <tr key={user.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="text-sm font-medium text-gray-900">
                          {user.name}
                          {user.is_superadmin && (
                            <span className="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-purple-100 text-purple-800">
                              Super Admin
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {user.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {canEdit && !user.is_superadmin ? (
                        <select
                          value={user.role_id || ''}
                          onChange={(e) => updateUserRole(user.id, e.target.value)}
                          className="block w-full pl-3 pr-10 py-1.5 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                          disabled={isUpdatingRole === user.id}
                        >
                          <option value="">Select Role</option>
                          {roles.map(role => (
                            <option key={role.id} value={role.id}>
                              {role.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-sm text-gray-500">
                          {user.role?.name || 'No role assigned'}
                          {user.is_superadmin && ' (Super Admin)'}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1">
                        {user.factories?.map(factory => (
                          <span key={factory.id} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {factory.name}
                          </span>
                        ))}
                        {(!user.factories || user.factories.length === 0) && (
                          <span className="text-gray-400 text-xs">No factories</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        user.is_active 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {user.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      {canEdit && (
                        <button
                          onClick={() => toggleUserStatus(user)}
                          className={`mr-3 ${
                            user.is_active 
                              ? 'text-yellow-600 hover:text-yellow-900' 
                              : 'text-green-600 hover:text-green-900'
                          }`}
                        >
                          {user.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                      {canDelete && user.id !== currentUser?.id && (
                        <button
                          onClick={() => {}}
                          className="text-red-600 hover:text-red-900"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6">
            <div className="flex-1 flex justify-between sm:hidden">
              <button
                onClick={() => fetchUsers(pagination.page - 1)}
                disabled={pagination.page === 1}
                className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                Previous
              </button>
              <button
                onClick={() => fetchUsers(pagination.page + 1)}
                disabled={pagination.page === pagination.totalPages}
                className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                Next
              </button>
            </div>
            <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-gray-700">
                  Showing <span className="font-medium">{(pagination.page - 1) * pagination.pageSize + 1}</span> to{' '}
                  <span className="font-medium">
                    {Math.min(pagination.page * pagination.pageSize, pagination.total)}
                  </span>{' '}
                  of <span className="font-medium">{pagination.total}</span> results
                </p>
              </div>
              <div>
                <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                  <button
                    onClick={() => fetchUsers(pagination.page - 1)}
                    disabled={pagination.page === 1}
                    className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <span className="sr-only">Previous</span>
                    <svg className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </button>
                  {Array.from({ length: Math.min(5, pagination.totalPages) }).map((_, i) => {
                    const pageNum = pagination.page <= 3
                      ? i + 1
                      : pagination.page >= pagination.totalPages - 2
                        ? pagination.totalPages - 4 + i
                        : pagination.page - 2 + i;
                    
                    if (pageNum < 1 || pageNum > pagination.totalPages) return null;
                    
                    return (
                      <button
                        key={pageNum}
                        onClick={() => fetchUsers(pageNum)}
                        className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                          pagination.page === pageNum
                            ? 'z-10 bg-blue-50 border-blue-500 text-blue-600'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => fetchUsers(pagination.page + 1)}
                    disabled={pagination.page === pagination.totalPages}
                    className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <span className="sr-only">Next</span>
                    <svg className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                    </svg>
                  </button>
                </nav>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add User Modal */}
      <AddUserModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSubmit={handleAddUser}
        roles={roles}
        factories={factories}
      />
    </div>
  );
};

export default UserManagement;
