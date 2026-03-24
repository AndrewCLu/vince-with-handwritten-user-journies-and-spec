'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import SignaturePad from 'signature_pad';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageLoading } from '@/components/ui/loading';
import { formatDate } from '@/lib/utils';
import type { ApiSuccessResponse, TmSheetSignPageResponse } from '@spectra/shared';

export default function TmSignPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const sheetId = params.id as string;
  const token = searchParams.get('token') ?? '';

  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<TmSheetSignPageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [signerName, setSignerName] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);

  const fetchSheet = useCallback(async () => {
    if (!token) {
      setError('Invalid link. Token is missing.');
      setLoading(false);
      return;
    }

    try {
      const res = await apiGet<ApiSuccessResponse<TmSheetSignPageResponse>>(
        `/api/tm-sheets/${sheetId}/sign-page`,
        { token },
      );
      setSheet(res.data);
      setSignerName(res.data.customerRepresentativeName ?? '');
      setError(null);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'body' in err
          ? (err as { body?: { error?: string } }).body?.error
          : 'Failed to load T&M sheet';
      setError(typeof msg === 'string' ? msg : 'Invalid or expired link');
      setSheet(null);
    } finally {
      setLoading(false);
    }
  }, [sheetId, token]);

  useEffect(() => {
    fetchSheet();
  }, [fetchSheet]);

  useEffect(() => {
    if (sheet && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      const context = canvas.getContext('2d');
      if (context) context.scale(2, 2);
      const pad = new SignaturePad(canvas, { backgroundColor: 'rgb(255,255,255)' });
      padRef.current = pad;
      return () => {
        pad.off();
        padRef.current = null;
      };
    }
    return undefined;
  }, [sheet]);

  async function handleSubmit() {
    if (!sheet || !token || !padRef.current) return;
    if (!signerName.trim()) {
      setError('Please enter your name before submitting.');
      return;
    }
    if (padRef.current.isEmpty()) {
      setError('Please provide your signature before submitting.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiPost(`/api/tm-sheets/${sheetId}/signatures/customer-public`, {
        token,
        signatureData: padRef.current.toDataURL('image/png'),
        signerName: signerName.trim(),
      });
      setSubmitted(true);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'body' in err
          ? (err as { body?: { error?: string } }).body?.error
          : 'Failed to submit signature';
      setError(typeof msg === 'string' ? msg : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  if (error && !sheet) {
    return (
      <div className="mx-auto max-w-md p-6">
        <Card className="p-6">
          <h1 className="mb-2 text-lg font-semibold text-text-primary">Unable to load</h1>
          <p className="text-sm text-text-secondary">{error}</p>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-md p-6">
        <Card className="border-success bg-success/10 p-6">
          <h1 className="mb-2 text-center text-xl font-bold text-success">Thank you</h1>
          <p className="text-center text-sm text-text-secondary">
            Your signature has been submitted successfully. The signed T&M sheet will be emailed to
            the project team.
          </p>
        </Card>
      </div>
    );
  }

  if (!sheet) return null;

  return (
    <div className="mx-auto max-w-lg p-4">
      <h1 className="mb-4 text-xl font-bold text-text-primary">Sign T&M Tag #{sheet.tmNumber}</h1>

      <Card className="mb-4 p-4">
        <p className="text-xs font-medium text-text-secondary">Project</p>
        <p className="text-sm font-medium text-text-primary">
          {sheet.projectJobNumber} - {sheet.projectName}
        </p>
        <p className="text-xs text-text-secondary">{sheet.customerName}</p>
        {sheet.description && (
          <p className="mt-2 text-sm text-text-secondary">{sheet.description}</p>
        )}
      </Card>

      {sheet.employees.length > 0 && (
        <Card className="mb-4 p-4">
          <p className="mb-2 text-sm font-medium text-text-primary">Labor</p>
          {sheet.employees.map((e, i) => (
            <div
              key={i}
              className="flex justify-between border-b border-border py-1 text-sm last:border-0"
            >
              <span className="text-text-primary">{e.employeeName}</span>
              <span className="text-text-secondary">
                {formatDate(e.date)} — {e.straightTimeHours} ST / {e.overtimeHours} OT /{' '}
                {e.doubleTimeHours} DT
              </span>
            </div>
          ))}
        </Card>
      )}

      {sheet.equipment.length > 0 && (
        <Card className="mb-4 p-4">
          <p className="mb-2 text-sm font-medium text-text-primary">Equipment</p>
          {sheet.equipment.map((e, i) => (
            <div
              key={i}
              className="flex justify-between border-b border-border py-1 text-sm last:border-0"
            >
              <span className="text-text-primary">{e.equipment}</span>
              <span className="text-text-secondary">
                {e.quantity} {e.unitOfMeasure ?? ''}
              </span>
            </div>
          ))}
        </Card>
      )}

      {sheet.materials.length > 0 && (
        <Card className="mb-4 p-4">
          <p className="mb-2 text-sm font-medium text-text-primary">Materials</p>
          {sheet.materials.map((m, i) => (
            <div
              key={i}
              className="flex justify-between border-b border-border py-1 text-sm last:border-0"
            >
              <span className="text-text-primary">{m.material}</span>
              <span className="text-text-secondary">
                {m.quantity} {m.unitOfMeasure ?? ''}
              </span>
            </div>
          ))}
        </Card>
      )}

      {sheet.subcontractors.length > 0 && (
        <Card className="mb-4 p-4">
          <p className="mb-2 text-sm font-medium text-text-primary">Subcontractors</p>
          {sheet.subcontractors.map((s, i) => (
            <div
              key={i}
              className="flex justify-between border-b border-border py-1 text-sm last:border-0"
            >
              <span className="text-text-primary">{s.subcontractor}</span>
              <span className="text-text-secondary">{formatDate(s.date)}</span>
            </div>
          ))}
        </Card>
      )}

      {sheet.others && sheet.others.length > 0 && (
        <Card className="mb-4 p-4">
          <p className="mb-2 text-sm font-medium text-text-primary">Other</p>
          {sheet.others.map((o, i) => (
            <div key={i} className="border-b border-border py-1 text-sm last:border-0">
              <div className="flex justify-between">
                <span className="text-text-primary">{o.name}</span>
                <span className="text-text-secondary">{formatDate(o.date)}</span>
              </div>
              {o.description && <p className="text-xs text-text-secondary">{o.description}</p>}
            </div>
          ))}
        </Card>
      )}

      {sheet.pictureUrls.length > 0 && (
        <Card className="mb-4 p-4">
          <p className="mb-2 text-sm font-medium text-text-primary">Photos</p>
          <div className="flex flex-wrap gap-2">
            {sheet.pictureUrls.map((url, i) => (
              <img
                key={i}
                src={url}
                alt={`Photo ${i + 1}`}
                className="h-20 w-20 rounded border border-border object-cover"
              />
            ))}
          </div>
        </Card>
      )}

      <Card className="mb-4 p-4">
        <Input
          label="Your Name (Printed)"
          value={signerName}
          onChange={(e) => setSignerName(e.target.value)}
          placeholder="Enter your full name"
          className="mb-4"
        />
        <p className="mb-2 text-sm font-medium text-text-primary">Your Signature</p>
        <div className="rounded-lg border border-border bg-white">
          <canvas ref={canvasRef} className="h-40 w-full" style={{ touchAction: 'none' }} />
        </div>
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => padRef.current?.clear()}
            className="text-sm text-primary"
          >
            Clear
          </button>
        </div>
      </Card>

      {error && <p className="mb-4 text-sm text-danger">{error}</p>}

      <Button className="w-full" loading={submitting} onClick={handleSubmit}>
        Submit Signature
      </Button>
    </div>
  );
}
