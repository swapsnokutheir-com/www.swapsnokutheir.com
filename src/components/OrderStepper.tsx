import { Check, PackageCheck, Truck, Home, XCircle, Clock } from 'lucide-react';

export type OrderStatusType = 'placed' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

interface OrderStepperProps {
  status: string;
  createdAt?: string;
}

const STEPS = [
  { key: 'processing', label: 'Processing', icon: Clock },
  { key: 'courier', label: 'In Courier', icon: Truck },
  { key: 'hub', label: 'Arrived at Hub', icon: PackageCheck },
  { key: 'delivery', label: 'Out for Delivery', icon: Home },
] as const;

function resolveStepIndex(status: string): number {
  switch (status.toLowerCase()) {
    case 'placed':
    case 'pending':
    case 'processing':
      return 0;
    case 'confirmed':
    case 'packed':
    case 'in_courier':
    case 'shipped':
      return 1;
    case 'arrived_at_hub':
      return 2;
    case 'out_for_delivery':
    case 'delivered':
      return 3;
    default:
      return 0;
  }
}

export function OrderStepper({ status, createdAt }: OrderStepperProps) {
  const normalized = status.toLowerCase();
  const isCancelled = normalized === 'cancelled';

  if (isCancelled) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-[#E0736D]/45 bg-[#E0736D]/10 p-4 text-xs">
        <XCircle className="h-5 w-5 shrink-0 text-[#E0736D]" />
        <div>
          <div className="font-semibold text-[#F5F0E7]">Order Cancelled</div>
          <p className="mt-0.5 text-[#C8B69E]">
            This shipment has been cancelled and will not be dispatched.
          </p>
        </div>
      </div>
    );
  }

  const activeIdx = resolveStepIndex(normalized);

  return (
    <div className="space-y-3" aria-label="Order shipment progression">
      <ol className="sk-stepper" role="list">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isCompleted =
            idx < activeIdx ||
            (idx === activeIdx && (normalized === 'delivered' || normalized === 'out_for_delivery'));
          const isActive =
            idx === activeIdx && normalized !== 'delivered' && normalized !== 'out_for_delivery';
          const state: 'completed' | 'active' | 'upcoming' = isCompleted
            ? 'completed'
            : isActive
            ? 'active'
            : 'upcoming';

          return (
            <li
              key={step.key}
              className="sk-step"
              data-state={state}
              aria-current={isActive ? 'step' : undefined}
            >
              <span className="sk-step-marker">
                {isCompleted ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              </span>
              <span className="sk-step-label">{step.label}</span>

              {idx === 0 && createdAt && (
                <span className="sk-step-sub font-mono-tabular">{createdAt.slice(0, 10)}</span>
              )}
              {idx === 1 && (isCompleted || isActive) && (
                <span className="sk-step-sub text-[#4CC38A] font-medium">Dispatched</span>
              )}
              {idx === 2 && (isCompleted || isActive) && (
                <span className="sk-step-sub text-[#D6C19A] font-medium">Hub Sorted</span>
              )}
              {idx === 3 && isCompleted && (
                <span className="sk-step-sub text-[#4CC38A] font-medium">Delivered</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
