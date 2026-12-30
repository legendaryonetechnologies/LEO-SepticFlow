import { useMemo, useState } from 'react'
import { Copy, MessageSquare, Plus, CheckCircle2 } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission } from '@/domain/constants'
import type { CommunicationChannel } from '@/domain/types'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives'
import { formatDateTime } from '@/utils/format'

export function CommunicationsPage() {
  const communications = useAppStore((s) => s.communications)
  const settings = useAppStore((s) => s.settings)
  const branches = useAppStore((s) => s.branches)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const createCommunication = useAppStore((s) => s.createCommunication)
  const updateCommunication = useAppStore((s) => s.updateCommunication)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'communications', 'create')

  const [channel, setChannel] = useState<CommunicationChannel>('whatsapp_demo')
  const [recipientAlias, setRecipientAlias] = useState('Facility Desk — +91-90002-10001 (Fictional)')
  const [relatedEntityRef, setRelatedEntityRef] = useState('BKG-2404')
  const [subject, setSubject] = useState('Service Schedule Reminder (Demo)')
  const [body, setBody] = useState(settings.templates[0]?.body ?? '')

  const filtered = useMemo(
    () =>
      communications.filter(
        (m) => (activeBranchId === 'all' || m.branchId === activeBranchId) && m.status !== 'archived'
      ),
    [communications, activeBranchId]
  )

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!recipientAlias.trim() || !body.trim()) {
      pushToast({ title: 'Recipient alias and message body are required', type: 'error' })
      return
    }
    createCommunication({
      branchId: activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId,
      channel,
      recipientAlias: recipientAlias.trim(),
      relatedEntityType: 'booking',
      relatedEntityRef: relatedEntityRef.trim() || 'GENERAL',
      subject: subject.trim() || 'Demo Notification',
      body: body.trim(),
      status: 'draft',
    })
  }

  const copyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      pushToast({ title: 'Draft copied to clipboard', type: 'success' })
    } catch {
      pushToast({ title: 'Clipboard copy unavailable', type: 'warning' })
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Draft Composer */}
      <Card className="p-4 lg:col-span-5 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[var(--accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              WhatsApp Notification Demo Composer
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Draft preview only — never sends external messages or connects to WhatsApp.
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          <Field label="Template Preset">
            <Select
              onChange={(e) => {
                const tpl = settings.templates.find((t) => t.id === e.target.value)
                if (tpl) {
                  setSubject(tpl.label)
                  setBody(tpl.body)
                }
              }}
              defaultValue=""
            >
              <option value="">Choose template…</option>
              {settings.templates.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Channel (Simulated)">
            <Select value={channel} onChange={(e) => setChannel(e.target.value as CommunicationChannel)}>
              <option value="whatsapp_demo">WhatsApp Notification Demo</option>
              <option value="sms_demo">SMS Draft Demo</option>
              <option value="internal_reminder">Internal Local Reminder</option>
            </Select>
          </Field>
          <Field label="Fictional Recipient Alias" required>
            <Input value={recipientAlias} onChange={(e) => setRecipientAlias(e.target.value)} />
          </Field>
          <Field label="Related Reference">
            <Input value={relatedEntityRef} onChange={(e) => setRelatedEntityRef(e.target.value)} />
          </Field>
          <Field label="Subject">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Message Body" required>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} />
          </Field>
          <div className="flex items-center gap-2">
            {canCreate && (
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" /> Save Draft Locally
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => copyMessage(body)}>
              <Copy className="h-3.5 w-3.5" /> Copy Text
            </Button>
          </div>
        </form>
      </Card>

      {/* Draft History */}
      <Card className="p-4 lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Local Message Queue ({filtered.length})
          </h2>
          <Badge tone="amber">Simulated Status Only</Badge>
        </div>
        <div className="space-y-2.5">
          {filtered.map((m) => (
            <div key={m.id} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/35 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[var(--accent-text)]">{m.refCode}</span>
                  <span className="mx-1.5 text-[var(--text-tertiary)]">·</span>
                  <span className="text-xs font-medium text-[var(--text-primary)]">{m.subject}</span>
                </div>
                <StatusBadge status={m.status} />
              </div>
              <div className="text-[11px] text-[var(--text-tertiary)]">
                To: {m.recipientAlias} · Ref: {m.relatedEntityRef} · {formatDateTime(m.updatedAt)}
              </div>
              <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]">
                {m.body}
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => copyMessage(m.body)}>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </Button>
                {m.status !== 'simulated_sent' && canCreate && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      updateCommunication(m.id, { status: 'simulated_sent' })
                      pushToast({ title: 'Marked simulated sent (no external delivery)', type: 'info' })
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Simulated Sent
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
