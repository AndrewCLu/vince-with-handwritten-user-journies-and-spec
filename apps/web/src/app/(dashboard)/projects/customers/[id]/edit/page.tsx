'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Card, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import type {
  CustomerDetailResponse,
  EmployeeLookupItem,
  ApiSuccessResponse,
} from '@spectra/shared';

interface RepForm {
  id?: number;
  name: string;
  email: string;
  phoneNumber: string;
  canSignTm: string;
  canReceiveTmEmail: string;
}

export default function EditCustomerPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [customerNumber, setCustomerNumber] = useState('');
  const [address, setAddress] = useState('');
  const [representatives, setRepresentatives] = useState<RepForm[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [spectraRepIds, setSpectraRepIds] = useState<number[]>([]);

  const loadCustomer = useCallback(async () => {
    try {
      const [custRes, empRes] = await Promise.all([
        apiGet<ApiSuccessResponse<CustomerDetailResponse>>(`/api/customers/${id}`),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      ]);
      const c = custRes.data;
      setName(c.name);
      setCustomerNumber(c.customerNumber);
      setAddress(c.address);
      setRepresentatives(
        c.representatives.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          phoneNumber: r.phoneNumber ?? '',
          canSignTm: String(r.canSignTm),
          canReceiveTmEmail: String(r.canReceiveTmEmail),
        })),
      );
      setSpectraRepIds(c.spectraRepresentatives.map((sr) => sr.employeeId));
      setEmployees(empRes.data);
    } catch {
      addToast('error', 'Failed to load customer');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    loadCustomer();
  }, [loadCustomer]);

  function addRepresentative() {
    setRepresentatives((prev) => [
      ...prev,
      { name: '', email: '', phoneNumber: '', canSignTm: 'false', canReceiveTmEmail: 'false' },
    ]);
  }

  function updateRep(index: number, field: keyof RepForm, value: string) {
    setRepresentatives((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }

  function removeRep(index: number) {
    setRepresentatives((prev) => prev.filter((_, i) => i !== index));
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) newErrors.name = 'Company name is required';
    if (!customerNumber.trim()) newErrors.customerNumber = 'Customer number is required';
    if (!address.trim()) newErrors.address = 'Address is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);

    try {
      await apiPut(`/api/customers/${id}`, {
        name,
        customerNumber,
        address,
        representatives: representatives.map((rep) => ({
          name: rep.name,
          email: rep.email,
          phoneNumber: rep.phoneNumber.trim() || undefined,
          canSignTm: rep.canSignTm === 'true',
          canReceiveTmEmail: rep.canReceiveTmEmail === 'true',
        })),
        spectraRepresentativeIds: spectraRepIds,
      });
      addToast('success', 'Customer updated');
      router.push(`/projects/customers/${id}`);
    } catch {
      addToast('error', 'Failed to update customer');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <Button
        variant="ghost"
        onClick={() => router.push(`/projects/customers/${id}`)}
        className="mb-4"
      >
        &larr; Back to Customer
      </Button>
      <h1 className="mb-6 text-2xl font-bold text-text-primary">Edit Customer</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Card>
          <CardTitle>Customer Information</CardTitle>
          <div className="mt-4 grid grid-cols-1 gap-4">
            <Input
              label="Company Name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: '' }));
              }}
              error={errors.name}
              required
            />
            <Input
              label="Customer Number"
              value={customerNumber}
              onChange={(e) => {
                setCustomerNumber(e.target.value);
                setErrors((prev) => ({ ...prev, customerNumber: '' }));
              }}
              error={errors.customerNumber}
              placeholder="3-digit code"
              required
            />
            <Input
              label="Address"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setErrors((prev) => ({ ...prev, address: '' }));
              }}
              error={errors.address}
              required
            />
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Representatives</CardTitle>
            <Button type="button" variant="outline" size="sm" onClick={addRepresentative}>
              Add Representative
            </Button>
          </div>

          {representatives.length === 0 && (
            <p className="mt-4 text-sm text-text-secondary">No representatives.</p>
          )}

          {representatives.map((rep, index) => (
            <div key={index} className="mt-4 rounded-lg border border-border p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-medium text-text-primary">Representative {index + 1}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="px-0 py-0 text-sm text-danger hover:text-red-700"
                  onClick={() => removeRep(index)}
                >
                  Remove
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Name"
                  value={rep.name}
                  onChange={(e) => updateRep(index, 'name', e.target.value)}
                  required
                />
                <Input
                  label="Email"
                  type="email"
                  value={rep.email}
                  onChange={(e) => updateRep(index, 'email', e.target.value)}
                  required
                />
                <Input
                  label="Phone"
                  value={rep.phoneNumber}
                  onChange={(e) => updateRep(index, 'phoneNumber', e.target.value)}
                />
                <Select
                  label="Can Sign T&M"
                  value={rep.canSignTm}
                  onChange={(e) => updateRep(index, 'canSignTm', e.target.value)}
                  options={[
                    { value: 'false', label: 'No' },
                    { value: 'true', label: 'Yes' },
                  ]}
                />
                <Select
                  label="Can Receive T&M Email"
                  value={rep.canReceiveTmEmail}
                  onChange={(e) => updateRep(index, 'canReceiveTmEmail', e.target.value)}
                  options={[
                    { value: 'false', label: 'No' },
                    { value: 'true', label: 'Yes' },
                  ]}
                />
              </div>
            </div>
          ))}
        </Card>

        <Card>
          <CardTitle>Spectra Representatives</CardTitle>
          <p className="mt-1 text-sm text-text-secondary">
            Internal employees who will be auto-populated as T&amp;M email recipients for this
            customer&apos;s projects.
          </p>
          <div className="mt-4">
            <SearchableSelect
              value=""
              onChange={(val) => {
                const empId = parseInt(val);
                if (empId && !spectraRepIds.includes(empId)) {
                  setSpectraRepIds([...spectraRepIds, empId]);
                }
              }}
              options={employees
                .filter((e) => !spectraRepIds.includes(e.id))
                .map((e) => ({ value: String(e.id), label: getFullName(e) }))}
              placeholder="Select employee to add..."
            />
            {spectraRepIds.length > 0 && (
              <div className="mt-3 flex flex-col gap-2">
                {spectraRepIds.map((empId) => {
                  const emp = employees.find((e) => e.id === empId);
                  return (
                    <div
                      key={empId}
                      className="flex items-center justify-between rounded-lg border border-border p-3"
                    >
                      <p className="text-sm font-medium text-text-primary">
                        {emp?.name ?? `Employee #${empId}`}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-sm text-danger hover:text-red-700"
                        onClick={() => setSpectraRepIds(spectraRepIds.filter((r) => r !== empId))}
                      >
                        Remove
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <div className="flex items-center gap-3">
          <Button type="submit" loading={submitting}>
            Save Changes
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.push(`/projects/customers/${id}`)}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
