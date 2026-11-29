/**
 * Asset Tracker Dashboard
 * Sistema unificado de tracking de activos con gamificación
 */

import { AssetTrackerClient } from './AssetTrackerClient';

export const metadata = {
  title: 'Asset Tracker | ByeBut Admin',
};

export default function AssetTrackerPage() {
  return <AssetTrackerClient />;
}
