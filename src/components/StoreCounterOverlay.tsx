import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Coins,
  Eye,
  Flame,
  Hammer,
  Handshake,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { getCaliberTierSpec } from '../data/careerProgression';
import { FIREWORK_BY_ID, FIREWORK_CATALOG } from '../data/catalog';
import { CHEMICAL_SALTS } from '../data/chemicals';
import {
  ARCHETYPE_BADGE,
  resolveDisplayProduct,
} from '../data/storeLife';
import { useGameStore } from '../state/useGameStore';
import { FireworkItem } from '../types/pyro';

export interface ProjectedSlotTag {
  slotIndex: number;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedAnchorTag {
  x: number;
  y: number;
  visible: boolean;
}

interface StoreCounterOverlayProps {
  projectedSlots: ProjectedSlotTag[];
  projectedWorkbench: ProjectedAnchorTag | null;
  hoveredSlotIndex: number | null;
  selectedSlotIndex: number | null;
  onSelectSlot: (idx: number | null) => void;
  onSaleCompleted: () => void;
  onCustomerSkipped: () => void;
  onExitInsideShop: () => void;
}

interface MiniBurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  gravity: number;
  drag: number;
  strobe?: boolean;
  splitAt?: number;
  didSplit?: boolean;
}

/** In-store safe miniature sky burst preview rendering real shell geometry & chemical salt colors */
const MiniBurstPreviewCanvas: React.FC<{
  item: FireworkItem;
  primaryHex: string;
  secondaryHex: string;
  onClose: () => void;
}> = ({ item, primaryHex, secondaryHex, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    let rafId = 0;
    let lastTime = performance.now();
    let cycleTimer = 0;
    let particles: MiniBurstParticle[] = [];

    const spawnBurst = () => {
      particles = [];
      const cx = W * 0.5;
      const cy = item.effectType === 'fountain' ? H * 0.86 : H * 0.44;
      const geo = item.geometryType ?? item.effectType;

      if (item.effectType === 'fountain') {
        for (let i = 0; i < 65; i++) {
          const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.65;
          const speed = 45 + Math.random() * 95;
          particles.push({
            x: cx + (Math.random() - 0.5) * 8,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.85,
            color: i % 3 === 0 ? secondaryHex : primaryHex,
            size: 1.7 + Math.random() * 1.4,
            gravity: 118,
            drag: 0.985,
          });
        }
        return;
      }

      if (geo === 'katamono_heart') {
        const count = 56;
        for (let i = 0; i < count; i++) {
          const t = (i / count) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          particles.push({
            x: cx,
            y: cy,
            vx: hx * 3.1,
            vy: hy * 3.1,
            life: 0,
            maxLife: 1.6 + Math.random() * 0.35,
            color: i % 4 === 0 ? secondaryHex : primaryHex,
            size: 2.2,
            gravity: 16,
            drag: 0.968,
          });
        }
        return;
      }

      if (geo === 'katamono_star') {
        const count = 60;
        for (let i = 0; i < count; i++) {
          const t = (i / count) * Math.PI * 2;
          const r = 1 + 0.48 * Math.cos(5 * t);
          particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(t) * r * 44,
            vy: Math.sin(t) * r * 44,
            life: 0,
            maxLife: 1.55 + Math.random() * 0.3,
            color: i % 3 === 0 ? secondaryHex : primaryHex,
            size: 2.1,
            gravity: 18,
            drag: 0.97,
          });
        }
        return;
      }

      if (geo === 'katamono_double_ring' || geo === 'katamono_saturn') {
        const ringCount = 46;
        for (let i = 0; i < ringCount; i++) {
          const a = (i / ringCount) * Math.PI * 2;
          particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * 62,
            vy: Math.sin(a) * (geo === 'katamono_saturn' ? 24 : 58),
            life: 0,
            maxLife: 1.65,
            color: primaryHex,
            size: 2.1,
            gravity: 16,
            drag: 0.972,
          });
        }
        if (geo === 'katamono_saturn') {
          for (let i = 0; i < 24; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = 14 + Math.random() * 20;
            particles.push({
              x: cx,
              y: cy,
              vx: Math.cos(a) * s,
              vy: Math.sin(a) * s,
              life: 0,
              maxLife: 1.45,
              color: secondaryHex,
              size: 2.0,
              gravity: 14,
              drag: 0.965,
            });
          }
        }
        return;
      }

      if (geo === 'crossette') {
        const spokes = 12;
        for (let i = 0; i < spokes; i++) {
          const a = (i / spokes) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
          const s = 48 + Math.random() * 14;
          particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            life: 0,
            maxLife: 1.75,
            color: primaryHex,
            size: 2.6,
            gravity: 24,
            drag: 0.978,
            splitAt: 0.58,
            didSplit: false,
          });
        }
        return;
      }

      if (geo === 'weeping_willow' || geo === 'horsetail') {
        const count = 64;
        for (let i = 0; i < count; i++) {
          const a =
            geo === 'horsetail'
              ? -Math.PI * 0.78 + Math.random() * Math.PI * 0.56
              : Math.random() * Math.PI * 2;
          const s = (geo === 'horsetail' ? 28 : 30) + Math.random() * 44;
          particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            life: 0,
            maxLife: 2.1 + Math.random() * 0.4,
            color: i % 4 === 0 ? secondaryHex : primaryHex,
            size: 1.85,
            gravity: geo === 'horsetail' ? 68 : 48,
            drag: 0.968,
          });
        }
        return;
      }

      // Default Chrysanthemum / Peony / Palm / Strobe / Dragon Eggs burst
      const isStrobe = geo === 'strobe_glitter' || geo === 'dragon_eggs';
      const isPalm = geo === 'palm_tree';
      const count = isPalm ? 28 : 66;
      for (let i = 0; i < count; i++) {
        const a = isPalm ? (i / count) * Math.PI * 2 : Math.random() * Math.PI * 2;
        const s = (isPalm ? 46 : 22) + Math.random() * (isPalm ? 16 : 48);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: 0,
          maxLife: 1.4 + Math.random() * 0.55,
          color: i % 3 === 0 ? secondaryHex : primaryHex,
          size: isPalm ? 2.8 : 2.0,
          gravity: isPalm ? 36 : 22,
          drag: 0.972,
          strobe: isStrobe,
        });
      }
    };

    spawnBurst();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      cycleTimer += dt;

      // Subtle motion trail fade
      ctx.fillStyle = 'rgba(7, 11, 20, 0.24)';
      ctx.fillRect(0, 0, W, H);

      // Faint starry backdrop & harbor skyline silhouette
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.fillRect(24, 18, 1.5, 1.5);
      ctx.fillRect(W - 44, 24, 1.5, 1.5);
      ctx.fillRect(W * 0.65, 14, 1.2, 1.2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, H - 14, W, 14);

      const newChildren: MiniBurstParticle[] = [];
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Crossette mid-air 4-way split
        if (p.splitAt && !p.didSplit && p.life >= p.splitAt) {
          p.didSplit = true;
          for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2 + 0.4;
            newChildren.push({
              x: p.x,
              y: p.y,
              vx: p.vx * 0.35 + Math.cos(ang) * 34,
              vy: p.vy * 0.35 + Math.sin(ang) * 34,
              life: 0,
              maxLife: 0.75,
              color: secondaryHex,
              size: 1.8,
              gravity: 30,
              drag: 0.96,
            });
          }
          particles.splice(i, 1);
          continue;
        }

        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (p.strobe && Math.sin(p.life * 44 + i) < -0.15) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.45 + alpha * 0.55), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (newChildren.length > 0) particles.push(...newChildren);

      if (cycleTimer >= 2.35) {
        cycleTimer = 0;
        ctx.fillStyle = '#070B14';
        ctx.fillRect(0, 0, W, H);
        spawnBurst();
      }

      rafId = requestAnimationFrame(tick);
    };

    ctx.fillStyle = '#070B14';
    ctx.fillRect(0, 0, W, H);
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [item, primaryHex, secondaryHex]);

  return (
    <div className="pyro-glass-modal rounded-xl overflow-hidden border border-[#F5A623]/40 shadow-2xl w-[264px]">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10 bg-white/[0.03]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#F5A623] shrink-0" />
          <span className="text-[11px] font-semibold text-[#F4F6FA] truncate">
            Safe Preview · {item.name}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-0.5 rounded hover:bg-white/10 text-[#9CA3AF] hover:text-white cursor-pointer"
          aria-label="Close burst preview"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <canvas ref={canvasRef} width={264} height={138} className="block w-full h-[138px]" />
      <div className="px-3 py-1.5 bg-black/40 flex items-center justify-between text-[10px] text-[#9CA3AF]">
        <span className="capitalize">
          {(item.geometryType ?? item.effectType).replace(/_/g, ' ')} · {item.caliberInches}&quot;
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: primaryHex }} />
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: secondaryHex }} />
        </span>
      </div>
    </div>
  );
};

export const StoreCounterOverlay: React.FC<StoreCounterOverlayProps> = ({
  projectedSlots,
  projectedWorkbench,
  hoveredSlotIndex,
  selectedSlotIndex,
  onSelectSlot,
  onSaleCompleted,
  onCustomerSkipped,
  onExitInsideShop,
}) => {
  const activeCameraPreset = useGameStore((s) => s.activeCameraPreset);
  const activeModal = useGameStore((s) => s.activeModal);
  const showStartOverlay = useGameStore((s) => s.showStartOverlay);
  const gameMode = useGameStore((s) => s.gameMode);
  const cash = useGameStore((s) => s.cash);
  const caliberTier = useGameStore((s) => s.caliberTier);
  const markupMultiplier = useGameStore((s) => s.markupMultiplier);
  const itemPriceOverrides = useGameStore((s) => s.itemPriceOverrides);
  const inventory = useGameStore((s) => s.inventory);
  const partyCombos = useGameStore((s) => s.partyCombos);
  const displayTableSlots = useGameStore((s) => s.displayTableSlots);
  const activeOrder = useGameStore((s) => s.activeOrder);
  const shopSim = useGameStore((s) => s.shopSim);
  const staff = useGameStore((s) => s.staff);
  const shopUpgrades = useGameStore((s) => s.shopUpgrades);
  const lastCounterActionFeedback = useGameStore((s) => s.lastCounterActionFeedback);

  const fulfillCustomerOrder = useGameStore((s) => s.fulfillCustomerOrder);
  const attemptUpsellCustomer = useGameStore((s) => s.attemptUpsellCustomer);
  const haggleCustomerOrder = useGameStore((s) => s.haggleCustomerOrder);
  const resolveSafetyInspection = useGameStore((s) => s.resolveSafetyInspection);
  const skipCustomerOrder = useGameStore((s) => s.skipCustomerOrder);
  const acceptVipContract = useGameStore((s) => s.acceptVipContract);
  const setItemMarkupOverride = useGameStore((s) => s.setItemMarkupOverride);
  const assignDisplaySlot = useGameStore((s) => s.assignDisplaySlot);
  const autoFillDisplaySlots = useGameStore((s) => s.autoFillDisplaySlots);
  const orderWholesaleCrate = useGameStore((s) => s.orderWholesaleCrate);
  const buyShopUpgrade = useGameStore((s) => s.buyShopUpgrade);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [previewItemId, setPreviewItemId] = useState<string | null>(null);

  const isVisible = activeCameraPreset === 'inside_shop' && activeModal === 'none' && !showStartOverlay;
  const isSandbox = gameMode === 'sandbox';

  const getEffectiveUnitPrice = (itemId: string, baseRetailPrice: number): number => {
    const mult = itemPriceOverrides[itemId] ?? markupMultiplier;
    return Math.max(2, Math.round(baseRetailPrice * mult));
  };

  // All stocked products & combos available for slot swapping
  const assignableProducts = useMemo(() => {
    const maxCal = isSandbox ? 24 : getCaliberTierSpec(caliberTier).maxCaliberInches;
    const list: Array<{ id: string; label: string; stock: number }> = [];
    for (const combo of partyCombos) {
      if (combo.stock > 0 || isSandbox) {
        list.push({ id: combo.id, label: `[Combo] ${combo.name}`, stock: isSandbox ? 99 : combo.stock });
      }
    }
    for (const item of FIREWORK_CATALOG) {
      if (item.caliberInches > maxCal) continue;
      const qty = isSandbox ? 99 : (inventory[item.id] ?? 0);
      if (qty > 0) {
        list.push({ id: item.id, label: `${item.name} (${item.caliberInches}")`, stock: qty });
      }
    }
    return list;
  }, [caliberTier, inventory, isSandbox, partyCombos]);

  // Best upsell item currently displayed/stocked that costs more than the customer's current request
  const bestUpsellCandidate = useMemo(() => {
    if (!activeOrder || activeOrder.archetype === 'safety_inspector') return null;
    const reqProd = resolveDisplayProduct(activeOrder.requestedItemId, inventory, partyCombos);
    if (!reqProd) return null;
    const reqPrice = getEffectiveUnitPrice(reqProd.id, reqProd.baseRetailPrice);

    let best: { id: string; name: string; price: number } | null = null;
    for (const slotId of displayTableSlots) {
      if (!slotId || slotId === reqProd.id) continue;
      const prod = resolveDisplayProduct(slotId, inventory, partyCombos);
      if (!prod || (!isSandbox && prod.stock < 1)) continue;
      const price = getEffectiveUnitPrice(prod.id, prod.baseRetailPrice);
      if (price > reqPrice && (!best || price < best.price)) {
        best = { id: prod.id, name: prod.name, price };
      }
    }
    return best;
  }, [activeOrder, displayTableSlots, inventory, isSandbox, itemPriceOverrides, markupMultiplier, partyCombos]);

  if (!isVisible) return null;

  const selectedSlotItemId = selectedSlotIndex !== null ? displayTableSlots[selectedSlotIndex] ?? null : null;
  const selectedProduct = resolveDisplayProduct(selectedSlotItemId, inventory, partyCombos);

  const previewProduct = previewItemId ? resolveDisplayProduct(previewItemId, inventory, partyCombos) : null;
  const previewFirework = previewProduct?.fireworkItem ?? (previewItemId ? FIREWORK_BY_ID[previewItemId] ?? null : null);
  const previewPrimaryHex = previewFirework
    ? (CHEMICAL_SALTS[previewFirework.primaryColor ?? previewFirework.defaultChemical]?.hdrHex ?? '#F5A623')
    : '#F5A623';
  const previewSecondaryHex = previewFirework?.secondaryColor
    ? (CHEMICAL_SALTS[previewFirework.secondaryColor]?.hdrHex ?? '#FFFFFF')
    : '#FFE4A3';

  const orderProduct = activeOrder
    ? resolveDisplayProduct(activeOrder.requestedItemId, inventory, partyCombos)
    : null;
  const orderStock = orderProduct ? (isSandbox ? 99 : orderProduct.stock) : 0;
  const hasOrderStock = Boolean(orderProduct && orderStock >= (activeOrder?.quantity ?? 1));
  const orderUnitPrice = orderProduct
    ? getEffectiveUnitPrice(orderProduct.id, orderProduct.baseRetailPrice)
    : 0;
  const orderTotalPrice =
    activeOrder?.haggleAcceptedTotal ??
    orderUnitPrice * (activeOrder?.quantity ?? 1);

  const hasExtinguisher = shopUpgrades.includes('fire_extinguisher');
  const stockedSlotCount = displayTableSlots.filter((id) => {
    const p = resolveDisplayProduct(id, inventory, partyCombos);
    return Boolean(p && (isSandbox || p.stock > 0));
  }).length;

  const quickRestockPool = FIREWORK_CATALOG.filter(
    (f) => f.caliberInches <= (isSandbox ? 16 : getCaliberTierSpec(caliberTier).maxCaliberInches),
  ).slice(0, 6);

  const isCustomerAtCounter =
    shopSim.customerState === 'WAITING_AT_COUNTER' && Boolean(activeOrder);
  const cashierProgressPct = Math.round(
    Math.max(0, Math.min(1, shopSim.cashierProgress)) * 100,
  );
  const cashierRingRadius = 11;
  const cashierRingCirc = 2 * Math.PI * cashierRingRadius;
  const cashierRingOffset =
    cashierRingCirc * (1 - Math.max(0, Math.min(1, shopSim.cashierProgress)));

  const restockerStatusText = staff.stock_clerk.hired
    ? shopSim.restockerStatusText ??
      (shopSim.restockerState === 'TO_STORAGE'
        ? 'Restocker fetching crate'
        : shopSim.restockerState === 'PICKING_STOCK'
          ? 'Restocker loading crate'
          : shopSim.restockerState === 'TO_TABLE'
            ? 'Restocker carrying stock'
            : shopSim.restockerState === 'RESTOCKING'
              ? 'Restocker filling slot'
              : `Restocker Lv ${staff.stock_clerk.level} · Ready`)
    : null;

  const lifecycleStatus = (() => {
    switch (shopSim.customerState) {
      case 'WALKING_TO_DISPLAY':
        return {
          icon: <Flame className="w-3.5 h-3.5 text-[#F5A623]" />,
          text: 'Shopper entering boutique…',
          tone: 'border-white/12 text-[#E5E7EB]',
        };
      case 'BROWSING_TABLE':
        return {
          icon: <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />,
          text: 'Shopper browsing display table…',
          tone: 'border-[#38BDF8]/30 text-[#E0F2FE]',
        };
      case 'OUT_OF_STOCK_LEAVING':
        return {
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />,
          text: 'Out of stock! Click any display slot or Auto-Fill to restock.',
          tone: 'border-amber-400/40 text-amber-200',
        };
      case 'CHECKING_OUT':
        return {
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
          text: 'Order bagged · Thank you!',
          tone: 'border-emerald-400/35 text-emerald-200',
        };
      case 'LEAVING':
        return {
          icon: <Store className="w-3.5 h-3.5 text-[#9CA3AF]" />,
          text: 'Guest heading out · Next shopper approaching…',
          tone: 'border-white/12 text-[#CBD5E1]',
        };
      default:
        return {
          icon: <Flame className="w-3.5 h-3.5 text-[#F5A623]" />,
          text: 'Counter ready · Click any 3D table slot to adjust price or restock.',
          tone: 'border-white/12 text-[#CBD5E1]',
        };
    }
  })();

  return (
    <div className="relative h-full w-full pointer-events-none select-none overflow-hidden">
      {/* 1. PROJECTED 3D FLOATING TAGS OVER THE 8 DISPLAY TABLE SLOTS */}
      {projectedSlots.map((tag) => {
        if (!tag.visible) return null;
        const itemId = displayTableSlots[tag.slotIndex] ?? null;
        const prod = resolveDisplayProduct(itemId, inventory, partyCombos);
        const stock = prod ? (isSandbox ? 99 : prod.stock) : 0;
        const isHovered = hoveredSlotIndex === tag.slotIndex;
        const isSelected = selectedSlotIndex === tag.slotIndex;
        const unitPrice = prod ? getEffectiveUnitPrice(prod.id, prod.baseRetailPrice) : 0;

        return (
          <button
            key={tag.slotIndex}
            type="button"
            onClick={() => onSelectSlot(isSelected ? null : tag.slotIndex)}
            style={{
              left: `${tag.x}px`,
              top: `${tag.y}px`,
              transform: 'translate(-50%, -115%)',
            }}
            className={`pointer-events-auto absolute px-2 py-1 rounded-lg border text-left transition-all cursor-pointer backdrop-blur-md ${
              isSelected
                ? 'bg-[#151D2E]/95 border-[#F5A623] shadow-[0_0_16px_rgba(245,166,35,0.45)] scale-105 z-20'
                : isHovered
                  ? 'bg-[#111827]/92 border-[#F5A623]/75 scale-105 z-10'
                  : prod && stock > 0
                    ? 'bg-[#0A0F1B]/82 border-white/15 hover:border-[#F5A623]/60'
                    : 'bg-[#0A0F1B]/68 border-dashed border-white/20 hover:border-[#F5A623]/60'
            }`}
          >
            {prod && stock > 0 ? (
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: prod.accentHex }}
                />
                <span className="text-[10px] font-semibold text-[#F4F6FA] max-w-[92px] truncate">
                  {prod.name}
                </span>
                <span className="text-[10px] font-mono-num text-[#9CA3AF]">
                  ×{isSandbox ? '∞' : stock}
                </span>
                <span className="text-[10px] font-mono-num font-bold text-[#FCD34D]">
                  ${unitPrice}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-[10px] text-[#9CA3AF] whitespace-nowrap">
                <Package className="w-2.5 h-2.5 text-[#F5A623]/80" />
                <span>{prod ? `${prod.name.slice(0, 11)} · Out` : `Slot ${tag.slotIndex + 1} · Empty`}</span>
              </div>
            )}
          </button>
        );
      })}

      {/* 2. PROJECTED FLOATING WORKBENCH TAG */}
      {projectedWorkbench?.visible && (
        <button
          type="button"
          onClick={() => setActiveModal('workbench')}
          style={{
            left: `${projectedWorkbench.x}px`,
            top: `${projectedWorkbench.y}px`,
            transform: 'translate(-50%, -120%)',
          }}
          className="pointer-events-auto absolute px-2.5 py-1.5 rounded-lg bg-[#141A29]/90 border border-[#F5A623]/60 hover:border-[#F5A623] text-[#FCD34D] shadow-lg flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer backdrop-blur-md transition-transform hover:scale-105"
        >
          <Hammer className="w-3.5 h-3.5" />
          <span>Workbench · Craft &amp; Combos</span>
        </button>
      )}

      {/* 3. COMPACT SINGLE-ROW INSIDE-SHOP ACTION BAR */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute top-14 right-4 flex max-w-[calc(100%-32px)] flex-col items-end gap-1.5"
      >
        <div className="flex items-center gap-1.5">
          {restockerStatusText && (
            <div className="pyro-glass px-2.5 py-1.5 rounded-lg border border-sky-400/25 text-[11px] font-medium text-sky-200 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-sky-400" />
              <span>{restockerStatusText}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => autoFillDisplaySlots()}
            className="pyro-glass px-2.5 py-1.5 rounded-lg border border-white/12 hover:border-white/30 text-[11px] font-semibold text-[#E5E7EB] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Auto-Fill Table</span>
          </button>
          <button
            type="button"
            onClick={onExitInsideShop}
            className="pyro-glass px-2.5 py-1.5 rounded-lg border border-white/15 hover:border-white/35 text-[11px] font-semibold text-[#F4F6FA] flex items-center gap-1.5 cursor-pointer"
          >
            <Store className="w-3.5 h-3.5 text-[#F5A623]" />
            <span>Step Outside</span>
          </button>
        </div>

        {/* Live Counter Feedback Toast */}
        {lastCounterActionFeedback && Date.now() - lastCounterActionFeedback.timestamp < 4500 && (
          <div
            className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium backdrop-blur-md max-w-[320px] ${
              lastCounterActionFeedback.tone === 'success'
                ? 'bg-emerald-950/85 border-emerald-400/45 text-emerald-200'
                : lastCounterActionFeedback.tone === 'warn'
                  ? 'bg-amber-950/85 border-amber-400/45 text-amber-200'
                  : 'bg-slate-900/85 border-sky-400/40 text-sky-200'
            }`}
          >
            {lastCounterActionFeedback.text}
          </div>
        )}
      </div>

      {/* 4. RIGHT-SIDE DISPLAY SLOT INSPECTOR POPOVER (WHEN A SLOT IS CLICKED) */}
      {selectedSlotIndex !== null && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute right-4 top-28 w-[310px] max-w-[calc(100%-32px)] pyro-glass-modal rounded-2xl border border-[#F5A623]/40 p-3.5 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-[#F5A623] font-bold">
                Display Table · Slot #{selectedSlotIndex + 1}
              </div>
              <div className="text-sm font-bold text-[#F4F6FA] truncate">
                {selectedProduct ? selectedProduct.name : 'Empty Display Slot'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectSlot(null)}
              className="p-1 rounded-lg hover:bg-white/10 text-[#9CA3AF] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedProduct ? (
            <div className="mt-2.5 space-y-3">
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-white/[0.04] border border-white/8 py-1.5 px-2">
                  <div className="text-[10px] text-[#9CA3AF]">Stock</div>
                  <div className="text-xs font-mono-num font-bold text-[#F4F6FA]">
                    {isSandbox ? '∞' : selectedProduct.stock}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.04] border border-white/8 py-1.5 px-2">
                  <div className="text-[10px] text-[#9CA3AF]">Wholesale</div>
                  <div className="text-xs font-mono-num font-bold text-[#94A3B8]">
                    ${selectedProduct.wholesaleCost}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.04] border border-white/8 py-1.5 px-2">
                  <div className="text-[10px] text-[#9CA3AF]">Counter Price</div>
                  <div className="text-xs font-mono-num font-bold text-[#FCD34D]">
                    ${getEffectiveUnitPrice(selectedProduct.id, selectedProduct.baseRetailPrice)}
                  </div>
                </div>
              </div>

              {/* Per-item price markup slider */}
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#9CA3AF]">Retail Price Tag</span>
                  <span className="font-mono-num font-semibold text-[#F4F6FA]">
                    {Math.round((itemPriceOverrides[selectedProduct.id] ?? markupMultiplier) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.65}
                  step={0.05}
                  value={itemPriceOverrides[selectedProduct.id] ?? markupMultiplier}
                  onChange={(e) => setItemMarkupOverride(selectedProduct.id, Number(e.target.value))}
                  className="w-full accent-[#F5A623] cursor-pointer"
                />
                <div className="flex justify-between gap-1 mt-1">
                  {[
                    { label: 'Low 90%', val: 0.9 },
                    { label: 'Fair 115%', val: 1.15 },
                    { label: 'High 145%', val: 1.45 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setItemMarkupOverride(selectedProduct.id, preset.val)}
                      className="flex-1 py-1 rounded bg-white/[0.05] hover:bg-white/[0.12] text-[10px] text-[#CBD5E1] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-1.5">
                {selectedProduct.fireworkItem && (
                  <button
                    type="button"
                    onClick={() => setPreviewItemId(selectedProduct.id)}
                    className="py-1.5 px-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-[11px] font-semibold text-[#E5E7EB] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Preview</span>
                  </button>
                )}
                {activeOrder && activeOrder.archetype !== 'safety_inspector' && (
                  <button
                    type="button"
                    disabled={!isSandbox && selectedProduct.stock < 1}
                    onClick={() => {
                      const res = fulfillCustomerOrder(false, selectedProduct.id);
                      if (res.ok) {
                        onSaleCompleted();
                        onSelectSlot(null);
                      }
                    }}
                    className="py-1.5 px-2 rounded-lg bg-[#F5A623] hover:bg-[#FBBF24] disabled:opacity-40 text-[#0B0F1A] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Sell to Guest</span>
                  </button>
                )}
              </div>

              {!selectedProduct.isCombo && (
                <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => orderWholesaleCrate(selectedProduct.id, 4, 'local')}
                    className="py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-[10px] font-semibold text-emerald-200 cursor-pointer"
                  >
                    Restock +4 (${selectedProduct.wholesaleCost * 4})
                  </button>
                  <button
                    type="button"
                    onClick={() => orderWholesaleCrate(selectedProduct.id, 8, 'bulk_import')}
                    className="py-1.5 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-[10px] font-semibold text-sky-200 cursor-pointer"
                  >
                    Freight +8 (-20%)
                  </button>
                </div>
              )}

              {/* Swap Slot Product */}
              <div className="pt-1 border-t border-white/10">
                <label className="block text-[10px] text-[#9CA3AF] mb-1">
                  Display Item on This Slot
                </label>
                <select
                  value={selectedProduct.id}
                  onChange={(e) => assignDisplaySlot(selectedSlotIndex, e.target.value || null)}
                  className="w-full rounded-lg bg-[#0D1322] border border-white/15 px-2 py-1.5 text-[11px] text-[#F4F6FA] focus:outline-none focus:border-[#F5A623]"
                >
                  <option value="">Clear Slot</option>
                  {assignableProducts.map((ap) => (
                    <option key={ap.id} value={ap.id}>
                      {ap.label} (×{ap.stock})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2.5">
              <p className="text-[11px] text-[#9CA3AF]">
                Place an in-stock firework or Party Combo Box here, or order a quick crate to display.
              </p>
              {assignableProducts.length > 0 && (
                <div>
                  <label className="block text-[10px] text-[#9CA3AF] mb-1">
                    Place Stocked Item on Slot #{selectedSlotIndex + 1}
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) assignDisplaySlot(selectedSlotIndex, e.target.value);
                    }}
                    className="w-full rounded-lg bg-[#0D1322] border border-white/15 px-2 py-1.5 text-[11px] text-[#F4F6FA]"
                  >
                    <option value="">Choose stocked firework or combo…</option>
                    {assignableProducts.map((ap) => (
                      <option key={ap.id} value={ap.id}>
                        {ap.label} (×{ap.stock})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="pt-1 border-t border-white/10">
                <div className="text-[10px] text-[#9CA3AF] mb-1.5">Quick Instant Restock (+4)</div>
                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  {quickRestockPool.map((fw) => (
                    <button
                      key={fw.id}
                      type="button"
                      onClick={() => {
                        const ok = orderWholesaleCrate(fw.id, 4, 'local');
                        if (ok) assignDisplaySlot(selectedSlotIndex, fw.id);
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] text-[#F4F6FA] cursor-pointer"
                    >
                      <span className="truncate">{fw.name}</span>
                      <span className="font-mono-num text-[#FCD34D] shrink-0 ml-2">
                        ${fw.wholesaleCost * 4}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. BOTTOM-LEFT WALK-UP CUSTOMER DIALOGUE & CHECKOUT CARD (ONLY AT COUNTER) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute left-4 bottom-20 flex flex-col gap-2 w-[356px] max-w-[calc(100%-32px)]"
      >
        {previewFirework && (
          <MiniBurstPreviewCanvas
            item={previewFirework}
            primaryHex={previewPrimaryHex}
            secondaryHex={previewSecondaryHex}
            onClose={() => setPreviewItemId(null)}
          />
        )}

        {isCustomerAtCounter && activeOrder ? (
          <div
            className={`pyro-glass-modal rounded-2xl p-3.5 border shadow-2xl ${
              activeOrder.archetype === 'vip_planner'
                ? 'border-[#F5A623]/60'
                : activeOrder.archetype === 'safety_inspector'
                  ? 'border-[#F472B6]/55'
                  : 'border-white/15'
            }`}
          >
            {/* Header row: Archetype badge, loyalty, mood */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${
                    ARCHETYPE_BADGE[activeOrder.archetype].bgClass
                  }`}
                >
                  {ARCHETYPE_BADGE[activeOrder.archetype].label}
                </span>
                {activeOrder.loyaltyLevel && activeOrder.loyaltyLevel > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono-num text-emerald-300 font-semibold">
                    Lv {activeOrder.loyaltyLevel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span
                  className={`px-1.5 py-0.5 rounded font-semibold capitalize ${
                    activeOrder.mood === 'happy'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : activeOrder.mood === 'neutral'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {activeOrder.mood}
                </span>
                <span className="font-mono-num text-[#9CA3AF]">
                  {Math.max(0, Math.ceil(activeOrder.patienceRemaining))}s
                </span>
              </div>
            </div>

            {/* Slim patience meter */}
            <div className="mt-2 h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(0, Math.min(100, (activeOrder.patienceRemaining / Math.max(1, activeOrder.patienceSeconds)) * 100))}%`,
                  backgroundColor:
                    activeOrder.mood === 'happy'
                      ? '#34D399'
                      : activeOrder.mood === 'neutral'
                        ? '#F5A623'
                        : '#F87171',
                }}
              />
            </div>

            {/* Customer identity & speech quote */}
            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-sm font-bold text-[#F4F6FA] truncate">
                  {activeOrder.customerName}
                </div>
                <div className="text-[10px] text-[#9CA3AF] truncate">{activeOrder.customerTitle}</div>
              </div>
              <p className="mt-1 text-[12px] leading-snug text-[#E2E8F0] italic bg-white/[0.04] rounded-lg px-2.5 py-1.5 border border-white/8">
                &ldquo;{activeOrder.note}&rdquo;
              </p>
            </div>

            {/* SAFETY INSPECTOR FLOW */}
            {activeOrder.archetype === 'safety_inspector' ? (
              <div className="mt-3 space-y-2.5">
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/8">
                    <span className="text-[#E5E7EB]">Fire Extinguisher Prop</span>
                    {hasExtinguisher ? (
                      <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!isSandbox && cash < 140}
                        onClick={() => buyShopUpgrade('fire_extinguisher')}
                        className="px-2 py-0.5 rounded bg-[#F5A623] text-[#0B0F1A] text-[10px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Install ($140)
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/8">
                    <span className="text-[#E5E7EB]">Clean Stocked Table (2+ Slots)</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        stockedSlotCount >= 2 ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {stockedSlotCount}/2
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resolveSafetyInspection();
                    onSaleCompleted();
                  }}
                  className="w-full py-2 rounded-xl bg-gradient-to-r from-[#EC4899] to-[#F5A623] text-[#0B0F1A] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Submit to Safety Inspection</span>
                </button>
              </div>
            ) : (
              /* STANDARD / BARGAIN / FIESTA / REGULAR / VIP BUYER FLOW */
              <div className="mt-3 space-y-2.5">
                {orderProduct && (
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: orderProduct.accentHex }}
                        />
                        <span className="text-xs font-bold text-[#F4F6FA] truncate">
                          {activeOrder.quantity}× {orderProduct.name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#9CA3AF]">
                        <span
                          className={
                            hasOrderStock ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'
                          }
                        >
                          {hasOrderStock
                            ? `In Stock (${isSandbox ? '∞' : orderStock})`
                            : `Need ${activeOrder.quantity} (Have ${orderStock})`}
                        </span>
                        {activeOrder.requestedPalette && (
                          <span className="flex items-center gap-1">
                            · Palette:
                            {activeOrder.requestedPalette.map((cid) => (
                              <span
                                key={cid}
                                className="w-2 h-2 rounded-full inline-block"
                                style={{ backgroundColor: CHEMICAL_SALTS[cid]?.hdrHex ?? '#FFF' }}
                              />
                            ))}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono-num font-extrabold text-[#FCD34D]">
                        ${orderTotalPrice.toLocaleString()}
                      </div>
                      <div className="text-[10px] font-mono-num text-[#9CA3AF]">
                        ${orderUnitPrice}/ea
                      </div>
                    </div>
                  </div>
                )}

                {/* Quick Restock Helper if player doesn't have enough stock */}
                {orderProduct && !hasOrderStock && !orderProduct.isCombo && (
                  <button
                    type="button"
                    onClick={() => orderWholesaleCrate(orderProduct.id, Math.max(4, activeOrder.quantity), 'local')}
                    className="w-full py-1.5 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[11px] font-semibold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>
                      Express Courier +{Math.max(4, activeOrder.quantity)} ($
                      {(orderProduct.wholesaleCost * Math.max(4, activeOrder.quantity)).toLocaleString()})
                    </span>
                  </button>
                )}

                {/* Haggle Controls (Bargain Hunter or active counter-offer) */}
                {activeOrder.haggleOfferTotal !== undefined &&
                  activeOrder.haggleAcceptedTotal === undefined && (
                    <div className="rounded-xl bg-[#22D3EE]/10 border border-[#22D3EE]/35 p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-[#67E8F9] font-semibold">
                        <span className="flex items-center gap-1">
                          <Handshake className="w-3 h-3" /> Counter-Offer Negotiation
                        </span>
                        <span className="font-mono-num">
                          Offer: ${activeOrder.haggleOfferTotal.toLocaleString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => haggleCustomerOrder('accept_discount')}
                          className="py-1 px-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 cursor-pointer"
                        >
                          Accept ${activeOrder.haggleOfferTotal}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = haggleCustomerOrder('meet_middle');
                            if (res.walked) onCustomerSkipped();
                          }}
                          className="py-1 px-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[10px] font-bold text-amber-200 cursor-pointer"
                        >
                          Meet Middle
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = haggleCustomerOrder('hold_firm');
                            if (res.walked) onCustomerSkipped();
                          }}
                          className="py-1 px-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-[10px] font-bold text-[#E5E7EB] cursor-pointer"
                        >
                          Hold Firm
                        </button>
                      </div>
                    </div>
                  )}

                {/* VIP Contract Offer Strip */}
                {activeOrder.vipContractOffer && (
                  <div className="rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/45 px-2.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-[#FCD34D] flex items-center gap-1">
                        <Award className="w-3 h-3" /> {activeOrder.vipContractOffer.eventTitle}
                      </div>
                      <div className="text-[10px] text-[#E5E7EB] truncate">
                        Bonus +${activeOrder.vipContractOffer.bonusPayout.toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => acceptVipContract()}
                      className="px-2.5 py-1 rounded-lg bg-[#F5A623] hover:bg-[#FBBF24] text-[#0B0F1A] text-[10px] font-extrabold shrink-0 cursor-pointer"
                    >
                      Accept Contract
                    </button>
                  </div>
                )}

                {/* Live Cashier Auto-Checkout Circular Progress Ring */}
                {staff.cashier.hired && shopSim.cashierActive && hasOrderStock && (
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
                    <div className="flex items-center gap-2">
                      <svg className="w-7 h-7 -rotate-90 shrink-0" viewBox="0 0 28 28">
                        <circle
                          cx="14"
                          cy="14"
                          r={cashierRingRadius}
                          fill="none"
                          stroke="rgba(255,255,255,0.12)"
                          strokeWidth="2.5"
                        />
                        <circle
                          cx="14"
                          cy="14"
                          r={cashierRingRadius}
                          fill="none"
                          stroke="#34D399"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeDasharray={cashierRingCirc}
                          strokeDashoffset={cashierRingOffset}
                          className="transition-all duration-200"
                        />
                      </svg>
                      <div className="text-[11px] leading-tight">
                        <div className="font-semibold text-emerald-200">
                          Cashier Lv {staff.cashier.level} ringing up…
                        </div>
                        <div className="text-[10px] text-emerald-300/75">
                          Or click Ring Up Sale now
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-emerald-300">
                      {cashierProgressPct}%
                    </span>
                  </div>
                )}

                {/* Primary Counter Action Buttons */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!hasOrderStock}
                    onClick={() => {
                      const res = fulfillCustomerOrder(false);
                      if (res.ok) onSaleCompleted();
                    }}
                    className="col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#FBBF24] hover:brightness-110 disabled:opacity-40 text-[#0B0F1A] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Ring Up Sale · ${orderTotalPrice.toLocaleString()}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!orderProduct?.fireworkItem}
                    onClick={() =>
                      setPreviewItemId((prev) =>
                        prev === activeOrder.requestedItemId ? null : activeOrder.requestedItemId,
                      )
                    }
                    className="py-1.5 px-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.13] disabled:opacity-40 border border-white/12 text-[11px] font-semibold text-[#E5E7EB] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Preview Effect</span>
                  </button>

                  <button
                    type="button"
                    disabled={!bestUpsellCandidate || Boolean(activeOrder.upsellAttempted)}
                    onClick={() => {
                      if (bestUpsellCandidate) attemptUpsellCustomer(bestUpsellCandidate.id);
                    }}
                    title={
                      bestUpsellCandidate
                        ? `Recommend ${bestUpsellCandidate.name} ($${bestUpsellCandidate.price})`
                        : 'Stock a higher-value item on the table to upsell'
                    }
                    className="py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>
                      {activeOrder.upsellAttempted
                        ? 'Upsold'
                        : bestUpsellCandidate
                          ? 'Upsell'
                          : 'No Upsell'}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    skipCustomerOrder();
                    onCustomerSkipped();
                  }}
                  className="w-full py-1 text-[10px] text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
                >
                  Decline / Call Next Guest
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className={`pyro-glass rounded-xl px-3 py-2 border flex items-center gap-2 text-[11px] font-medium ${lifecycleStatus.tone}`}>
            {lifecycleStatus.icon}
            <span className="truncate">{lifecycleStatus.text}</span>
          </div>
        )}
      </div>
    </div>
  );
};
