import React from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'outline'
  | 'secondary'
  | 'ghost'
  | 'ghost-white'
  | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variantClasses: Record<ButtonVariant, string> = {
  // The first three reuse the approved marketing button styles from tailwind.css.
  primary: 'btn-primary',
  outline: 'btn-outline',
  'ghost-white': 'btn-ghost-white',
  secondary:
    'rounded-full border border-border bg-card font-bold text-foreground transition-colors hover:bg-muted',
  ghost:
    'rounded-full font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
  danger:
    'rounded-full bg-danger font-bold text-white transition-colors hover:bg-danger-foreground',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-4 text-xs',
  md: 'h-11 gap-2 px-5 text-sm',
  lg: 'h-14 gap-2 px-8 text-base',
};

const iconSizes: Record<ButtonSize, number> = { sm: 14, md: 16, lg: 18 };

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return cn(
    'inline-flex items-center justify-center whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
    variantClasses[variant],
    sizeClasses[size],
    fullWidth && 'w-full',
    className
  );
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Heroicons outline name. */
  icon?: string;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}

type NativeButtonProps = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps> & { href?: undefined };

type LinkButtonProps = CommonProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps | 'href'> & {
    href: string;
  };

export type ButtonProps = NativeButtonProps | LinkButtonProps;

function splitProps<T extends CommonProps>(props: T) {
  const { variant, size, icon, iconPosition, fullWidth, className, children, ...rest } = props;
  return [{ variant, size, icon, iconPosition, fullWidth, className, children }, rest] as const;
}

/** Renders a Next.js Link when `href` is given, otherwise a native button. */
export default function Button(props: ButtonProps) {
  const renderContent = (common: CommonProps) => {
    const { icon, iconPosition = 'left', size = 'md', children } = common;
    const iconNode = icon ? <Icon name={icon} size={iconSizes[size]} aria-hidden="true" /> : null;
    return (
      <>
        {iconPosition === 'left' && iconNode}
        {children}
        {iconPosition === 'right' && iconNode}
      </>
    );
  };

  if (props.href !== undefined) {
    const [common, anchorProps] = splitProps(props);
    return (
      <Link {...anchorProps} className={buttonClasses(common)}>
        {renderContent(common)}
      </Link>
    );
  }

  const [common, { type = 'button', ...buttonProps }] = splitProps(props);
  return (
    <button {...buttonProps} type={type} className={buttonClasses(common)}>
      {renderContent(common)}
    </button>
  );
}
