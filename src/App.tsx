import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { RoleGuard } from '@/components/RoleGuard'
import { DashboardPage } from '@/pages/DashboardPage'
import { SitesPage } from '@/pages/SitesPage'
import { BookingsPage } from '@/pages/BookingsPage'
import { RosterPage } from '@/pages/RosterPage'
import { WorkRecordsPage } from '@/pages/WorkRecordsPage'
import { DisposalPage } from '@/pages/DisposalPage'
import { InvoicesPage } from '@/pages/InvoicesPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { AssistantPage } from '@/pages/AssistantPage'
import { CommunicationsPage } from '@/pages/CommunicationsPage'
import { SettingsPage } from '@/pages/SettingsPage'

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<RoleGuard moduleKey="dashboard"><DashboardPage /></RoleGuard>} />
          <Route path="/sites" element={<RoleGuard moduleKey="sites"><SitesPage /></RoleGuard>} />
          <Route path="/bookings" element={<RoleGuard moduleKey="bookings"><BookingsPage /></RoleGuard>} />
          <Route path="/roster" element={<RoleGuard moduleKey="roster"><RosterPage /></RoleGuard>} />
          <Route path="/work-records" element={<RoleGuard moduleKey="workRecords"><WorkRecordsPage /></RoleGuard>} />
          <Route path="/disposal" element={<RoleGuard moduleKey="disposal"><DisposalPage /></RoleGuard>} />
          <Route path="/invoices" element={<RoleGuard moduleKey="invoices"><InvoicesPage /></RoleGuard>} />
          <Route path="/reports" element={<RoleGuard moduleKey="reports"><ReportsPage /></RoleGuard>} />
          <Route path="/assistant" element={<RoleGuard moduleKey="assistant"><AssistantPage /></RoleGuard>} />
          <Route path="/communications" element={<RoleGuard moduleKey="communications"><CommunicationsPage /></RoleGuard>} />
          <Route path="/settings" element={<RoleGuard moduleKey="settings"><SettingsPage /></RoleGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
