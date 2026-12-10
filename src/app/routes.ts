import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Dashboard } from './pages/Dashboard';
import { Provinces } from './pages/Provinces';
import { Municipalities } from './pages/Municipalities';
import { Farms } from './pages/Farms';
import { MyFarms } from './pages/MyFarms';
import { FarmDetail } from './pages/FarmDetail';
import { CageDetail } from './pages/CageDetail';
import { FishManagement } from './pages/FishManagement';
import { PondsCagesManagement } from './pages/PondsCagesManagement';
import { DataEntry } from './pages/DataEntry';
import { Alerts } from './pages/Alerts';
import { Validation } from './pages/Validation';
import { Reports } from './pages/Reports';
import { Login } from './pages/Login';
import { UserManagement } from './pages/UserManagement';
import { HarvestHistory } from './pages/HarvestHistory';
import { AffectedFarms } from './pages/AffectedFarms';

export const router = createBrowserRouter([
  {
    path: '/login',
    Component: Login,
  },
  {
    path: '/',
    Component: Layout,
    children: [
      {
        index: true,
        Component: Dashboard,
      },
      {
        path: 'farms',
        Component: Provinces,
      },
      {
        path: 'my-farms',
        Component: MyFarms,
      },
      {
        path: 'farms/province/:provinceId',
        Component: Municipalities,
      },
      {
        path: 'farms/municipality/:municipalityId',
        Component: Farms,
      },
      {
        path: 'farms/farm/:farmId',
        Component: FarmDetail,
      },
      {
        path: 'cages/:id',
        Component: CageDetail,
      },
      {
        path: 'fish-management',
        Component: FishManagement,
      },
      {
        path: 'user-management',
        Component: UserManagement,
      },
      {
        path: 'ponds-cages-management',
        Component: PondsCagesManagement,
      },
      {
        path: 'data-entry',
        Component: DataEntry,
      },
      {
        path: 'validation',
        Component: Validation,
      },
      {
        path: 'affected-farms',
        Component: AffectedFarms,
      },
      {
        path: 'alerts',
        Component: Alerts,
      },
      {
        path: 'reports',
        Component: Reports,
      },
      {
        path: 'harvest-history',
        Component: HarvestHistory,
      },
    ],
  },
]);
