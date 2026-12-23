import type { ReactNode } from 'react';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export interface PastPlanAction {
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  onSelect: () => void;
}

interface Props {
  name: string | undefined;
  /** Dates and length. */
  detail: string;
  icon: LucideIcon;
  tone: { iconBox: string; icon: string };
  /** The figures to the right of the name. */
  children: ReactNode;
  menuLabel: string;
  menuVariant?: 'ghost' | 'outline';
  actions: PastPlanAction[];
}

/** One finished plan with its figures and a menu to reuse it. */
export default function PastPlanRow({
  name,
  detail,
  icon: Icon,
  tone,
  children,
  menuLabel,
  menuVariant = 'ghost',
  actions,
}: Props) {
  return (
    <li className="flex items-center gap-3 py-3">
      <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', tone.iconBox)}>
        <Icon className={cn('size-4', tone.icon)} aria-hidden="true" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-copy font-semibold text-ink">{name}</span>
        <span className="truncate text-body text-muted-foreground">{detail}</span>
      </div>
      {children}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant={menuVariant} size="icon-sm" aria-label={menuLabel}>
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map(({ label, icon: ActionIcon, disabled, onSelect }) => (
            <DropdownMenuItem key={label} disabled={disabled} onSelect={onSelect}>
              {ActionIcon && <ActionIcon className="size-4" aria-hidden="true" />}
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
