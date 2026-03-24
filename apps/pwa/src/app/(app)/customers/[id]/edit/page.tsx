'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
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
  canSignTm: boolean;
  canReceiveTmEmail: boolean;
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
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [spectraRepIds, setSpectraRepIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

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
          canSignTm: r.canSignTm,
          canReceiveTmEmail: r.canReceiveTmEmail,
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
      { name: '', email: '', phoneNumber: '', canSignTm: false, canReceiveTmEmail: false },
    ]);
  }

  function updateRep(index: number, field: keyof RepForm, value: string | boolean) {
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

  async function handleSubmit() {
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
          canSignTm: rep.canSignTm,
          canReceiveTmEmail: rep.canReceiveTmEmail,
        })),
        spectraRepresentativeIds: spectraRepIds,
      });
      addToast('success', 'Customer updated');
      router.push(`/customers/${id}`);
    } catch {
      addToast('error', 'Failed to update customer');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Edit Customer</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push(`/customers/${id}`)}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Customer Info</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-3">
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
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Representatives</CardTitle>
              <Button variant="outline" size="sm" onClick={addRepresentative}>
                + Add Rep
              </Button>
            </div>
          </CardHeader>

          {representatives.length === 0 && (
            <p className="text-sm text-text-secondary">No representatives.</p>
          )}

          <div className="flex flex-col gap-4">
            {representatives.map((rep, index) => (
              <div key={index} className="rounded-lg border border-border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-medium text-text-primary">Rep {index + 1}</p>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-sm text-danger"
                    onClick={() => removeRep(index)}
                  >
                    Remove
                  </Button>
                </div>
                <div className="flex flex-col gap-3">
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
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-text-primary">
                      Can Sign T&amp;M
                    </label>
                    <div className="flex gap-2">
                      <Button
                        variant={rep.canSignTm ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => updateRep(index, 'canSignTm', true)}
                      >
                        Yes
                      </Button>
                      <Button
                        variant={!rep.canSignTm ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => updateRep(index, 'canSignTm', false)}
                      >
                        No
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-text-primary">
                      Can Receive T&amp;M Email
                    </label>
                    <div className="flex gap-2">
                      <Button
                        variant={rep.canReceiveTmEmail ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => updateRep(index, 'canReceiveTmEmail', true)}
                      >
                        Yes
                      </Button>
                      <Button
                        variant={!rep.canReceiveTmEmail ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => updateRep(index, 'canReceiveTmEmail', false)}
                      >
                        No
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Spectra Representatives</CardTitle>
          </CardHeader>
          <p className="text-xs text-text-secondary mb-3">
            Internal employees who will be auto-populated as T&amp;M email recipients for this
            customer&apos;s projects.
          </p>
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
                      variant="ghost"
                      size="sm"
                      className="text-sm text-danger"
                      onClick={() => setSpectraRepIds(spectraRepIds.filter((r) => r !== empId))}
                    >
                      Remove
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <div className="flex gap-3 pb-4">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => router.push(`/customers/${id}`)}
          >
            Cancel
          </Button>
          <Button className="flex-1" loading={submitting} onClick={handleSubmit}>
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
}
