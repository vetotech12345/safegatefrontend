import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import type { FlatRef } from '../api/types';
import { Select } from './ui';

export function useFlatRefs() {
  return useQuery({ queryKey: ['society-flats'], queryFn: () => http.get<FlatRef[]>('/society/flats'), staleTime: 300_000 });
}

export function FlatPicker({ value, onChange, placeholder = 'Select a flat', label }:
  { value: string; onChange: (id: string) => void; placeholder?: string; label?: string }) {
  const flats = useFlatRefs();
  const options = (flats.data ?? []).slice().sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    .map((f) => ({ value: f.id, label: f.label }));
  return <Select value={value} onChange={(e) => onChange(e.target.value)} options={options} placeholder={flats.isLoading ? 'Loading flats…' : placeholder} aria-label={label} />;
}
