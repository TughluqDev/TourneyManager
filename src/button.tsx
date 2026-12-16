import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
import type { ComponentProps } from 'react'
const variants = cva(
  'inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
  {
    variants: {
      variant: { default: 'primary', outline: 'outlineBtn', ghost: 'ghost', destructive: 'danger' },
    },
    defaultVariants: { variant: 'default' },
  },
)
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const C = asChild ? Slot : 'button'
  return <C className={twMerge(variants({ variant }), className)} {...props} />
}
