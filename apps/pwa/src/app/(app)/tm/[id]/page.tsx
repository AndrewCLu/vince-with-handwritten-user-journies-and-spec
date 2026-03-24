'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import SignaturePad from 'signature_pad';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageLoading } from '@/components/ui/loading';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import type {
  ApiSuccessResponse,
  CustomerRepresentativeResponse,
  DownloadUrlResponse,
  EmployeeLookupItem,
  TmEmailPreviewResponse,
  TmSheetResponse,
} from '@spectra/shared';

interface EnrichedEmailRecipient {
  email: string;
  name: string | null;
  source: 'customer_rep' | 'project_recipient' | 'spectra_rep' | 'submitter' | 'manual';
  type: 'to' | 'cc';
}

type SignatureStep = 'employee' | 'customer' | 'complete';

function StepIndicator({ current }: { current: SignatureStep }) {
  const steps: SignatureStep[] = ['employee', 'customer', 'complete'];
  const currentIndex = steps.indexOf(current);
  return (
    <div className="flex items-center justify-center gap-2 py-3">
      {steps.map((s, i) => (
        <div
          key={s}
          className={`h-2.5 w-2.5 rounded-full ${i <= currentIndex ? 'bg-primary' : 'bg-border'}`}
        />
      ))}
    </div>
  );
}

function KeyFacts({ sheet }: { sheet: TmSheetResponse }) {
  const totalHours = sheet.employees.reduce(
    (sum, e) => sum + e.straightTimeHours + e.overtimeHours + e.doubleTimeHours,
    0,
  );
  const totalAmount = sheet.employees.reduce((sum, e) => sum + (e.amount ?? 0), 0);

  return (
    <Card padding="sm" className="mb-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <div>
          <span className="text-text-secondary">TM #</span>{' '}
          <span className="font-medium text-text-primary">{sheet.tmNumber}</span>
        </div>
        <div>
          <span className="text-text-secondary">Hours</span>{' '}
          <span className="font-medium text-text-primary">{totalHours}</span>
        </div>
        <div>
          <span className="text-text-secondary">Project</span>{' '}
          <span className="font-medium text-text-primary">{sheet.projectName}</span>
        </div>
        <div>
          <span className="text-text-secondary">Amount</span>{' '}
          <span className="font-medium text-text-primary">{formatCurrency(totalAmount)}</span>
        </div>
        <div className="col-span-2">
          <span className="text-text-secondary">Customer</span>{' '}
          <span className="font-medium text-text-primary">{sheet.customerName}</span>
        </div>
      </div>
    </Card>
  );
}

export default function TmSheetDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sheetId = params.id as string;
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<TmSheetResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [submittingEmployeeSignature, setSubmittingEmployeeSignature] = useState(false);
  const [submittingCustomerSignature, setSubmittingCustomerSignature] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [redistributingFinalCopy, setRedistributingFinalCopy] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [step, setStep] = useState<SignatureStep>('employee');

  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [employeeSignatureModalOpen, setEmployeeSignatureModalOpen] = useState(false);
  const [customerSignatureModalOpen, setCustomerSignatureModalOpen] = useState(false);
  const [newRecipientEmail, setNewRecipientEmail] = useState('');
  const [customerReps, setCustomerReps] = useState<CustomerRepresentativeResponse[]>([]);
  const [sendingSignatureEmail, setSendingSignatureEmail] = useState(false);
  const [signatureEmailSentTo, setSignatureEmailSentTo] = useState<string | null>(null);
  const [submittingWithoutCustomerSignature, setSubmittingWithoutCustomerSignature] =
    useState(false);
  const [selectedCustomerRepId, setSelectedCustomerRepId] = useState('');
  const [sendingRecipient, setSendingRecipient] = useState(false);
  const [addingNewRep, setAddingNewRep] = useState(false);
  const [newRepName, setNewRepName] = useState('');
  const [newRepEmail, setNewRepEmail] = useState('');
  const [newRepPhone, setNewRepPhone] = useState('');
  const [enrichedRecipients, setEnrichedRecipients] = useState<EnrichedEmailRecipient[]>([]);

  const employeeCanvasRef = useRef<HTMLCanvasElement>(null);
  const employeePadRef = useRef<SignaturePad | null>(null);
  const customerCanvasRef = useRef<HTMLCanvasElement>(null);
  const customerPadRef = useRef<SignaturePad | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [sheetRes, employeeRes] = await Promise.all([
        apiGet<ApiSuccessResponse<TmSheetResponse>>(`/api/tm-sheets/${sheetId}`),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      ]);
      const loadedSheet = sheetRes.data;

      if (loadedSheet.isDraft) {
        router.replace(`/tm/new?draftId=${loadedSheet.id}`);
        return;
      }

      setSheet(loadedSheet);
      setEmployees(employeeRes.data);
      setSelectedEmployeeId(
        loadedSheet.spectraSignerEmployeeId ? String(loadedSheet.spectraSignerEmployeeId) : '',
      );

      if (loadedSheet.status === 'COMPLETE') {
        setStep('complete');
      } else if (!loadedSheet.spectraSignatureUrl && !loadedSheet.spectraSignatureSkipped) {
        setStep('employee');
      } else {
        setStep('customer');
      }
      setSignatureEmailSentTo(loadedSheet.signatureRequestSentTo ?? null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load T&M sheet';
      addToast('error', message);
      router.push('/tm');
    } finally {
      setLoading(false);
    }
  }, [addToast, router, sheetId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!sheet?.customerId) {
      setCustomerReps([]);
      return;
    }
    apiGet<ApiSuccessResponse<CustomerRepresentativeResponse[]>>(
      `/api/customers/${sheet.customerId}/representatives`,
    )
      .then((res) => setCustomerReps(res.data))
      .catch(() => setCustomerReps([]));
  }, [sheet?.customerId]);

  // Enrich email recipients with source information from email preview
  useEffect(() => {
    if (!sheet) {
      setEnrichedRecipients([]);
      return;
    }
    const enrich = async () => {
      const previewMap: Record<string, { name: string | null; source: string }> = {};
      try {
        const previewRes = await apiGet<ApiSuccessResponse<TmEmailPreviewResponse>>(
          `/api/tm-sheets/email-preview/${sheet.projectId}`,
        );
        for (const r of previewRes.data.recipients) {
          previewMap[r.email.toLowerCase()] = { name: r.name, source: r.source };
        }
      } catch {
        // If preview fails, recipients will show as manual
      }
      const enriched: EnrichedEmailRecipient[] = [
        ...(sheet.emailRecipients ?? []).map((email) => {
          const preview = previewMap[email.toLowerCase()];
          return {
            email,
            name: preview?.name ?? null,
            source: (preview?.source as EnrichedEmailRecipient['source']) ?? 'manual',
            type: 'to' as const,
          };
        }),
        ...(sheet.emailCcRecipients ?? []).map((email) => {
          const preview = previewMap[email.toLowerCase()];
          return {
            email,
            name: preview?.name ?? null,
            source: (preview?.source as EnrichedEmailRecipient['source']) ?? 'manual',
            type: 'cc' as const,
          };
        }),
      ];
      setEnrichedRecipients(enriched);
    };
    enrich();
  }, [sheet?.projectId, sheet?.emailRecipients, sheet?.emailCcRecipients]);

  useEffect(() => {
    if (!sheet || sheet.pictureUrls.length === 0) return;
    const resolve = async () => {
      const urls: Record<string, string> = {};
      await Promise.all(
        sheet.pictureUrls.map(async (key) => {
          try {
            const res = await apiPost<ApiSuccessResponse<DownloadUrlResponse>>(
              '/api/storage/download-url',
              { key },
            );
            urls[key] = res.data.downloadUrl;
          } catch {
            // skip — will fall back to text display
          }
        }),
      );
      setPhotoUrls(urls);
    };
    resolve();
  }, [sheet?.pictureUrls]);

  useEffect(() => {
    if (employeeSignatureModalOpen && employeeCanvasRef.current) {
      const canvas = employeeCanvasRef.current;
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      const context = canvas.getContext('2d');
      if (context) context.scale(2, 2);
      const pad = new SignaturePad(canvas, { backgroundColor: 'rgb(255,255,255)' });
      employeePadRef.current = pad;
      return () => {
        pad.off();
        employeePadRef.current = null;
      };
    }
    return undefined;
  }, [employeeSignatureModalOpen]);

  useEffect(() => {
    if (customerSignatureModalOpen && customerCanvasRef.current) {
      const canvas = customerCanvasRef.current;
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      const context = canvas.getContext('2d');
      if (context) context.scale(2, 2);
      const pad = new SignaturePad(canvas, { backgroundColor: 'rgb(255,255,255)' });
      customerPadRef.current = pad;
      return () => {
        pad.off();
        customerPadRef.current = null;
      };
    }
    return undefined;
  }, [customerSignatureModalOpen]);

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        value: String(employee.id),
        label: `${getFullName(employee)} (${employee.employeeNumber})`,
      })),
    [employees],
  );

  async function openAttachment(fileKey: string) {
    try {
      const response = await apiPost<ApiSuccessResponse<DownloadUrlResponse>>(
        '/api/storage/download-url',
        { key: fileKey },
      );
      window.open(response.data.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch {
      window.open(fileKey, '_blank', 'noopener,noreferrer');
    }
  }

  function handleViewPdf() {
    if (!sheet) return;
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
    window.open(`${API_URL}/api/tm-sheets/${sheet.id}/pdf`, '_blank');
  }

  async function handleDownloadPdf() {
    if (!sheet) return;
    setDownloadingPdf(true);
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/tm-sheets/${sheet.id}/pdf`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to download PDF');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `TM-Tag-${sheet.tmNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to download PDF');
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleEmployeeSignatureDone() {
    if (!sheet) return;
    if (!selectedEmployeeId) {
      addToast('error', 'Select the Spectra signer first');
      return;
    }
    if (!employeePadRef.current || employeePadRef.current.isEmpty()) {
      addToast('error', 'Employee signature is required');
      return;
    }

    setSubmittingEmployeeSignature(true);
    try {
      await apiPost(`/api/tm-sheets/${sheet.id}/signatures/employee`, {
        employeeId: Number.parseInt(selectedEmployeeId, 10),
        signatureData: employeePadRef.current.toDataURL('image/png'),
      });
      setEmployeeSignatureModalOpen(false);
      addToast('success', 'Employee signature captured');
      await fetchData();
      setStep('customer');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to capture employee signature';
      addToast('error', message);
    } finally {
      setSubmittingEmployeeSignature(false);
    }
  }

  async function handleCustomerSignatureDone() {
    if (!sheet) return;
    if (!customerPadRef.current || customerPadRef.current.isEmpty()) {
      addToast('error', 'Customer signature is required');
      return;
    }

    const selectedRep = customerReps.find((r) => String(r.id) === selectedCustomerRepId);
    const signerName = addingNewRep
      ? newRepName || undefined
      : (selectedRep?.name ?? sheet.customerRepresentativeName ?? undefined);

    setSubmittingCustomerSignature(true);
    try {
      await apiPost(`/api/tm-sheets/${sheet.id}/signatures/customer`, {
        signatureData: customerPadRef.current.toDataURL('image/png'),
        signerName,
        customerRepresentativeId:
          !addingNewRep && selectedCustomerRepId
            ? Number.parseInt(selectedCustomerRepId, 10)
            : undefined,
        customerRepresentativeEmail: addingNewRep && newRepEmail ? newRepEmail : undefined,
        customerRepresentativePhoneNumber: addingNewRep && newRepPhone ? newRepPhone : undefined,
      });
      setCustomerSignatureModalOpen(false);
      addToast('success', 'T&M SHEET COMPLETE');
      await fetchData();
      setStep('complete');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to capture customer signature';
      addToast('error', message);
    } finally {
      setSubmittingCustomerSignature(false);
    }
  }

  async function handleRedistributeFinalCopy(additionalRecipients: string[] = []) {
    if (!sheet) return;
    setRedistributingFinalCopy(true);
    try {
      await apiPost(`/api/tm-sheets/${sheet.id}/redistribute-final-copy`, {
        additionalRecipients,
      });
      addToast('success', 'Final signed copy redistributed');
      await fetchData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to redistribute final copy';
      addToast('error', message);
    } finally {
      setRedistributingFinalCopy(false);
    }
  }

  async function handleAddAndSendRecipient() {
    const email = newRecipientEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) return;
    if (!sheet) return;
    setSendingRecipient(true);
    try {
      await apiPost(`/api/tm-sheets/${sheet.id}/redistribute-final-copy`, {
        additionalRecipients: [email],
      });
      addToast('success', `Final copy sent to ${email}`);
      setNewRecipientEmail('');
      await fetchData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to send';
      addToast('error', message);
    } finally {
      setSendingRecipient(false);
    }
  }

  if (loading) return <PageLoading />;
  if (!sheet) return null;

  return (
    <div>
      <StepIndicator current={step} />

      {/* ── Step 1: Employee Signature ── */}
      {step === 'employee' && (
        <>
          <h1 className="mb-3 text-center text-lg font-bold text-text-primary">
            Employee Signature
          </h1>
          <KeyFacts sheet={sheet} />

          {sheet.spectraSignatureUrl ? (
            /* Signature already captured — show it with options to proceed or re-capture */
            <>
              <Card className="flex flex-col gap-4">
                <div className="rounded border border-border p-2">
                  <p className="mb-1 text-xs text-text-secondary">
                    Signed by {sheet.spectraSignerName ?? 'Employee'}
                  </p>
                  <img
                    src={sheet.spectraSignatureUrl}
                    alt="Employee signature"
                    className="h-20 w-full object-contain"
                  />
                </div>
                <SearchableSelect
                  label="Change Signer"
                  value={selectedEmployeeId}
                  onChange={setSelectedEmployeeId}
                  options={employeeOptions}
                  placeholder="Search employee..."
                />
              </Card>

              <div className="mt-4 flex flex-col gap-3">
                <Button className="w-full" onClick={() => setStep('customer')}>
                  Continue to Customer Signature
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-primary"
                  onClick={() => setEmployeeSignatureModalOpen(true)}
                >
                  Re-capture Signature
                </Button>
              </div>
            </>
          ) : (
            /* No signature yet — capture or skip */
            <>
              <Card>
                <SearchableSelect
                  label="Select Spectra Signer"
                  value={selectedEmployeeId}
                  onChange={setSelectedEmployeeId}
                  options={employeeOptions}
                  placeholder="Search employee..."
                />
              </Card>

              <div className="mt-4 flex flex-col items-center gap-3">
                <Button className="w-full" onClick={() => setEmployeeSignatureModalOpen(true)}>
                  Capture Signature
                </Button>
                <button
                  type="button"
                  className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
                  onClick={async () => {
                    try {
                      await apiPost(`/api/tm-sheets/${sheet.id}/signatures/skip-employee`);
                      addToast('success', 'Employee signature skipped');
                      await fetchData();
                      setStep('customer');
                    } catch (err) {
                      addToast('error', err instanceof Error ? err.message : 'Failed to skip');
                    }
                  }}
                >
                  Skip Employee Signature
                </button>
              </div>
            </>
          )}

          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
              onClick={async () => {
                try {
                  await apiPost(`/api/tm-sheets/${sheet.id}/unfinalize`);
                  router.push(`/tm/new?draftId=${sheet.id}`);
                } catch (err) {
                  addToast('error', err instanceof Error ? err.message : 'Failed to edit');
                }
              }}
            >
              Edit T&M Sheet
            </button>
            <span className="text-text-secondary/30">|</span>
            <button
              type="button"
              className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
              onClick={() => router.push('/tm')}
            >
              Save & Exit
            </button>
          </div>
        </>
      )}

      {/* ── Step 2: Customer Signature ── */}
      {step === 'customer' && (
        <>
          <div className="mb-3 flex items-center">
            <Button variant="ghost" size="sm" onClick={() => setStep('employee')}>
              &larr; Back
            </Button>
            <h1 className="flex-1 text-center text-lg font-bold text-text-primary">
              Customer Signature
            </h1>
            <div className="w-16" />
          </div>
          <KeyFacts sheet={sheet} />

          {signatureEmailSentTo ? (
            /* State B: Email sent, waiting */
            <>
              <Card>
                <div className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
                  Signature request sent to {signatureEmailSentTo}
                </div>
              </Card>

              <div className="mt-4 flex flex-col items-center gap-3">
                <div className="flex w-full gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    loading={sendingSignatureEmail}
                    onClick={async () => {
                      setSendingSignatureEmail(true);
                      try {
                        await apiPost(`/api/tm-sheets/${sheet.id}/redistribute-signature`);
                        addToast('success', 'Signature request re-sent');
                      } catch (err) {
                        addToast('error', err instanceof Error ? err.message : 'Failed to resend');
                      } finally {
                        setSendingSignatureEmail(false);
                      }
                    }}
                  >
                    Resend Email
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setSignatureEmailSentTo(null);
                    }}
                  >
                    Sign in App
                  </Button>
                </div>
                <button
                  type="button"
                  className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
                  disabled={submittingWithoutCustomerSignature}
                  onClick={async () => {
                    setSubmittingWithoutCustomerSignature(true);
                    try {
                      await apiPost(`/api/tm-sheets/${sheet.id}/signatures/skip-customer`);
                      addToast('success', 'T&M sheet completed without customer signature');
                      await fetchData();
                      setStep('complete');
                    } catch (err) {
                      addToast('error', err instanceof Error ? err.message : 'Failed');
                    } finally {
                      setSubmittingWithoutCustomerSignature(false);
                    }
                  }}
                >
                  {submittingWithoutCustomerSignature ? 'Skipping...' : 'Skip Customer Signature'}
                </button>
              </div>
            </>
          ) : (
            /* State A: No email sent — show 3 options */
            <>
              <Card className="flex flex-col gap-3">
                {addingNewRep ? (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-text-primary">New Representative</p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAddingNewRep(false);
                          setNewRepName('');
                          setNewRepEmail('');
                          setNewRepPhone('');
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                    <Input
                      label="Name"
                      value={newRepName}
                      onChange={(e) => setNewRepName(e.target.value)}
                      placeholder="Full name"
                    />
                    <Input
                      label="Email"
                      type="email"
                      value={newRepEmail}
                      onChange={(e) => setNewRepEmail(e.target.value)}
                      placeholder="email@example.com"
                    />
                    <Input
                      label="Phone"
                      type="tel"
                      value={newRepPhone}
                      onChange={(e) => setNewRepPhone(e.target.value)}
                      placeholder="(555) 555-5555"
                    />
                  </>
                ) : (
                  <>
                    <SearchableSelect
                      label="Select Customer Representative"
                      value={selectedCustomerRepId}
                      onChange={setSelectedCustomerRepId}
                      options={customerReps
                        .filter((r) => r.canSignTm)
                        .map((r) => ({ value: String(r.id), label: `${r.name} (${r.email})` }))}
                      placeholder="Search representative..."
                    />
                    <button
                      type="button"
                      className="text-sm text-primary underline decoration-primary/30 underline-offset-2"
                      onClick={() => {
                        setSelectedCustomerRepId('');
                        setAddingNewRep(true);
                      }}
                    >
                      + Add New
                    </button>
                  </>
                )}
              </Card>

              <div className="mt-4 flex flex-col items-center gap-3">
                <div className="flex w-full gap-3">
                  <Button
                    className="flex-1"
                    disabled={addingNewRep ? !newRepName.trim() : !selectedCustomerRepId}
                    onClick={() => {
                      if (!addingNewRep && !selectedCustomerRepId) {
                        addToast('error', 'Select a customer representative first');
                        return;
                      }
                      if (addingNewRep && !newRepName.trim()) {
                        addToast('error', 'Enter the representative name');
                        return;
                      }
                      setCustomerSignatureModalOpen(true);
                    }}
                  >
                    Sign in App
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={
                      addingNewRep
                        ? !newRepName.trim() || !newRepEmail.trim()
                        : !selectedCustomerRepId
                    }
                    loading={sendingSignatureEmail}
                    onClick={async () => {
                      if (!addingNewRep && !selectedCustomerRepId) {
                        addToast('error', 'Select a customer representative first');
                        return;
                      }
                      if (addingNewRep && (!newRepName.trim() || !newRepEmail.trim())) {
                        addToast('error', 'Enter the representative name and email');
                        return;
                      }
                      setSendingSignatureEmail(true);
                      try {
                        const res = await apiPost<ApiSuccessResponse<{ sentTo: string }>>(
                          `/api/tm-sheets/${sheet.id}/send-signature-request`,
                          addingNewRep
                            ? { email: newRepEmail.trim(), name: newRepName.trim() }
                            : {
                                customerRepresentativeId: Number.parseInt(
                                  selectedCustomerRepId,
                                  10,
                                ),
                              },
                        );
                        setSignatureEmailSentTo(res.data.sentTo);
                        addToast('success', 'Signature request email sent');
                      } catch (err) {
                        addToast('error', err instanceof Error ? err.message : 'Failed to send');
                      } finally {
                        setSendingSignatureEmail(false);
                      }
                    }}
                  >
                    Email Signature
                  </Button>
                </div>
                <button
                  type="button"
                  className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
                  disabled={submittingWithoutCustomerSignature}
                  onClick={async () => {
                    setSubmittingWithoutCustomerSignature(true);
                    try {
                      await apiPost(`/api/tm-sheets/${sheet.id}/signatures/skip-customer`);
                      addToast('success', 'T&M sheet completed without customer signature');
                      await fetchData();
                      setStep('complete');
                    } catch (err) {
                      addToast('error', err instanceof Error ? err.message : 'Failed');
                    } finally {
                      setSubmittingWithoutCustomerSignature(false);
                    }
                  }}
                >
                  {submittingWithoutCustomerSignature ? 'Skipping...' : 'Skip Customer Signature'}
                </button>
              </div>
            </>
          )}

          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
              onClick={async () => {
                try {
                  await apiPost(`/api/tm-sheets/${sheet.id}/unfinalize`);
                  router.push(`/tm/new?draftId=${sheet.id}`);
                } catch (err) {
                  addToast('error', err instanceof Error ? err.message : 'Failed to edit');
                }
              }}
            >
              Edit T&M Sheet
            </button>
            <span className="text-text-secondary/30">|</span>
            <button
              type="button"
              className="text-sm text-text-secondary underline decoration-text-secondary/30 underline-offset-2"
              onClick={() => router.push('/tm')}
            >
              Save & Exit
            </button>
          </div>
        </>
      )}

      {/* ── Step 3: Complete ── */}
      {step === 'complete' && (
        <>
          <Card className="mb-3 border-success bg-success/10">
            <p className="text-center text-xl font-bold text-success">T&M SHEET COMPLETE</p>
          </Card>

          {/* Summary */}
          <div className="flex flex-col gap-3">
            <Card padding="sm">
              <p className="text-sm text-text-secondary">Project</p>
              <p className="text-sm font-medium text-text-primary">{sheet.projectName}</p>
              {sheet.description && (
                <p className="mt-1 text-xs text-text-secondary">{sheet.description}</p>
              )}
            </Card>

            <Card padding="sm">
              <p className="mb-2 text-sm font-medium text-text-primary">
                Labor ({sheet.employees.length})
              </p>
              {sheet.employees.map((entry, index) => (
                <div
                  key={index}
                  className="grid grid-cols-2 gap-2 border-b border-border py-1 text-sm last:border-0"
                >
                  <span className="text-text-primary">{entry.employeeName}</span>
                  <span className="text-right text-text-secondary">{formatDate(entry.date)}</span>
                  <span className="text-xs text-text-secondary">
                    ST {entry.straightTimeHours} / OT {entry.overtimeHours} / DT{' '}
                    {entry.doubleTimeHours}
                  </span>
                  <span className="text-right text-xs text-text-secondary">
                    Rate {entry.rate != null ? `$${entry.rate.toFixed(2)}` : '-'} | Amount{' '}
                    {entry.amount != null ? `$${entry.amount.toFixed(2)}` : '-'}
                  </span>
                </div>
              ))}
            </Card>

            {sheet.equipment.length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">
                  Equipment ({sheet.equipment.length})
                </p>
                {sheet.equipment.map((entry, index) => (
                  <div
                    key={index}
                    className="flex justify-between border-b border-border py-1 text-sm last:border-0"
                  >
                    <span className="text-text-primary">{entry.equipment}</span>
                    <span className="text-text-secondary">
                      {entry.quantity} {entry.unitOfMeasure ?? ''}
                    </span>
                  </div>
                ))}
              </Card>
            )}

            {sheet.materials.length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">
                  Materials ({sheet.materials.length})
                </p>
                {sheet.materials.map((entry, index) => (
                  <div
                    key={index}
                    className="flex justify-between border-b border-border py-1 text-sm last:border-0"
                  >
                    <span className="text-text-primary">{entry.material}</span>
                    <span className="text-text-secondary">
                      {entry.quantity} {entry.unitOfMeasure ?? ''}
                    </span>
                  </div>
                ))}
              </Card>
            )}

            {sheet.subcontractors.length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">
                  Subcontractors ({sheet.subcontractors.length})
                </p>
                {sheet.subcontractors.map((entry, index) => (
                  <div
                    key={index}
                    className="flex justify-between border-b border-border py-1 text-sm last:border-0"
                  >
                    <span className="text-text-primary">{entry.subcontractor}</span>
                    <span className="text-text-secondary">{entry.hours ?? 0} hrs</span>
                  </div>
                ))}
              </Card>
            )}

            {sheet.others && sheet.others.length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">
                  Other ({sheet.others.length})
                </p>
                {sheet.others.map((entry, index) => (
                  <div key={index} className="border-b border-border py-1 text-sm last:border-0">
                    <div className="flex justify-between">
                      <span className="text-text-primary">{entry.name}</span>
                      <span className="text-text-secondary">
                        {entry.total != null ? formatCurrency(entry.total) : '-'}
                      </span>
                    </div>
                    {entry.description && (
                      <p className="text-xs text-text-secondary">{entry.description}</p>
                    )}
                    <div className="flex gap-2 text-xs text-text-secondary">
                      <span>{formatDate(entry.date)}</span>
                      <span>
                        {entry.quantity} {entry.unitOfMeasure ?? ''}
                      </span>
                    </div>
                  </div>
                ))}
              </Card>
            )}

            {sheet.pictureUrls.length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">
                  Photos / Documents ({sheet.pictureUrls.length})
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {sheet.pictureUrls.map((fileKey) => (
                    <button
                      key={fileKey}
                      type="button"
                      onClick={() => openAttachment(fileKey)}
                      className="overflow-hidden rounded border border-border"
                    >
                      {photoUrls[fileKey] ? (
                        <img
                          src={photoUrls[fileKey]}
                          alt={fileKey.split('/').pop() ?? 'Photo'}
                          className="h-24 w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-24 items-center justify-center bg-surface-secondary p-2 text-xs text-text-secondary">
                          {fileKey.split('/').pop() ?? fileKey}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </Card>
            )}

            <Card padding="sm">
              <p className="mb-2 text-sm font-medium text-text-primary">Signatures</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border border-border p-2">
                  <p className="mb-1 text-xs text-text-secondary">Spectra Signature</p>
                  {sheet.spectraSignatureUrl ? (
                    <img
                      src={sheet.spectraSignatureUrl}
                      alt="Spectra signature"
                      className="h-20 w-full rounded border border-border object-contain"
                    />
                  ) : sheet.spectraSignatureSkipped ? (
                    <p className="text-xs text-text-secondary">Skipped</p>
                  ) : (
                    <p className="text-xs text-text-secondary">Pending</p>
                  )}
                </div>
                <div className="rounded border border-border p-2">
                  <p className="mb-1 text-xs text-text-secondary">Customer Signature</p>
                  {sheet.signatureUrl ? (
                    <img
                      src={sheet.signatureUrl}
                      alt="Customer signature"
                      className="h-20 w-full rounded border border-border object-contain"
                    />
                  ) : sheet.customerSignatureSkipped ? (
                    <p className="text-xs text-text-secondary">Skipped</p>
                  ) : (
                    <p className="text-xs text-text-secondary">Pending</p>
                  )}
                </div>
              </div>
            </Card>

            {/* Action buttons */}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={handleViewPdf}>
                View PDF
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                loading={downloadingPdf}
                onClick={handleDownloadPdf}
              >
                Download PDF
              </Button>
            </div>

            <Button
              variant="outline"
              className="w-full"
              loading={redistributingFinalCopy}
              onClick={() => handleRedistributeFinalCopy()}
            >
              Resend to All Recipients
            </Button>

            {/* Recipients */}
            {enrichedRecipients.filter((r) => r.type === 'to').length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">To Recipients</p>
                <div className="flex flex-wrap gap-1.5">
                  {enrichedRecipients
                    .filter((r) => r.type === 'to')
                    .map((r) => (
                      <span
                        key={r.email}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                          r.source === 'customer_rep'
                            ? 'bg-blue-100 text-blue-700'
                            : r.source === 'spectra_rep'
                              ? 'bg-indigo-100 text-indigo-700'
                              : r.source === 'project_recipient'
                                ? 'bg-green-100 text-green-700'
                                : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {r.source !== 'manual' && (
                          <span className="mr-0.5 font-medium">
                            {r.source === 'customer_rep'
                              ? 'Customer'
                              : r.source === 'spectra_rep'
                                ? 'Spectra'
                                : 'Project'}
                            :
                          </span>
                        )}
                        {r.name ? `${r.name} <${r.email}>` : r.email}
                      </span>
                    ))}
                </div>
              </Card>
            )}
            {enrichedRecipients.filter((r) => r.type === 'cc').length > 0 && (
              <Card padding="sm">
                <p className="mb-2 text-sm font-medium text-text-primary">CC Recipients</p>
                <div className="flex flex-wrap gap-1.5">
                  {enrichedRecipients
                    .filter((r) => r.type === 'cc')
                    .map((r) => (
                      <span
                        key={r.email}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                          r.source === 'customer_rep'
                            ? 'bg-blue-100 text-blue-700'
                            : r.source === 'spectra_rep'
                              ? 'bg-indigo-100 text-indigo-700'
                              : r.source === 'project_recipient'
                                ? 'bg-green-100 text-green-700'
                                : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {r.source !== 'manual' && (
                          <span className="mr-0.5 font-medium">
                            {r.source === 'customer_rep'
                              ? 'Customer'
                              : r.source === 'spectra_rep'
                                ? 'Spectra'
                                : 'Project'}
                            :
                          </span>
                        )}
                        {r.name ? `${r.name} <${r.email}>` : r.email}
                      </span>
                    ))}
                </div>
              </Card>
            )}

            <Card padding="sm">
              <p className="mb-2 text-sm font-medium text-text-primary">
                Send to additional recipient
              </p>
              <div className="flex gap-2">
                <Input
                  type="email"
                  value={newRecipientEmail}
                  onChange={(event) => setNewRecipientEmail(event.target.value)}
                  placeholder="name@example.com"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleAddAndSendRecipient();
                    }
                  }}
                />
                <Button
                  variant="outline"
                  loading={sendingRecipient}
                  onClick={handleAddAndSendRecipient}
                >
                  Send
                </Button>
              </div>
            </Card>

            <Button variant="ghost" className="w-full" onClick={() => router.push('/tm')}>
              Back to T&M List
            </Button>
          </div>
        </>
      )}

      {/* ── Modals ── */}
      {employeeSignatureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
          <div className="w-full rounded-t-xl bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold">Employee Signature</h3>
              <button
                type="button"
                onClick={() => employeePadRef.current?.clear()}
                className="min-h-[44px] text-sm text-primary"
              >
                Clear
              </button>
            </div>
            <div className="rounded-lg border border-border bg-white">
              <canvas
                ref={employeeCanvasRef}
                className="h-40 w-full"
                style={{ touchAction: 'none' }}
              />
            </div>
            <div className="mt-3 flex gap-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setEmployeeSignatureModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                loading={submittingEmployeeSignature}
                onClick={handleEmployeeSignatureDone}
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {customerSignatureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
          <div className="w-full rounded-t-xl bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold">Customer Signature</h3>
              <button
                type="button"
                onClick={() => customerPadRef.current?.clear()}
                className="min-h-[44px] text-sm text-primary"
              >
                Clear
              </button>
            </div>
            <div className="rounded-lg border border-border bg-white">
              <canvas
                ref={customerCanvasRef}
                className="h-40 w-full"
                style={{ touchAction: 'none' }}
              />
            </div>
            <div className="mt-3 flex gap-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setCustomerSignatureModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                loading={submittingCustomerSignature}
                onClick={handleCustomerSignatureDone}
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
