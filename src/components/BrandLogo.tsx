import { useState } from 'react'
import { cn } from '@/utils/cn'

interface BrandLogoProps {
  compact?: boolean
  darkSurface?: boolean
  className?: string
}

export function BrandLogo({ compact = false, darkSurface = false, className }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {!imgFailed ? (
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border',
            darkSurface
              ? 'border-white/15 bg-white/95 p-1'
              : 'border-[var(--border-color)] bg-white p-1'
          )}
        >
          <img
            src="/logo.png"
            alt="Legendary One"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-sm font-bold text-white"
          aria-hidden="true"
        >
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'truncate text-sm font-semibold tracking-tight',
              darkSurface ? 'text-[#F2EFE9]' : 'text-[var(--text-primary)]'
            )}
          >
            LEO SepticFlow
          </div>
          <div
            className={cn(
              'truncate text-[10px] font-medium tracking-wide uppercase',
              darkSurface ? 'text-[#9BB0B4]' : 'text-[var(--text-tertiary)]'
            )}
          >
            Legendary One
          </div>
        </div>
      )}
    </div>
  )
}
