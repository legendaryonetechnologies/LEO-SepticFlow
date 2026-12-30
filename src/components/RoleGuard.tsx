import React from 'react'
import { ShieldAlert } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission, ROLE_DEFINITIONS } from '@/domain/constants'
import type { ModuleKey } from '@/domain/types'
import { Card, Button } from '@/components/ui/primitives'
import { Link } from 'react-router-dom'

export function RoleGuard({
  moduleKey,
  children,
}: {
  moduleKey: ModuleKey
  children: React.ReactNode
}) {
  const activeRole = useAppStore((s) => s.activeRole)
  const allowed = hasPermission(activeRole, moduleKey, 'view')

  if (!allowed) {
    return (
      <Card className="mx-auto mt-12 max-w-lg p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Restricted in Current Demo Role
        </h2>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          The active demo role (<strong>{ROLE_DEFINITIONS[activeRole].label}</strong>) does not
          have view permission for this module. Switch roles using the top bar to preview other
          workflows.
        </p>
        <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">
          Demo roles — not secure authentication.
        </p>
        <div className="mt-5">
          <Link to="/">
            <Button variant="primary" size="sm">
              Return to Dashboard
            </Button>
          </Link>
        </div>
      </Card>
    )
  }

  return <>{children}</>
}
