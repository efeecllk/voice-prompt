import { PROVIDERS, type Provider, type ProviderId } from '../../lib/providers';

interface ProviderSelectProps {
  label: string;
  value: ProviderId;
  options: Provider[];
  onChange: (provider: ProviderId) => void;
}

export default function ProviderSelect({ label, value, options, onChange }: ProviderSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(PROVIDERS[e.target.value as ProviderId].id)}
      className="h-7 max-w-[130px] flex-none rounded-lg bg-ink/[0.07] px-2 text-label font-medium"
    >
      {options.map(({ id, name }) => (
        <option key={id} value={id}>{name}</option>
      ))}
    </select>
  );
}
