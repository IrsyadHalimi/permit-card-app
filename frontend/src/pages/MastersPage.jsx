import { useState } from 'react';
import { Building2, MapPin, Plus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Button, Heading, Icon, Surface, TextInput } from '../components/atoms';
import { FormField, Pagination } from '../components/molecules';
import { DataTable } from '../components/organisms';
import { useToast } from '../context/ToastContext';
import { usePaginatedQuery } from '../hooks/usePaginatedQuery';
import { usePersistedState } from '../hooks/usePersistedState';

export function MastersPage() {
  const toast = useToast();
  const [subTab, setSubTab] = usePersistedState('masters_subtab', 'sites');

  const sitesQ = usePaginatedQuery('/masters/sites', { pageSize: 10, enabled: subTab === 'sites' });
  const deptsQ = usePaginatedQuery('/masters/departments', { pageSize: 10, enabled: subTab === 'departments' });

  const [siteForm, setSiteForm] = useState({ code: '', name: '', region: '' });
  const [deptForm, setDeptForm] = useState({ code: '', name: '' });
  const [saving, setSaving] = useState(false);

  const handleAddSite = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/sites', { method: 'POST', body: siteForm });
      setSiteForm({ code: '', name: '', region: '' });
      toast.success('Site added successfully.');
      sitesQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to add site.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDept = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/departments', { method: 'POST', body: deptForm });
      setDeptForm({ code: '', name: '' });
      toast.success('Department added successfully.');
      deptsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to add department.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <Button
          variant={subTab === 'sites' ? 'primary' : 'white'}
          onClick={() => setSubTab('sites')}
          leftIcon={<Icon as={MapPin} size="sm" />}
        >
          Operational Sites
        </Button>
        <Button
          variant={subTab === 'departments' ? 'primary' : 'white'}
          onClick={() => setSubTab('departments')}
          leftIcon={<Icon as={Building2} size="sm" />}
        >
          Departments
        </Button>
      </div>

      {subTab === 'sites' && (
        <>
          <Surface elevation="sm" className="p-5 flex flex-col gap-4">
            <Heading as="h2" size="lg">Add Operational Site</Heading>
            <form onSubmit={handleAddSite} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <FormField label="Site Code" required>
                <TextInput
                  value={siteForm.code}
                  onChange={(e) => setSiteForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="SITE-SMR"
                  required
                />
              </FormField>
              <FormField label="Site Name" required>
                <TextInput
                  value={siteForm.name}
                  onChange={(e) => setSiteForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Samarinda Operations"
                  required
                />
              </FormField>
              <FormField label="Region">
                <TextInput
                  value={siteForm.region}
                  onChange={(e) => setSiteForm((p) => ({ ...p, region: e.target.value }))}
                  placeholder="East Kalimantan"
                />
              </FormField>
              <Button type="submit" variant="primary" disabled={saving} leftIcon={<Icon as={Plus} size="sm" />}>
                Add Site
              </Button>
            </form>
          </Surface>

          <DataTable
            title={`Operational Sites (${sitesQ.total})`}
            loading={sitesQ.loading}
            data={sitesQ.items}
            columns={[
              { key: 'code', label: 'Code', render: (v) => <span className="font-bold text-brand">{v}</span> },
              { key: 'name', label: 'Site Name' },
              { key: 'region', label: 'Region', render: (v) => v || '-' },
            ]}
            footer={
              <Pagination
                page={sitesQ.page}
                totalPages={sitesQ.totalPages}
                total={sitesQ.total}
                pageSize={sitesQ.pageSize}
                onPageChange={sitesQ.setPage}
              />
            }
          />
        </>
      )}

      {subTab === 'departments' && (
        <>
          <Surface elevation="sm" className="p-5 flex flex-col gap-4">
            <Heading as="h2" size="lg">Add Department</Heading>
            <form onSubmit={handleAddDept} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <FormField label="Department Code" required>
                <TextInput
                  value={deptForm.code}
                  onChange={(e) => setDeptForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="SEC"
                  required
                />
              </FormField>
              <FormField label="Department Name" required>
                <TextInput
                  value={deptForm.name}
                  onChange={(e) => setDeptForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Site Security"
                  required
                />
              </FormField>
              <Button type="submit" variant="primary" disabled={saving} leftIcon={<Icon as={Plus} size="sm" />}>
                Add Department
              </Button>
            </form>
          </Surface>

          <DataTable
            title={`Departments (${deptsQ.total})`}
            loading={deptsQ.loading}
            data={deptsQ.items}
            columns={[
              { key: 'code', label: 'Code', render: (v) => <span className="font-bold text-brand">{v}</span> },
              { key: 'name', label: 'Department Name' },
            ]}
            footer={
              <Pagination
                page={deptsQ.page}
                totalPages={deptsQ.totalPages}
                total={deptsQ.total}
                pageSize={deptsQ.pageSize}
                onPageChange={deptsQ.setPage}
              />
            }
          />
        </>
      )}
    </div>
  );
}
