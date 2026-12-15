import React, { useState } from 'react';
import { GeoReportProvider, useGeoReportStore } from './store/useGeoReportStore';
import { AppShell } from './components/layout/AppShell';
import { ReportListView } from './components/reports/ReportListView';
import { ReportStudioView } from './components/reports/ReportStudioView';
import { CreateReportModal } from './components/reports/CreateReportModal';
import { BrandDirectoryView } from './components/brands/BrandDirectoryView';
import { CostLedgerView } from './components/cost/CostLedgerView';
import { StaffManagementView } from './components/org/StaffManagementView';
import { RolePermissionsView } from './components/org/RolePermissionsView';
import { ClientSelfServicePlugin } from './components/external/ClientSelfServicePlugin';
import { ClientReadonlyReportView } from './components/external/ClientReadonlyReportView';

const GeoDeliveryRouter: React.FC = () => {
  const { activeView } = useGeoReportStore();
  const [createWizardOpen, setCreateWizardOpen] = useState(false);

  const renderMainView = () => {
    switch (activeView) {
      case 'reports':
        return <ReportListView onOpenCreateWizard={() => setCreateWizardOpen(true)} />;
      case 'report-studio':
        return <ReportStudioView />;
      case 'brands':
        return <BrandDirectoryView />;
      case 'cost-ledger':
        return <CostLedgerView />;
      case 'staff':
        return <StaffManagementView />;
      case 'roles':
        return <RolePermissionsView />;
      case 'client-plugin':
        return <ClientSelfServicePlugin />;
      case 'client-delivery':
        return <ClientReadonlyReportView />;
      default:
        return <ReportListView onOpenCreateWizard={() => setCreateWizardOpen(true)} />;
    }
  };

  return (
    <AppShell onOpenCreateWizard={() => setCreateWizardOpen(true)}>
      {renderMainView()}
      <CreateReportModal
        open={createWizardOpen}
        onClose={() => setCreateWizardOpen(false)}
      />
    </AppShell>
  );
};

export default function App() {
  return (
    <GeoReportProvider>
      <GeoDeliveryRouter />
    </GeoReportProvider>
  );
}
