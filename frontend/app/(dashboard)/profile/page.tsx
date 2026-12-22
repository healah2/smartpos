'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { Building2, Save, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import DashboardLayout from '@/components/layout/dashboard-layout';

const businessTypes = ['RETAIL', 'WHOLESALE', 'BOTH'] as const;
type BusinessType = (typeof businessTypes)[number];

function isBusinessType(value: string): value is BusinessType {
  return businessTypes.some((businessType) => businessType === value);
}

interface CompanyProfile {
  name: string;
  logoUrl: string | null;
  phone: string;
  address: string;
  email: string;
  taxRegistrationNumber: string;
  businessType: BusinessType;
}

type CompanyProfileForm = Omit<CompanyProfile, 'logoUrl'>;

const emptyProfile: CompanyProfileForm = {
  name: '',
  phone: '',
  address: '',
  email: '',
  taxRegistrationNumber: '',
  businessType: 'RETAIL',
};

export default function ProfilePage() {
  const { token } = useAuth();
  const [form, setForm] = useState<CompanyProfileForm>(emptyProfile);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;

    let isCurrent = true;
    const loadProfile = async () => {
      setIsLoading(true);
      setError('');

      try {
        const response = await fetch('/api/company-profile', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Unable to load the company profile.');
        }

        if (isCurrent && data.profile) {
          const profile = data.profile as CompanyProfile;
          setForm({
            name: profile.name,
            phone: profile.phone,
            address: profile.address,
            email: profile.email,
            taxRegistrationNumber: profile.taxRegistrationNumber,
            businessType: profile.businessType,
          });
          setLogoUrl(profile.logoUrl);
        }
      } catch (loadError) {
        if (isCurrent) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load the company profile.',
          );
        }
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };

    void loadProfile();
    return () => {
      isCurrent = false;
    };
  }, [token]);

  const updateField = <K extends keyof CompanyProfileForm>(
    key: K,
    value: CompanyProfileForm[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) {
      setError('Please sign in again to update the company profile.');
      return;
    }

    setIsSaving(true);
    setMessage('');
    setError('');

    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => formData.append(key, String(value)));
    if (logoFile) formData.append('logo', logoFile);

    try {
      const response = await fetch('/api/company-profile', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Unable to save the company profile.');
      }

      setLogoUrl(data.profile.logoUrl);
      setLogoFile(null);
      setMessage('Company profile saved.');
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Unable to save the company profile.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl p-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-blue-500/10 p-3 text-blue-300">
            <Building2 className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white">Company Profile</h1>
            <p className="mt-1 text-gray-400">
              Maintain the business details used across your POS.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-gray-300">
            Loading company profile...
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-xl border border-white/10 bg-white/5 p-6 sm:p-8"
          >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-white/5">
                {logoUrl ? (
                  <Image
                    src={logoUrl}
                    alt="Company logo"
                    width={96}
                    height={96}
                    unoptimized
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Building2 className="h-9 w-9 text-gray-500" />
                )}
              </div>
              <label className="flex cursor-pointer items-center gap-2 self-start rounded-lg border border-white/15 px-4 py-3 text-sm font-medium text-gray-200 transition hover:bg-white/10">
                <Upload className="h-4 w-4" />
                Upload company logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    setLogoFile(event.target.files?.[0] || null);
                    setMessage('');
                  }}
                />
              </label>
              <p className="text-xs text-gray-500">
                {logoFile
                  ? logoFile.name
                  : 'PNG, JPEG, or WebP; maximum 5 MB.'}
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="text-sm font-medium text-gray-200">
                Company name
                <input
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none transition placeholder:text-gray-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  placeholder="Company or business name"
                />
              </label>

              <label className="text-sm font-medium text-gray-200">
                Phone
                <input
                  required
                  maxLength={40}
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(event) => updateField('phone', event.target.value)}
                  className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none transition placeholder:text-gray-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  placeholder="Business phone number"
                />
              </label>

              <label className="text-sm font-medium text-gray-200 sm:col-span-2">
                Address
                <textarea
                  required
                  rows={3}
                  value={form.address}
                  onChange={(event) => updateField('address', event.target.value)}
                  className="mt-2 w-full resize-y rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none transition placeholder:text-gray-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  placeholder="Business address"
                />
              </label>

              <label className="text-sm font-medium text-gray-200">
                Email
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) => updateField('email', event.target.value)}
                  className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none transition placeholder:text-gray-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  placeholder="Business email"
                />
              </label>

              <label className="text-sm font-medium text-gray-200">
                Tax registration number
                <input
                  required
                  maxLength={100}
                  value={form.taxRegistrationNumber}
                  onChange={(event) =>
                    updateField('taxRegistrationNumber', event.target.value)
                  }
                  className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none transition placeholder:text-gray-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  placeholder="Tax registration number"
                />
              </label>


              <label className="text-sm font-medium text-gray-200">
                Type of business
                <select
                  required
                  value={form.businessType}
                  onChange={(event) => {
                    if (isBusinessType(event.target.value)) {
                      updateField('businessType', event.target.value);
                    }
                  }}
                  className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                >
                  <option value="RETAIL">Retail</option>
                  <option value="WHOLESALE">Wholesale</option>
                  <option value="BOTH">Both retail and wholesale</option>
                </select>
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            )}
            {message && (
              <p role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300">
                {message}
              </p>
            )}

            <div className="flex justify-end border-t border-white/10 pt-5">
              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {isSaving ? 'Saving...' : 'Save profile'}
              </button>
            </div>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
}
