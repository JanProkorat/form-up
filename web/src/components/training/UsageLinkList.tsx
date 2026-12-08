import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';

/** One workout or session a prompt names. `isPublic` adds the Public badge. */
export interface UsageLink {
  id: string;
  name: string;
  to: string;
  isPublic?: boolean;
}

interface Props {
  /** The list's accessible name. */
  label: string;
  links: UsageLink[];
  /** Badge text for links with `isPublic`; no badge when left out. */
  publicLabel?: string;
  /** Shows `label` above the list too; a prompt with two lists needs it to tell them apart. */
  showLabel?: boolean;
}

/**
 * The workouts or sessions an owner prompt names. Each opens in a new tab, so the coach can look at them without losing
 * the prompt. Nothing renders for an empty list.
 */
export default function UsageLinkList({ label, links, publicLabel, showLabel = false }: Props) {
  if (links.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1">
      {showLabel && <p className="text-meta font-semibold text-muted-foreground">{label}</p>}
      <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto" aria-label={label}>
        {links.map((link) => (
          <li key={link.id} className="flex items-center gap-2">
            <Link
              to={link.to}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-1.5 text-body font-semibold text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="truncate">{link.name}</span>
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
            {publicLabel && link.isPublic && (
              <span className="shrink-0 rounded-md bg-tag-chip px-2 py-0.5 text-meta font-semibold text-tag-chip-foreground">
                {publicLabel}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
