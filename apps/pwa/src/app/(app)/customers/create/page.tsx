'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface RepForm {
  name: string;
  email: string;
  phoneNumber: string;
  canSignTm: boolean;
  canReceiveTmEmail: boolean;
}

export default function CreateCustomerPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [customerNumber, setCustomerNumber] = useState('');
  const [address, setAddress] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [representatives, setRepresentatives] = useState<RepForm[]>([]);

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
    if (!name.trim()) newErrors.name = 'Name is required';
    if (!customerNumber.trim()) newErrors.customerNumber = 'Customer number is required';
    if (!address.trim()) newErrors.address = 'Address is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setSubmitting(true);

    try {
      const res = await apiPost<{ data: { id: number } }>('/api/customers', {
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
      });
      addToast('success', 'Customer created');
      router.push(`/customers/${res.data.id}`);
    } catch (error) {
      if (error instanceof ApiError) {
        addToast('error', error.body.error);
      } else {
        addToast('error', 'Failed to create customer');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">New Customer</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/customers')}>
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
                setErrors((p) => ({ ...p, name: '' }));
              }}
              error={errors.name}
              required
            />
            <Input
              label="Customer Number"
              value={customerNumber}
              onChange={(e) => {
                setCustomerNumber(e.target.value);
                setErrors((p) => ({ ...p, customerNumber: '' }));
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
                setErrors((p) => ({ ...p, address: '' }));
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
            <p className="text-sm text-text-secondary">No representatives added yet.</p>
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

        <div className="flex gap-3 pb-4">
          <Button variant="outline" className="flex-1" onClick={() => router.push('/customers')}>
            Cancel
          </Button>
          <Button className="flex-1" loading={submitting} onClick={handleSubmit}>
            Create Customer
          </Button>
        </div>
      </div>
    </div>
  );
}
