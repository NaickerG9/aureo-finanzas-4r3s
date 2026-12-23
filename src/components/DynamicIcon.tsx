import {
  Banknote,
  Briefcase,
  Car,
  CircleDollarSign,
  CircleHelp,
  Coins,
  CreditCard,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PawPrint,
  PiggyBank,
  Popcorn,
  ReceiptText,
  Send,
  Shapes,
  Shield,
  ShoppingBag,
  Smartphone,
  Store,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { IconKey } from '../lib/defaults';

export const ICONS: Record<IconKey, LucideIcon> = {
  landmark: Landmark,
  wallet: Wallet,
  banknote: Banknote,
  coins: Coins,
  'trending-up': TrendingUp,
  'circle-dollar': CircleDollarSign,
  smartphone: Smartphone,
  'credit-card': CreditCard,
  'piggy-bank': PiggyBank,
  briefcase: Briefcase,
  shield: Shield,
  zap: Zap,
  utensils: UtensilsCrossed,
  car: Car,
  home: Home,
  popcorn: Popcorn,
  heart: HeartPulse,
  graduation: GraduationCap,
  'shopping-bag': ShoppingBag,
  paw: PawPrint,
  gift: Gift,
  receipt: ReceiptText,
  shapes: Shapes,
  store: Store,
  laptop: Laptop,
  send: Send,
  'hand-coins': HandCoins,
};

export const TRIGGER_ICONS: Record<string, LucideIcon> = {
  recarga: Zap,
  retiro: Banknote,
  cambio: CircleDollarSign,
  venta: Store,
  transferencia: Send,
  otro: Shapes,
};

export const TXN_TYPE_ICONS: Record<string, LucideIcon> = {
  expense: UtensilsCrossed,
  income: CircleDollarSign,
  transfer: Send,
  fee: HandCoins,
};

export function DynamicIcon({
  name,
  size = 20,
  strokeWidth = 1.9,
  className,
}: {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const Cmp = ICONS[name as IconKey] ?? CircleHelp;
  return <Cmp size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
