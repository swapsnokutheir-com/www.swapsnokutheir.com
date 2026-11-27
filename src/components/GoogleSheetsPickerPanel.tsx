import type { Product } from '../types/commerce';
import { GoogleWorkspaceSuitePanel } from './GoogleWorkspaceSuitePanel';

interface GoogleSheetsPickerPanelProps {
  products?: Product[];
}

export function GoogleSheetsPickerPanel({ products = [] }: GoogleSheetsPickerPanelProps) {
  return <GoogleWorkspaceSuitePanel products={products} />;
}
