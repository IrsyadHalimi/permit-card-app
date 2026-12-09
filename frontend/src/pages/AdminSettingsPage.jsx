import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Pencil, Plus, Save, Shield, UserCheck, UserX, Users, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import {
  Badge,
  Button,
  Checkbox,
  Heading,
  Icon,
  Surface,
  Switch,
  Text,
  TextInput,
} from '../components/atoms';
import { FormField, Pagination, SearchInput, SearchableSelect } from '../components/molecules';
import { DataTable } from '../components/organisms';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { usePaginatedQuery } from '../hooks/usePaginatedQuery';
import { usePersistedState } from '../hooks/usePersistedState';

const EMPTY_USER_FORM = {
  employee_code: '',
  full_name: '',
  email: '',
  phone: '',
  position_title: '',
  company_name: 'PT Mining Operations Indonesia',
  password: '',
  site_id: '',
  department_id: '',
  role_ids: [],
  is_active: true,
};

export function AdminSettingsPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const [subTab, setSubTab] = usePersistedState('settings_subtab', 'users');
  const [permissions, setPermissions] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [sites, setSites] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [userSearch, setUserSearch] = useState('');
  const [userSiteFilter, setUserSiteFilter] = useState('');
  const debouncedUserSearch = useDebounce(userSearch, 300);

  const loadRefs = useCallback(() => {
    Promise.all([
      apiRequest('/permissions'),
      apiRequest('/roles', { params: { page_size: 100 } }),
      apiRequest('/masters/sites', { params: { page_size: 100 } }),
      apiRequest('/masters/departments', { params: { page_size: 100 } }),
    ])
      .then(([p, r, s, d]) => {
        setPermissions(p || []);
        setRolesList(r.items || []);
        setSites(s.items || []);
        setDepartments(d.items || []);
      })
      .catch((err) => toast.error(err.message || 'Failed to load settings reference data.'));
  }, [toast]);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  const userQueryParams = useMemo(
    () => ({
      search: debouncedUserSearch || undefined,
      site_id: userSiteFilter || undefined,
    }),
    [debouncedUserSearch, userSiteFilter]
  );

  const usersQ = usePaginatedQuery('/users', {
    params: userQueryParams,
    pageSize: 10,
    enabled: subTab === 'users',
  });
  const rolesQ = usePaginatedQuery('/roles', { pageSize: 10, enabled: subTab === 'roles' });

  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState(EMPTY_USER_FORM);
  const [savingUser, setSavingUser] = useState(false);

  const [passwordTarget, setPasswordTarget] = useState(null);
  const [passwordForm, setPasswordForm] = useState({ password: '', confirm_password: '' });
  const [savingPassword, setSavingPassword] = useState(false);

  const openCreateUser = () => {
    setPasswordTarget(null);
    setEditingUser(null);
    setUserForm({ ...EMPTY_USER_FORM, password: '' });
    setShowUserForm(true);
  };

  const openEditUser = (row) => {
    setPasswordTarget(null);
    setEditingUser(row);
    setUserForm({
      employee_code: row.employee_code || '',
      full_name: row.full_name || '',
      email: row.email || '',
      phone: row.phone || '',
      position_title: row.position_title || '',
      company_name: row.company_name || 'PT Mining Operations Indonesia',
      password: '',
      site_id: row.site_id || '',
      department_id: row.department_id || '',
      role_ids: (row.roles || []).map((r) => r.id),
      is_active: row.is_active,
    });
    setShowUserForm(true);
  };

  const openChangePassword = (row) => {
    setShowUserForm(false);
    setEditingUser(null);
    setPasswordTarget(row);
    setPasswordForm({ password: '', confirm_password: '' });
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingUser);
    const trimmedPassword = userForm.password.trim();

    if (!isEdit && trimmedPassword.length < 6) {
      toast.warning('Password must be at least 6 characters.');
      return;
    }
    if (isEdit && trimmedPassword && trimmedPassword.length < 6) {
      toast.warning('New password must be at least 6 characters.');
      return;
    }

    const ok = await confirm({
      title: isEdit ? 'Save User Changes?' : 'Add New User?',
      message: isEdit
        ? `Update profile${trimmedPassword ? ', password,' : ''} and roles for ${userForm.full_name}?`
        : `Create account for ${userForm.full_name} (${userForm.employee_code})?`,
      confirmLabel: isEdit ? 'Save Changes' : 'Add User',
      variant: 'primary',
    });
    if (!ok) return;

    setSavingUser(true);
    try {
      if (isEdit) {
        const updateBody = {
          employee_code: userForm.employee_code.trim(),
          full_name: userForm.full_name.trim(),
          email: userForm.email.trim(),
          phone: userForm.phone.trim() || null,
          position_title: userForm.position_title.trim() || null,
          company_name: userForm.company_name.trim() || null,
          site_id: userForm.site_id || null,
          department_id: userForm.department_id || null,
          is_active: userForm.is_active,
        };
        if (trimmedPassword) updateBody.password = trimmedPassword;
        await apiRequest(`/users/${editingUser.id}`, { method: 'PATCH', body: updateBody });
        await apiRequest(`/users/${editingUser.id}/roles`, {
          method: 'PUT',
          body: { role_ids: userForm.role_ids, scope_site_id: userForm.site_id || null },
        });
        toast.success(
          `User ${userForm.full_name} updated${trimmedPassword ? ' (password changed)' : ''}.`
        );
      } else {
        await apiRequest('/users', {
          method: 'POST',
          body: {
            employee_code: userForm.employee_code.trim(),
            full_name: userForm.full_name.trim(),
            email: userForm.email.trim(),
            phone: userForm.phone.trim() || null,
            position_title: userForm.position_title.trim() || null,
            company_name: userForm.company_name.trim() || null,
            password: trimmedPassword,
            site_id: userForm.site_id || null,
            department_id: userForm.department_id || null,
            role_ids: userForm.role_ids,
          },
        });
        toast.success(`User ${userForm.full_name} added successfully.`);
      }
      setShowUserForm(false);
      setEditingUser(null);
      setUserForm(EMPTY_USER_FORM);
      usersQ.refetch();
    } catch (err) {
      toast.error(err.message || (isEdit ? 'Failed to update user.' : 'Failed to add user.'));
    } finally {
      setSavingUser(false);
    }
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!passwordTarget) return;
    const pwd = passwordForm.password.trim();
    const confirmPwd = passwordForm.confirm_password.trim();
    if (pwd.length < 6) {
      toast.warning('New password must be at least 6 characters.');
      return;
    }
    if (pwd !== confirmPwd) {
      toast.warning('Password confirmation does not match.');
      return;
    }

    const ok = await confirm({
      title: `Change Password for ${passwordTarget.full_name}?`,
      message: `Set a new password for ${passwordTarget.email}? Existing sessions for this user will be signed out.`,
      confirmLabel: 'Change Password',
      variant: 'primary',
    });
    if (!ok) return;

    setSavingPassword(true);
    try {
      await apiRequest(`/users/${passwordTarget.id}`, {
        method: 'PATCH',
        body: { password: pwd },
      });
      toast.success(`Password updated for ${passwordTarget.full_name}.`);
      setPasswordTarget(null);
      setPasswordForm({ password: '', confirm_password: '' });
    } catch (err) {
      toast.error(err.message || 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleUserActive = async (row) => {
    const nextActive = !row.is_active;
    const ok = await confirm({
      title: nextActive ? 'Activate User Account?' : 'Deactivate User Account?',
      message: `${nextActive ? 'Enable' : 'Disable'} login access for ${row.full_name}?`,
      confirmLabel: nextActive ? 'Activate' : 'Deactivate',
      variant: nextActive ? 'primary' : 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/users/${row.id}`, {
        method: 'PATCH',
        body: { is_active: nextActive },
      });
      toast.success(`User ${row.full_name} is now ${nextActive ? 'Active' : 'Inactive'}.`);
      usersQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to update account status.');
    }
  };

  // Roles & Permission Matrix
  const [roleForm, setRoleForm] = useState({ code: '', name: '', description: '' });
  const [selectedRole, setSelectedRole] = useState(null);
  const [rolePermIds, setRolePermIds] = useState(new Set());
  const [savingRole, setSavingRole] = useState(false);

  const handleCreateRole = async (e) => {
    e.preventDefault();
    setSavingRole(true);
    try {
      await apiRequest('/roles', {
        method: 'POST',
        body: { ...roleForm, permission_ids: [] },
      });
      setRoleForm({ code: '', name: '', description: '' });
      toast.success('New role created successfully.');
      rolesQ.refetch();
      loadRefs();
    } catch (err) {
      toast.error(err.message || 'Failed to create role.');
    } finally {
      setSavingRole(false);
    }
  };

  const openRolePerms = (role) => {
    setSelectedRole(role);
    setRolePermIds(new Set((role.permissions || []).map((p) => p.id)));
  };

  const togglePerm = (pid) => {
    setRolePermIds((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const saveRolePerms = async () => {
    if (!selectedRole) return;
    try {
      await apiRequest(`/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        body: { permission_ids: Array.from(rolePermIds) },
      });
      toast.success(`Permissions updated for role ${selectedRole.name}.`);
      rolesQ.refetch();
      loadRefs();
    } catch (err) {
      toast.error(err.message || 'Failed to update role permissions.');
    }
  };

  const siteOpts = sites.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }));
  const deptOpts = departments.map((d) => ({ value: d.id, label: d.name }));
  const roleOpts = rolesList.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <Button
          variant={subTab === 'users' ? 'primary' : 'white'}
          onClick={() => setSubTab('users')}
          leftIcon={<Icon as={Users} size="sm" />}
        >
          Users &amp; Staff Directory
        </Button>
        <Button
          variant={subTab === 'roles' ? 'primary' : 'white'}
          onClick={() => setSubTab('roles')}
          leftIcon={<Icon as={Shield} size="sm" />}
        >
          Roles &amp; Permission Matrix
        </Button>
      </div>

      {subTab === 'users' && (
        <>
          <Surface elevation="sm" className="p-4 flex flex-wrap items-center justify-between gap-3 relative z-20">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
              <SearchInput
                value={userSearch}
                onChange={setUserSearch}
                placeholder="Search name, employee ID, or email..."
                className="w-full sm:w-[260px]"
              />
              <div className="w-full sm:w-[210px]">
                <SearchableSelect
                  options={siteOpts}
                  value={userSiteFilter}
                  onChange={setUserSiteFilter}
                  placeholder="All Sites"
                />
              </div>
            </div>

            <Button
              variant={showUserForm ? 'white' : 'primary'}
              onClick={() => {
                if (showUserForm) {
                  setShowUserForm(false);
                  setEditingUser(null);
                } else {
                  openCreateUser();
                }
              }}
              leftIcon={<Icon as={showUserForm ? X : Plus} size="sm" />}
            >
              {showUserForm ? 'Close Form' : 'Add User'}
            </Button>
          </Surface>

          {showUserForm && (
            <Surface elevation="md" className="p-5 sm:p-6 flex flex-col gap-4 relative z-20">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Heading as="h2" size="lg">
                    {editingUser ? `Edit User — ${editingUser.employee_code}` : 'Add New User'}
                  </Heading>
                  <Text size="sm" tone="muted">
                    {editingUser
                      ? 'Update profile, roles, account status, or set a new password.'
                      : 'Create an Employee, Permit Officer, HSE Manager, or Admin account.'}
                  </Text>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setShowUserForm(false);
                    setEditingUser(null);
                  }}
                >
                  <Icon as={X} size="sm" />
                </Button>
              </div>

              <form onSubmit={handleSaveUser} className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3.5 items-end">
                <FormField label="Employee ID" required>
                  <TextInput
                    value={userForm.employee_code}
                    onChange={(e) => setUserForm((p) => ({ ...p, employee_code: e.target.value }))}
                    placeholder="EMP-010"
                    required
                  />
                </FormField>
                <FormField label="Full Name" required>
                  <TextInput
                    value={userForm.full_name}
                    onChange={(e) => setUserForm((p) => ({ ...p, full_name: e.target.value }))}
                    required
                  />
                </FormField>
                <FormField label="Work Email" required>
                  <TextInput
                    type="email"
                    value={userForm.email}
                    onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
                    required
                  />
                </FormField>
                <FormField label="Phone">
                  <TextInput
                    value={userForm.phone}
                    onChange={(e) => setUserForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </FormField>
                <FormField label="Position Title">
                  <TextInput
                    value={userForm.position_title}
                    onChange={(e) => setUserForm((p) => ({ ...p, position_title: e.target.value }))}
                  />
                </FormField>
                <FormField label="Company Name">
                  <TextInput
                    value={userForm.company_name}
                    onChange={(e) => setUserForm((p) => ({ ...p, company_name: e.target.value }))}
                  />
                </FormField>
                <FormField
                  label={editingUser ? 'New Password (Optional)' : 'Initial Password'}
                  helper={editingUser ? 'Leave blank to keep current password.' : 'Minimum 6 characters.'}
                  required={!editingUser}
                >
                  <TextInput
                    type="password"
                    value={userForm.password}
                    onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                    required={!editingUser}
                  />
                </FormField>
                <FormField label="Access Roles" required>
                  <SearchableSelect
                    multiple
                    options={roleOpts}
                    value={userForm.role_ids}
                    onChange={(vals) => setUserForm((p) => ({ ...p, role_ids: vals }))}
                    placeholder="Select roles..."
                  />
                </FormField>
                <FormField label="Site">
                  <SearchableSelect
                    options={siteOpts}
                    value={userForm.site_id}
                    onChange={(v) => setUserForm((p) => ({ ...p, site_id: v }))}
                  />
                </FormField>
                <FormField label="Department">
                  <SearchableSelect
                    options={deptOpts}
                    value={userForm.department_id}
                    onChange={(v) => setUserForm((p) => ({ ...p, department_id: v }))}
                  />
                </FormField>

                {editingUser && (
                  <div className="md:col-span-3 lg:col-span-4 bg-canvas px-3.5 py-2.5">
                    <Switch
                      id="card-user-active-switch"
                      checked={userForm.is_active}
                      onChange={(val) => setUserForm((p) => ({ ...p, is_active: val }))}
                      label="Active Account"
                      description="Inactive users cannot sign in to MinePass."
                      className="w-full"
                    />
                  </div>
                )}

                <div className="md:col-span-3 lg:col-span-4 flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="white"
                    onClick={() => {
                      setShowUserForm(false);
                      setEditingUser(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={savingUser}
                    leftIcon={<Icon as={editingUser ? Save : Plus} size="sm" />}
                  >
                    {savingUser ? 'Saving...' : editingUser ? 'Save Changes' : 'Add User'}
                  </Button>
                </div>
              </form>
            </Surface>
          )}

          {passwordTarget && (
            <Surface elevation="md" className="p-5 sm:p-6 flex flex-col gap-4 relative z-20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon as={KeyRound} size="md" className="text-brand" />
                  <div>
                    <Heading as="h2" size="lg">
                      Change Password — {passwordTarget.full_name}
                    </Heading>
                    <Text size="sm" tone="muted">
                      {passwordTarget.employee_code} &bull; {passwordTarget.email}
                    </Text>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setPasswordTarget(null)}>
                  <Icon as={X} size="sm" />
                </Button>
              </div>

              <form onSubmit={handleChangePasswordSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <FormField label="New Password" helper="Minimum 6 characters." required>
                  <TextInput
                    type="password"
                    value={passwordForm.password}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, password: e.target.value }))}
                    required
                  />
                </FormField>
                <FormField label="Confirm New Password" helper="Re-enter the new password." required>
                  <TextInput
                    type="password"
                    value={passwordForm.confirm_password}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, confirm_password: e.target.value }))}
                    required
                  />
                </FormField>
                <div className="flex justify-end gap-2 pb-5">
                  <Button type="button" variant="white" onClick={() => setPasswordTarget(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={savingPassword}
                    leftIcon={<Icon as={KeyRound} size="sm" />}
                  >
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </Button>
                </div>
              </form>
            </Surface>
          )}

          <DataTable
            title={`Users & Staff (${usersQ.total})`}
            loading={usersQ.loading}
            data={usersQ.items}
            columns={[
              {
                key: 'employee_code',
                label: 'Employee ID / Name',
                render: (_, r) => (
                  <div>
                    <div className="font-bold text-ink">{r.full_name}</div>
                    <div className="text-[12px] text-ink-muted">
                      {r.employee_code} &bull; {r.email}
                    </div>
                  </div>
                ),
              },
              {
                key: 'roles',
                label: 'Roles',
                render: (roles) => (
                  <div className="flex flex-wrap gap-1">
                    {(roles || []).map((rl) => (
                      <Badge key={rl.id} variant="blue">
                        {rl.name}
                      </Badge>
                    ))}
                  </div>
                ),
              },
              { key: 'site_name', label: 'Site', render: (v) => v || '-' },
              { key: 'department_name', label: 'Department', render: (v) => v || '-' },
              {
                key: 'is_active',
                label: 'Status',
                render: (v) => <Badge variant={v ? 'blue' : 'muted'}>{v ? 'Active' : 'Inactive'}</Badge>,
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (_, r) => (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="white"
                      size="sm"
                      leftIcon={<Icon as={Pencil} size={13} />}
                      onClick={() => openEditUser(r)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="white"
                      size="sm"
                      leftIcon={<Icon as={KeyRound} size={13} />}
                      onClick={() => openChangePassword(r)}
                    >
                      Password
                    </Button>
                    <Button
                      variant={r.is_active ? 'white' : 'primary'}
                      size="icon"
                      onClick={() => handleToggleUserActive(r)}
                      title={r.is_active ? 'Deactivate' : 'Activate'}
                    >
                      <Icon as={r.is_active ? UserX : UserCheck} size="sm" />
                    </Button>
                  </div>
                ),
              },
            ]}
            footer={
              <Pagination
                page={usersQ.page}
                totalPages={usersQ.totalPages}
                total={usersQ.total}
                pageSize={usersQ.pageSize}
                onPageChange={usersQ.setPage}
              />
            }
          />
        </>
      )}

      {subTab === 'roles' && (
        <>
          <Surface elevation="sm" className="p-5 flex flex-col gap-4">
            <Heading as="h2" size="lg">Create Dynamic Role</Heading>
            <form onSubmit={handleCreateRole} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <FormField label="Role Code" required>
                <TextInput
                  value={roleForm.code}
                  onChange={(e) => setRoleForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="SECURITY_GATE"
                  required
                />
              </FormField>
              <FormField label="Role Name" required>
                <TextInput
                  value={roleForm.name}
                  onChange={(e) => setRoleForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Security Gate Checker"
                  required
                />
              </FormField>
              <FormField label="Description">
                <TextInput
                  value={roleForm.description}
                  onChange={(e) => setRoleForm((p) => ({ ...p, description: e.target.value }))}
                />
              </FormField>
              <Button type="submit" variant="primary" disabled={savingRole} leftIcon={<Icon as={Plus} size="sm" />}>
                Create Role
              </Button>
            </form>
          </Surface>

          <DataTable
            title={`Roles (${rolesQ.total})`}
            loading={rolesQ.loading}
            data={rolesQ.items}
            columns={[
              { key: 'code', label: 'Code', render: (v) => <span className="font-bold text-brand">{v}</span> },
              { key: 'name', label: 'Role Name' },
              { key: 'description', label: 'Description', render: (v) => v || '-' },
              {
                key: 'permissions',
                label: 'Permissions',
                render: (perms) => <Badge variant="sky">{(perms || []).length} permissions</Badge>,
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (_, r) => (
                  <Button variant="white" size="sm" onClick={() => openRolePerms(r)}>
                    Manage Permissions
                  </Button>
                ),
              },
            ]}
            footer={
              <Pagination
                page={rolesQ.page}
                totalPages={rolesQ.totalPages}
                total={rolesQ.total}
                pageSize={rolesQ.pageSize}
                onPageChange={rolesQ.setPage}
              />
            }
          />

          {selectedRole && (
            <Surface elevation="md" className="p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Heading as="h2" size="lg">
                    Permission Matrix — {selectedRole.name} ({selectedRole.code})
                  </Heading>
                  <Text size="sm" tone="muted">
                    Select permissions for this role (dynamic RBAC, zero hardcoding).
                  </Text>
                </div>
                <div className="flex gap-2">
                  <Button variant="white" onClick={() => setSelectedRole(null)}>
                    Close
                  </Button>
                  <Button variant="primary" onClick={saveRolePerms}>
                    Save Permissions
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {permissions.map((perm) => (
                  <label
                    key={perm.id}
                    className="bg-canvas p-3 flex items-start gap-2.5 cursor-pointer hover:bg-sky-tint"
                  >
                    <Checkbox
                      checked={rolePermIds.has(perm.id)}
                      onChange={() => togglePerm(perm.id)}
                    />
                    <div>
                      <div className="text-[12px] font-bold text-ink">{perm.code}</div>
                      <div className="text-[12px] text-ink-muted">{perm.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            </Surface>
          )}
        </>
      )}
    </div>
  );
}
