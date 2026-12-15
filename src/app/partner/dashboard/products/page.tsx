import { requireMembership } from '@/server/auth/roles';
import { listProducts } from '@/server/products';
import ProductsManager from './ProductsManager';

export const metadata = { title: 'Products' };

export default async function ProductsPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/products');
  const products = await listProducts(membership.salonId);
  return <ProductsManager products={products} readOnly={!!membership.viewOnly} />;
}
