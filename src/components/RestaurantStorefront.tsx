import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { resolveRestaurantCoverSrc } from '../data/restaurantAssets';
import {
  DigitalMenu,
  DigitalMenuCategory,
  DigitalMenuItem,
  FulfillmentType,
  MenuGalleryImage,
  PaymentMethodType,
  RestaurantCartItem,
  RestaurantOrder,
  RestaurantProfile,
} from '../types';
import { cloneDigitalMenuTheme, formatMenuPriceBrl } from '../utils/digitalMenu';
import {
  calculateRestaurantCartTotals,
  FULFILLMENT_LABELS,
  getStartingPriceForItem,
  isMenuItemAvailableNow,
  isRestaurantOpenNow,
  itemHasVariationsOrOptions,
  PAYMENT_LABELS,
  reconcileCartWithLiveCatalog,
  resolveSelectedItemUnitPrice,
  validateAge18Requirement,
} from '../utils/restaurantCatalog';
import { submitRestaurantOrder } from '../utils/serverApi';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Image as ImageIcon,
  Info,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  UtensilsCrossed,
  X,
  ZoomIn,
} from 'lucide-react';

interface RestaurantStorefrontProps {
  variant?: 'section' | 'modal';
  onCloseModal?: () => void;
}

const CART_STORAGE_KEY = 'raizes_o_capote_cart_v1';

function buildCartLineId(params: {
  menuId: string;
  itemId: string;
  variationId?: string;
  flavor?: string;
  milkOptionId?: string;
  removedAccompaniments?: string[];
  addons?: Array<{ id: string; quantity: number }>;
  notes?: string;
}): string {
  const addonsKey = (params.addons || [])
    .filter((a) => a.quantity > 0)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => `${a.id}:${a.quantity}`)
    .join(',');
  const removedKey = [...(params.removedAccompaniments || [])].sort().join(',');
  const noteKey = (params.notes || '').trim();
  return [
    params.menuId,
    params.itemId,
    params.variationId || '-',
    params.flavor || '-',
    params.milkOptionId || '-',
    removedKey || '-',
    addonsKey || '-',
    noteKey || '-',
  ].join('|');
}

function loadStoredCart(): RestaurantCartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const RestaurantStorefront: React.FC<RestaurantStorefrontProps> = ({
  variant = 'section',
  onCloseModal,
}) => {
  const {
    activeRestaurants,
    restaurants,
    defaultRestaurant,
    activeDigitalMenus,
    digitalMenus,
    defaultDigitalMenu,
    settings,
    isCloudAdmin,
    isRestaurantAdmin,
    openAdminTo,
  } = useApp();

  const availableRestaurants = useMemo(
    () => (activeRestaurants.length > 0 ? activeRestaurants : restaurants),
    [activeRestaurants, restaurants]
  );

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    () => defaultRestaurant?.id || availableRestaurants[0]?.id || 'rest-o-capote'
  );

  const currentRestaurant = useMemo<RestaurantProfile | undefined>(() => {
    return (
      availableRestaurants.find((r) => r.id === selectedRestaurantId) ||
      defaultRestaurant ||
      availableRestaurants[0]
    );
  }, [availableRestaurants, selectedRestaurantId, defaultRestaurant]);

  const restaurantMenus = useMemo<DigitalMenu[]>(() => {
    const allActive = activeDigitalMenus.length > 0 ? activeDigitalMenus : digitalMenus;
    if (!currentRestaurant) return allActive;
    const matched = allActive.filter(
      (m) =>
        m.restaurantId === currentRestaurant.id ||
        (!m.restaurantId && currentRestaurant.id === 'rest-o-capote')
    );
    return matched.length > 0 ? matched : allActive;
  }, [activeDigitalMenus, digitalMenus, currentRestaurant]);

  const [selectedMenuId, setSelectedMenuId] = useState<string>('');
  const currentMenu = useMemo<DigitalMenu | null>(() => {
    return (
      restaurantMenus.find((m) => m.id === selectedMenuId) ||
      restaurantMenus.find((m) => m.isDefault) ||
      restaurantMenus[0] ||
      defaultDigitalMenu ||
      null
    );
  }, [restaurantMenus, selectedMenuId, defaultDigitalMenu]);

  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const menuListRef = useRef<HTMLDivElement | null>(null);

  // Cart State (persisted to localStorage and reconciled with live catalog)
  const [cart, setCart] = useState<RestaurantCartItem[]>(() => loadStoredCart());
  const [reconciliationNotice, setReconciliationNotice] = useState<string | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [zoomedMenuImage, setZoomedMenuImage] = useState<MenuGalleryImage | null>(null);

  // Customization Modal State
  const [customizingItem, setCustomizingItem] = useState<DigitalMenuItem | null>(null);
  const [customVariationId, setCustomVariationId] = useState<string | undefined>(undefined);
  const [customFlavor, setCustomFlavor] = useState<string | undefined>(undefined);
  const [customMilkId, setCustomMilkId] = useState<string | undefined>(undefined);
  const [customRemovedAcc, setCustomRemovedAcc] = useState<string[]>([]);
  const [customAddons, setCustomAddons] = useState<Record<string, number>>({});
  const [customQty, setCustomQty] = useState<number>(1);
  const [customNotes, setCustomNotes] = useState<string>('');
  const [modalAgeConfirmed, setModalAgeConfirmed] = useState<boolean>(false);
  const [modalBirthYear, setModalBirthYear] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Checkout State
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [deliveryRegion, setDeliveryRegion] = useState<string>('');
  const [addressReference, setAddressReference] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('pix');
  const [cashChangeFor, setCashChangeFor] = useState<string>('');
  const [generalNotes, setGeneralNotes] = useState<string>('');
  const [checkoutAgeConfirmed, setCheckoutAgeConfirmed] = useState<boolean>(false);
  const [checkoutBirthYear, setCheckoutBirthYear] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [confirmedOrderResult, setConfirmedOrderResult] = useState<{
    order: RestaurantOrder;
    whatsappUrl: string;
  } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  // Reconcile cart whenever live digital menus refresh
  useEffect(() => {
    if (cart.length === 0 || digitalMenus.length === 0) return;
    const reconciled = reconcileCartWithLiveCatalog(cart, digitalMenus);
    const changed =
      reconciled.priceUpdatedCount > 0 ||
      reconciled.removedNames.length > 0 ||
      reconciled.items.length !== cart.length;
    if (changed) {
      setCart(reconciled.items);
      const messages: string[] = [];
      if (reconciled.priceUpdatedCount > 0) {
        messages.push('Preços atualizados conforme o cardápio vigente.');
      }
      if (reconciled.removedNames.length > 0) {
        messages.push(`Itens indisponíveis removidos: ${reconciled.removedNames.join(', ')}.`);
      }
      if (messages.length > 0) {
        setReconciliationNotice(messages.join(' '));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digitalMenus]);

  // Reset category filter when switching restaurant/menu
  useEffect(() => {
    setActiveCategoryId('all');
    setSearchQuery('');
  }, [currentRestaurant?.id, currentMenu?.id]);

  // Ensure fulfillment & payment default to enabled options for active restaurant
  useEffect(() => {
    if (!currentRestaurant) return;
    const modalities = currentRestaurant.deliveryConfig?.enabledModalities || [
      'delivery',
      'pickup',
      'dine_in',
    ];
    if (!modalities.includes(fulfillmentType)) {
      setFulfillmentType(modalities[0] || 'delivery');
    }
    const payments = currentRestaurant.deliveryConfig?.acceptedPayments || [
      'pix',
      'cash',
      'debit',
      'credit',
    ];
    if (!payments.includes(paymentMethod)) {
      setPaymentMethod(payments[0] || 'pix');
    }
  }, [currentRestaurant, fulfillmentType, paymentMethod]);

  const theme = useMemo(() => cloneDigitalMenuTheme(currentMenu?.theme), [currentMenu?.theme]);

  const openStatus = useMemo(
    () =>
      currentRestaurant
        ? isRestaurantOpenNow(currentRestaurant)
        : {
            isOpen: true,
            label: 'Aberto agora' as const,
            detail: 'Segunda a domingo, das 09h às 17h',
          },
    [currentRestaurant]
  );

  const visibleCategories = useMemo<DigitalMenuCategory[]>(() => {
    if (!currentMenu) return [];
    return [...currentMenu.categories]
      .filter((c) => c.visible !== false)
      .sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const sortedItems = useMemo<DigitalMenuItem[]>(() => {
    if (!currentMenu) return [];
    const visibleCatIds = new Set(visibleCategories.map((c) => c.id));
    return [...currentMenu.items]
      .filter((item) => visibleCatIds.has(item.categoryId))
      .sort((a, b) => a.order - b.order);
  }, [currentMenu, visibleCategories]);

  const sortedMenuImages = useMemo<MenuGalleryImage[]>(() => {
    if (!currentMenu || !Array.isArray(currentMenu.menuImages)) return [];
    return [...currentMenu.menuImages]
      .filter((img) => Boolean(img.url))
      .sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedItems.filter((item) => {
      if (activeCategoryId !== 'all' && item.categoryId !== activeCategoryId) {
        return false;
      }
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.accompaniments || []).some((a) => a.toLowerCase().includes(q)) ||
          (item.flavors || []).some((f) => f.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [sortedItems, activeCategoryId, searchQuery]);

  const groupedSections = useMemo(() => {
    const cats =
      activeCategoryId === 'all'
        ? visibleCategories
        : visibleCategories.filter((c) => c.id === activeCategoryId);
    return cats
      .map((category) => ({
        category,
        items: filteredItems.filter((item) => item.categoryId === category.id),
      }))
      .filter((section) => section.items.length > 0);
  }, [visibleCategories, filteredItems, activeCategoryId]);

  const restaurantCartItems = useMemo(() => {
    if (!currentRestaurant) return cart;
    return cart.filter((c) => c.restaurantId === currentRestaurant.id);
  }, [cart, currentRestaurant]);

  const cartTotals = useMemo(() => {
    const config = currentRestaurant?.deliveryConfig || {
      enabledModalities: ['delivery', 'pickup', 'dine_in'] as FulfillmentType[],
      deliveryFee: 0,
      freeDeliveryMin: 0,
      minOrderValue: 0,
      estimatedPrepMinutes: 40,
      discountPercent: 0,
      servedRegions: [],
      acceptedPayments: ['pix', 'cash', 'debit', 'credit'] as PaymentMethodType[],
    };
    return calculateRestaurantCartTotals(restaurantCartItems, config, fulfillmentType);
  }, [restaurantCartItems, currentRestaurant, fulfillmentType]);

  const openCustomizeModal = (item: DigitalMenuItem) => {
    const firstAvailableVar =
      item.variations?.find((v) => v.available !== false) || item.variations?.[0];
    setCustomizingItem(item);
    setCustomVariationId(firstAvailableVar?.id);
    setCustomFlavor(item.flavors?.[0]);
    setCustomMilkId(item.milkOptions?.[0]?.id);
    setCustomRemovedAcc([]);
    setCustomAddons({});
    setCustomQty(1);
    setCustomNotes('');
    setModalError(null);
  };

  const addSimpleItemDirectly = (item: DigitalMenuItem, category?: DigitalMenuCategory) => {
    if (!currentRestaurant || !currentMenu) return;
    if (item.requiresAge18 || category?.requiresAge18 || itemHasVariationsOrOptions(item)) {
      openCustomizeModal(item);
      return;
    }
    const resolved = resolveSelectedItemUnitPrice(item);
    const cartItemId = buildCartLineId({
      menuId: currentMenu.id,
      itemId: item.id,
    });
    const newEntry: RestaurantCartItem = {
      cartItemId,
      restaurantId: currentRestaurant.id,
      menuId: currentMenu.id,
      itemId: item.id,
      itemName: item.name,
      categoryId: category?.id || item.categoryId || 'outros',
      categoryName: category?.name || 'Cardápio',
      unitPrice: resolved.unitPrice,
      quantity: 1,
      requiresAge18: false,
      photo: item.photo,
    };
    setCart((prev) => {
      const existing = prev.find((c) => c.cartItemId === cartItemId);
      if (existing) {
        return prev.map((c) =>
          c.cartItemId === cartItemId ? { ...c, quantity: Math.min(50, c.quantity + 1) } : c
        );
      }
      return [...prev, newEntry];
    });
  };

  const modalPriceInfo = useMemo(() => {
    if (!customizingItem) return null;
    const addonsList = Object.entries(customAddons)
      .filter(([, q]) => q > 0)
      .map(([id, quantity]) => ({ id, quantity }));
    return resolveSelectedItemUnitPrice(customizingItem, {
      variationId: customVariationId,
      milkOptionId: customMilkId,
      addons: addonsList,
    });
  }, [customizingItem, customVariationId, customMilkId, customAddons]);

  const handleConfirmCustomize = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customizingItem || !currentRestaurant || !currentMenu || !modalPriceInfo) return;
    const parentCat = visibleCategories.find((c) => c.id === customizingItem.categoryId);
    const requiresAge18 = Boolean(customizingItem.requiresAge18 || parentCat?.requiresAge18);

    if (requiresAge18) {
      const check = validateAge18Requirement(true, modalAgeConfirmed, modalBirthYear);
      if (!check.valid) {
        setModalError(check.error || 'Confirme ser maior de 18 anos.');
        return;
      }
      // Remember confirmed age at checkout level too so user doesn't have to re-type year unnecessarily
      setCheckoutAgeConfirmed(true);
      setCheckoutBirthYear(modalBirthYear);
    }

    const addonsList = modalPriceInfo.resolvedAddons;
    const cartItemId = buildCartLineId({
      menuId: currentMenu.id,
      itemId: customizingItem.id,
      variationId: customVariationId,
      flavor: customFlavor,
      milkOptionId: customMilkId,
      removedAccompaniments: customRemovedAcc,
      addons: addonsList.map((a) => ({ id: a.id, quantity: a.quantity })),
      notes: customNotes,
    });

    const newEntry: RestaurantCartItem = {
      cartItemId,
      restaurantId: currentRestaurant.id,
      menuId: currentMenu.id,
      itemId: customizingItem.id,
      itemName: customizingItem.name,
      categoryId: parentCat?.id || customizingItem.categoryId || 'outros',
      categoryName: parentCat?.name || 'Cardápio',
      variationId: customVariationId,
      variationLabel: modalPriceInfo.variationLabel,
      flavor: customFlavor,
      milkOptionId: customMilkId,
      milkOptionLabel: modalPriceInfo.milkOptionLabel,
      removedAccompaniments: customRemovedAcc.length > 0 ? customRemovedAcc : undefined,
      addons: addonsList.length > 0 ? addonsList : undefined,
      unitPrice: modalPriceInfo.unitPrice,
      quantity: Math.max(1, Math.min(50, customQty)),
      notes: customNotes.trim() || undefined,
      requiresAge18,
      photo: customizingItem.photo,
    };

    setCart((prev) => {
      const existing = prev.find((c) => c.cartItemId === cartItemId);
      if (existing) {
        return prev.map((c) =>
          c.cartItemId === cartItemId
            ? { ...c, quantity: Math.min(50, c.quantity + newEntry.quantity) }
            : c
        );
      }
      return [...prev, newEntry];
    });
    setCustomizingItem(null);
  };

  const adjustCartLineQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartItemId === cartItemId
            ? { ...c, quantity: Math.max(0, Math.min(50, c.quantity + delta)) }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const removeCartLine = (cartItemId: string) => {
    setCart((prev) => prev.filter((c) => c.cartItemId !== cartItemId));
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRestaurant || !currentMenu) return;
    setCheckoutError(null);

    if (restaurantCartItems.length === 0) {
      setCheckoutError('Adicione pelo menos um item ao carrinho antes de finalizar.');
      return;
    }
    if (!customerName.trim()) {
      setCheckoutError('Informe seu nome completo para o pedido.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 8) {
      setCheckoutError('Informe um telefone/WhatsApp válido para contato.');
      return;
    }
    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      setCheckoutError('Informe o endereço completo para entrega.');
      return;
    }
    const minOrderValue = currentRestaurant.deliveryConfig.minOrderValue ?? 0;
    if (minOrderValue > 0 && cartTotals.subtotal < minOrderValue) {
      setCheckoutError(
        `O pedido mínimo para este restaurante é ${formatMenuPriceBrl(minOrderValue)}.`
      );
      return;
    }

    if (cartTotals.hasAlcoholicItems) {
      const ageCheck = validateAge18Requirement(
        true,
        checkoutAgeConfirmed,
        checkoutBirthYear
      );
      if (!ageCheck.valid) {
        setCheckoutError(ageCheck.error || 'Verificação +18 obrigatória.');
        return;
      }
    }

    setIsSubmittingOrder(true);
    try {
      const response = await submitRestaurantOrder({
        restaurantId: currentRestaurant.id,
        menuId: currentMenu.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        fulfillmentType,
        deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : undefined,
        deliveryRegion: fulfillmentType === 'delivery' ? deliveryRegion.trim() : undefined,
        addressReference: fulfillmentType === 'delivery' ? addressReference.trim() : undefined,
        paymentMethod,
        cashChangeFor:
          paymentMethod === 'cash' && Number(cashChangeFor) > 0
            ? Number(cashChangeFor)
            : undefined,
        generalNotes: generalNotes.trim() || undefined,
        ageConfirmed18Plus: cartTotals.hasAlcoholicItems ? checkoutAgeConfirmed : false,
        ageBirthYear: cartTotals.hasAlcoholicItems ? Number(checkoutBirthYear) : undefined,
        items: restaurantCartItems.map((item) => ({
          itemId: item.itemId,
          variationId: item.variationId,
          flavor: item.flavor,
          milkOptionId: item.milkOptionId,
          removedAccompaniments: item.removedAccompaniments,
          addons: item.addons?.map((a) => ({ id: a.id, quantity: a.quantity })),
          quantity: item.quantity,
          notes: item.notes,
        })),
      });

      setConfirmedOrderResult(response);
      // Clear only this restaurant's cart items
      setCart((prev) => prev.filter((c) => c.restaurantId !== currentRestaurant.id));
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o pedido. Tente novamente.'
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  if (!currentRestaurant || !currentMenu) {
    return (
      <div className="rounded-2xl bg-white border border-gray-200 p-8 text-center space-y-2 text-gray-600">
        <UtensilsCrossed size={28} className="mx-auto text-red-700/60" />
        <p className="font-semibold text-gray-900">Cardápio digital temporariamente indisponível</p>
        <p className="text-xs">Nenhum estabelecimento ativo publicado no momento.</p>
      </div>
    );
  }

  const coverResolved = resolveRestaurantCoverSrc(currentRestaurant.coverImage);
  const coverScale = currentRestaurant.coverCrop?.zoom ?? 1;
  const coverPosX = currentRestaurant.coverCrop?.posX ?? 50;
  const coverPosY = currentRestaurant.coverCrop?.posY ?? 50;
  const logoSrc = currentRestaurant.logo || currentMenu.logo;
  const logoScale = currentRestaurant.logoCrop?.zoom ?? 1;
  const logoPosX = currentRestaurant.logoCrop?.posX ?? 50;
  const logoPosY = currentRestaurant.logoCrop?.posY ?? 50;

  return (
    <div
      data-testid="restaurant-storefront"
      className={`bg-white text-gray-900 rounded-3xl border border-gray-200 shadow-xl overflow-hidden ${
        variant === 'modal' ? 'max-h-[92vh] flex flex-col' : ''
      }`}
    >
      {/* Multi-Restaurant Switcher (only shown if > 1 active establishment exists) */}
      {availableRestaurants.length > 1 && (
        <div className="bg-gray-50 border-b border-gray-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mr-1">
            Estabelecimentos:
          </span>
          {availableRestaurants.map((rest) => {
            const active = rest.id === currentRestaurant.id;
            return (
              <button
                key={rest.id}
                type="button"
                data-testid={`restaurant-switch-${rest.id}`}
                onClick={() => setSelectedRestaurantId(rest.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {rest.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Scrollable wrapper for modal mode */}
      <div className={variant === 'modal' ? 'overflow-y-auto flex-1' : ''}>
        {/* Restaurant Hero Cover & Storefront Header */}
        <div className="relative">
          <div className="relative h-52 sm:h-64 md:h-72 w-full bg-gray-900 overflow-hidden">
            <img
              src={coverResolved.src}
              alt={`Fachada ou ambiente ${currentRestaurant.name}`}
              style={{
                objectPosition: `${coverPosX}% ${coverPosY}%`,
                transform: coverScale !== 1 ? `scale(${coverScale})` : undefined,
              }}
              className="w-full h-full object-cover transition-transform"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/15"
              aria-hidden="true"
            />

            {/* Top right action controls inside cover */}
            <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2 z-10">
              {coverResolved.isIllustrative && (
                <span className="text-[10px] font-medium bg-black/65 text-white/90 px-2.5 py-1 rounded-md border border-white/15 backdrop-blur-xs">
                  Imagem ilustrativa · Substituível no painel
                </span>
              )}
              {variant === 'modal' && onCloseModal && (
                <button
                  type="button"
                  onClick={onCloseModal}
                  aria-label="Fechar cardápio digital"
                  className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-gray-900 shadow-md flex items-center justify-center cursor-pointer"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>

          {/* Floating Restaurant Profile Identity Card */}
          <div className="px-4 sm:px-8 pb-6 -mt-12 sm:-mt-14 relative z-10">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-md p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-gray-200 bg-white shadow-xs overflow-hidden flex items-center justify-center shrink-0">
                    {logoSrc ? (
                      <img
                        src={logoSrc}
                        alt={`Logotipo ${currentRestaurant.name}`}
                        style={{
                          objectPosition: `${logoPosX}% ${logoPosY}%`,
                          transform: logoScale !== 1 ? `scale(${logoScale})` : undefined,
                        }}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <div
                        style={{
                          backgroundColor: theme.highlightColor,
                          color: theme.secondaryColor,
                        }}
                        className="w-full h-full flex flex-col items-center justify-center"
                      >
                        <ChefHat size={28} />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        data-testid="restaurant-open-status"
                        className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                          openStatus.isOpen
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-red-50 text-red-800 border-red-200'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            openStatus.isOpen ? 'bg-emerald-600' : 'bg-red-600'
                          }`}
                        />
                        {openStatus.label}
                      </span>
                      <span className="text-xs text-gray-500">{openStatus.detail}</span>
                    </div>

                    <h3
                      data-testid="restaurant-storefront-name"
                      className="font-serif text-2xl sm:text-3xl font-bold text-gray-900 leading-tight"
                    >
                      {currentRestaurant.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                      {currentRestaurant.description}
                    </p>
                  </div>
                </div>

                {/* Primary CTAs */}
                <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="scroll-to-menu-btn"
                    onClick={() =>
                      menuListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    style={{ backgroundColor: theme.buttonColor }}
                    className="px-4 py-2.5 rounded-xl text-white text-xs font-bold uppercase tracking-wider shadow-xs hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Visualizar cardápio
                  </button>

                  {(sortedItems.length > 0 || restaurantCartItems.length > 0) && (
                    <button
                      type="button"
                      data-testid="open-cart-btn"
                      onClick={() => {
                        setConfirmedOrderResult(null);
                        setIsCartOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-gray-300 bg-gray-50 hover:bg-gray-100 text-gray-900 text-xs font-bold transition-colors cursor-pointer tabular-nums"
                    >
                      <ShoppingBag size={15} className="text-[#B91C1C]" />
                      <span>
                        Carrinho ({cartTotals.itemCount})
                        {cartTotals.itemCount > 0 ? ` · ${formatMenuPriceBrl(cartTotals.total)}` : ''}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Essential Store Info Bar */}
              <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-gray-700">
                <div className="flex items-start gap-2">
                  <MapPin size={15} className="text-[#B91C1C] shrink-0 mt-0.5" />
                  <span>{currentRestaurant.address}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock size={15} className="text-[#B91C1C] shrink-0 mt-0.5" />
                  <span>{currentRestaurant.openingHoursText}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Phone size={15} className="text-[#B91C1C] shrink-0 mt-0.5" />
                  <a
                    href={`tel:${currentRestaurant.phone.replace(/\D/g, '')}`}
                    className="font-semibold hover:text-[#B91C1C] transition-colors"
                  >
                    Delivery: {currentRestaurant.phone}
                  </a>
                </div>
              </div>

              {/* Editable Notices (Moquecas under reservation, etc.) & Pricing Transparency */}
              {currentRestaurant.specialNotices.length > 0 && (
                <div className="rounded-xl bg-amber-50/90 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    {currentRestaurant.specialNotices.map((notice, idx) => (
                      <p key={idx} className="font-medium leading-snug">
                        {notice}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {currentRestaurant.pricingDisclaimer && (
                <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                  <Info size={13} className="shrink-0 text-gray-400" />
                  <span>{currentRestaurant.pricingDisclaimer}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        <div ref={menuListRef} />

        {/* Sticky Category Tabs + Search + Quick Cart (only shown when menu items exist) */}
        {sortedItems.length > 0 && (
          <div className="sticky top-[62px] z-20 bg-white/98 backdrop-blur-md border-y border-gray-200 px-4 sm:px-8 py-3 space-y-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por prato, moqueca, suco, cerveja..."
                  aria-label="Buscar no cardápio do restaurante"
                  data-testid="restaurant-menu-search"
                  className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
                />
              </div>

              {restaurantMenus.length > 1 && (
                <select
                  aria-label="Selecionar cardápio"
                  value={currentMenu.id}
                  onChange={(e) => setSelectedMenuId(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-800"
                >
                  {restaurantMenus.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                data-testid="sticky-cart-btn"
                onClick={() => {
                  setConfirmedOrderResult(null);
                  setIsCartOpen(true);
                }}
                style={{ backgroundColor: theme.buttonColor }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-90 cursor-pointer tabular-nums shrink-0"
              >
                <ShoppingBag size={14} />
                <span>
                  {cartTotals.itemCount > 0
                    ? `${cartTotals.itemCount} ${
                        cartTotals.itemCount === 1 ? 'item' : 'itens'
                      } · ${formatMenuPriceBrl(cartTotals.total)}`
                    : 'Ver Pedido'}
                </span>
              </button>
            </div>

            {/* Horizontal category tabs */}
            <div
              role="tablist"
              aria-label="Categorias do cardápio do restaurante"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCategoryId === 'all'}
                onClick={() => setActiveCategoryId('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  activeCategoryId === 'all'
                    ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                Todas ({sortedItems.length})
              </button>

              {visibleCategories.map((cat) => {
                const count = sortedItems.filter((i) => i.categoryId === cat.id).length;
                if (count === 0) return null;
                const isSelected = activeCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`cat-tab-${cat.id}`}
                    onClick={() => setActiveCategoryId(cat.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Menu Images Space & Categorized Menu Grid */}
        <div className="p-4 sm:p-8 space-y-10 bg-gray-50/45 border-t border-gray-100">
          {reconciliationNotice && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-3">
              <span>{reconciliationNotice}</span>
              <button
                type="button"
                onClick={() => setReconciliationNotice(null)}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Ok
              </button>
            </div>
          )}

          {/* Dedicated Menu Images Gallery Space */}
          {sortedMenuImages.length > 0 && (
            <section
              data-testid="menu-images-space"
              aria-labelledby="menu-images-space-heading"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-1.5 h-6 rounded-full bg-[#B91C1C] shrink-0" />
                  <h4
                    id="menu-images-space-heading"
                    className="font-serif text-xl sm:text-2xl font-bold text-gray-900"
                  >
                    Cardápio &amp; Imagens
                  </h4>
                </div>
                {(isCloudAdmin || isRestaurantAdmin) && (
                  <button
                    type="button"
                    onClick={() => openAdminTo('digital-menus')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] border border-[#B91C1C]/30 bg-white hover:bg-red-50 px-3 py-1.5 rounded-xl cursor-pointer"
                  >
                    <Upload size={13} />
                    <span>Gerenciar imagens</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {sortedMenuImages.map((img, idx) => {
                  const zoom = img.crop?.zoom ?? 1;
                  const posX = img.crop?.posX ?? 50;
                  const posY = img.crop?.posY ?? 50;
                  return (
                    <figure
                      key={img.id}
                      data-testid={`menu-gallery-img-${img.id}`}
                      className="group relative bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                    >
                      <button
                        type="button"
                        onClick={() => setZoomedMenuImage(img)}
                        aria-label={
                          img.caption
                            ? `Ampliar imagem: ${img.caption}`
                            : `Ampliar página ${idx + 1} do cardápio`
                        }
                        className="relative block w-full aspect-[4/3] bg-gray-100 overflow-hidden cursor-zoom-in"
                      >
                        <img
                          src={img.url}
                          alt={img.caption || `Cardápio ${currentRestaurant.name} — imagem ${idx + 1}`}
                          style={{
                            objectPosition: `${posX}% ${posY}%`,
                            transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                          }}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 bg-black/70 text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg backdrop-blur-xs">
                          <ZoomIn size={13} />
                          <span>Ampliar</span>
                        </span>
                      </button>
                      {img.caption && (
                        <figcaption className="px-4 py-3 text-xs sm:text-sm font-medium text-gray-800 border-t border-gray-100">
                          {img.caption}
                        </figcaption>
                      )}
                    </figure>
                  );
                })}
              </div>
            </section>
          )}

          {/* Clean Empty Showcase when no products AND no menu images have been added yet */}
          {sortedItems.length === 0 && sortedMenuImages.length === 0 ? (
            <div
              data-testid="restaurant-menu-empty-space"
              className="py-12 px-6 text-center bg-white rounded-2xl border-2 border-dashed border-[#B91C1C]/25 space-y-4"
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 border border-[#B91C1C]/15 flex items-center justify-center text-[#B91C1C]">
                <ImageIcon size={26} />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="font-serif text-xl sm:text-2xl font-bold text-gray-900">
                  Espaço para o Cardápio e Imagens
                </h4>
                <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                  Este espaço está reservado para as fotografias do cardápio físico, pratos e
                  bebidas do estabelecimento, com valores atualizados diretamente pelo painel
                  administrativo.
                </p>
              </div>

              {(isCloudAdmin || isRestaurantAdmin) && (
                <button
                  type="button"
                  data-testid="empty-space-admin-btn"
                  onClick={() => openAdminTo('digital-menus')}
                  style={{ backgroundColor: theme.buttonColor }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-bold uppercase tracking-wider shadow-sm hover:opacity-90 cursor-pointer"
                >
                  <Upload size={15} />
                  <span>Adicionar Imagens ou Produtos</span>
                </button>
              )}
            </div>
          ) : sortedItems.length > 0 && groupedSections.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-gray-200 space-y-2">
              <UtensilsCrossed size={28} className="mx-auto text-gray-300" />
              <p className="text-sm font-semibold text-gray-800">
                Nenhum item encontrado para essa busca.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategoryId('all');
                  setSearchQuery('');
                }}
                className="text-xs font-bold text-[#B91C1C] underline cursor-pointer"
              >
                Mostrar todo o cardápio
              </button>
            </div>
          ) : (
            groupedSections.map(({ category, items }) => (
              <section key={category.id} aria-labelledby={`cat-heading-${category.id}`} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-3">
                    <span className="w-1.5 h-6 rounded-full bg-[#B91C1C] shrink-0" />
                    <h4
                      id={`cat-heading-${category.id}`}
                      className="font-serif text-xl sm:text-2xl font-bold text-gray-900"
                    >
                      {category.name}
                    </h4>
                    {category.requiresAge18 && (
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 rounded">
                        Proibido para menores de 18 anos
                      </span>
                    )}
                    <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
                  </div>
                  {category.specialNotice && (
                    <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                      <AlertTriangle size={13} className="shrink-0 text-amber-700" />
                      <span>{category.specialNotice}</span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {items.map((item) => {
                    const availability = isMenuItemAvailableNow(item, category);
                    const startingPrice = getStartingPriceForItem(item);
                    const hasOptions = itemHasVariationsOrOptions(item);
                    const hasVariations = Boolean(item.variations && item.variations.length > 0);
                    const isAge18 = Boolean(item.requiresAge18 || category.requiresAge18);
                    const qtyInCart = restaurantCartItems
                      .filter((c) => c.itemId === item.id)
                      .reduce((sum, c) => sum + c.quantity, 0);
                    const cropScale = item.photoCrop?.zoom ?? 1;
                    const cropX = item.photoCrop?.posX ?? 50;
                    const cropY = item.photoCrop?.posY ?? 50;

                    return (
                      <article
                        key={item.id}
                        data-testid={`storefront-dish-${item.id}`}
                        className={`bg-white rounded-2xl border overflow-hidden flex flex-col transition-all ${
                          qtyInCart > 0
                            ? 'border-[#B91C1C] ring-1 ring-[#B91C1C]/20 shadow-sm'
                            : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
                        } ${!availability.available ? 'opacity-70' : ''}`}
                      >
                        {/* Dish Image or Transparent Illustrative Placeholder */}
                        <div className="relative h-40 w-full bg-gray-100 overflow-hidden">
                          {item.photo ? (
                            <img
                              src={item.photo}
                              alt={item.name}
                              style={{
                                objectPosition: `${cropX}% ${cropY}%`,
                                transform: cropScale !== 1 ? `scale(${cropScale})` : undefined,
                              }}
                              className={`w-full h-full object-cover ${
                                !availability.available ? 'grayscale' : ''
                              }`}
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-red-50/70 via-white to-stone-50 flex flex-col items-center justify-center gap-1.5 px-4 text-center border-b border-gray-100">
                              <UtensilsCrossed size={22} className="text-[#B91C1C]/45" />
                              <span className="text-[11px] font-medium text-gray-500">
                                Imagem ilustrativa · Aguardando foto real
                              </span>
                            </div>
                          )}

                          {!availability.available && (
                            <span className="absolute top-2.5 left-2.5 bg-gray-900/85 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded">
                              {availability.badge || 'Indisponível'}
                            </span>
                          )}

                          {qtyInCart > 0 && availability.available && (
                            <span className="absolute top-2.5 right-2.5 bg-[#B91C1C] text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow flex items-center gap-1 tabular-nums">
                              <Check size={12} />
                              {qtyInCart} no carrinho
                            </span>
                          )}
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h5 className="font-serif text-base font-bold text-gray-900 leading-snug">
                                {item.name}
                              </h5>
                              <span className="text-sm font-extrabold text-[#B91C1C] tabular-nums shrink-0 text-right">
                                {startingPrice > 0
                                  ? hasVariations
                                    ? `A partir de ${formatMenuPriceBrl(startingPrice)}`
                                    : formatMenuPriceBrl(startingPrice)
                                  : 'Sob consulta'}
                              </span>
                            </div>

                            {item.description && (
                              <p className="text-xs text-gray-600 leading-relaxed line-clamp-2">
                                {item.description}
                              </p>
                            )}

                            {item.accompaniments && item.accompaniments.length > 0 && (
                              <p className="text-[11px] text-gray-500 leading-snug">
                                Acompanha: {item.accompaniments.join(', ')}
                              </p>
                            )}

                            {isAge18 && (
                              <p className="text-[11px] font-semibold text-amber-800">
                                +18 · Venda proibida para menores de 18 anos
                              </p>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openCustomizeModal(item)}
                              aria-label={`Personalizar ou ver detalhes de ${item.name}`}
                              className="text-xs font-semibold text-gray-600 hover:text-[#B91C1C] underline-offset-2 hover:underline cursor-pointer"
                            >
                              {hasOptions ? 'Ver tamanhos / opções' : 'Detalhes / Obs.'}
                            </button>

                            {availability.available ? (
                              <button
                                type="button"
                                data-testid={`add-dish-${item.id}`}
                                onClick={() =>
                                  hasOptions
                                    ? openCustomizeModal(item)
                                    : addSimpleItemDirectly(item, category)
                                }
                                style={{ backgroundColor: theme.buttonColor }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-white text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                              >
                                <Plus size={14} />
                                <span>{hasOptions ? 'Personalizar' : 'Adicionar'}</span>
                              </button>
                            ) : (
                              <span className="text-[11px] font-semibold text-gray-500">
                                {availability.badge || 'Indisponível'}
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      {/* Dish Customization Modal */}
      {customizingItem && modalPriceInfo && (
        <div
          className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label={`Personalizar ${customizingItem.name}`}
          data-testid="customize-dish-modal"
          onClick={() => setCustomizingItem(null)}
        >
          <form
            onSubmit={handleConfirmCustomize}
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-gray-900 rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-gray-200"
          >
            <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h4 className="font-serif text-xl font-bold text-gray-900">
                  {customizingItem.name}
                </h4>
                {customizingItem.description && (
                  <p className="text-xs text-gray-600 mt-0.5">{customizingItem.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                aria-label="Fechar personalização"
                className="w-8 h-8 rounded-full border border-gray-200 hover:bg-gray-50 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {/* Variations (Sizes / Jarra / Copo) */}
              {customizingItem.variations && customizingItem.variations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Escolha o tamanho / opção *
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {customizingItem.variations.map((v) => {
                      const disabled = v.available === false;
                      const selected = customVariationId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={disabled}
                          data-testid={`var-option-${v.id}`}
                          onClick={() => setCustomVariationId(v.id)}
                          className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-45 ${
                            selected
                              ? 'border-[#B91C1C] bg-red-50/70 ring-1 ring-[#B91C1C]/25'
                              : 'border-gray-200 bg-white hover:bg-gray-50'
                          }`}
                        >
                          <span className="text-xs font-semibold text-gray-900">{v.label}</span>
                          <span className="text-xs font-extrabold text-[#B91C1C] tabular-nums">
                            {formatMenuPriceBrl(v.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Regional Flavors */}
              {customizingItem.flavors && customizingItem.flavors.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Escolha o sabor *
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {customizingItem.flavors.map((flavor) => {
                      const selected = customFlavor === flavor;
                      return (
                        <button
                          key={flavor}
                          type="button"
                          data-testid={`flavor-option-${flavor}`}
                          onClick={() => setCustomFlavor(flavor)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            selected
                              ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                              : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                          }`}
                        >
                          {flavor}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Milk Options (Com leite / Sem leite) */}
              {customizingItem.milkOptions && customizingItem.milkOptions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Preparo *
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {customizingItem.milkOptions.map((milk) => {
                      const selected = customMilkId === milk.id;
                      return (
                        <button
                          key={milk.id}
                          type="button"
                          data-testid={`milk-option-${milk.id}`}
                          onClick={() => setCustomMilkId(milk.id)}
                          className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            selected
                              ? 'border-[#B91C1C] bg-red-50/70 text-[#B91C1C] ring-1 ring-[#B91C1C]/25'
                              : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                          }`}
                        >
                          {milk.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Accompaniments (allow removing items) */}
              {customizingItem.accompaniments && customizingItem.accompaniments.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Acompanhamentos incluídos
                  </p>
                  {customizingItem.customizableAccompaniments ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-gray-500">
                        Desmarque caso deseje retirar algum acompanhamento:
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {customizingItem.accompaniments.map((acc) => {
                          const removed = customRemovedAcc.includes(acc);
                          return (
                            <label
                              key={acc}
                              className="flex items-center gap-2 text-xs text-gray-800 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={!removed}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setCustomRemovedAcc((prev) => prev.filter((x) => x !== acc));
                                  } else {
                                    setCustomRemovedAcc((prev) => [...prev, acc]);
                                  }
                                }}
                                className="w-4 h-4 accent-[#B91C1C]"
                              />
                              <span className={removed ? 'line-through text-gray-400' : ''}>
                                {acc}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
                      {customizingItem.accompaniments.join(', ')}
                    </p>
                  )}
                </div>
              )}

              {/* Optional Addons */}
              {customizingItem.addons && customizingItem.addons.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Adicionais opcionais
                  </p>
                  <div className="space-y-2">
                    {customizingItem.addons
                      .filter((a) => a.available !== false)
                      .map((addon) => {
                        const qty = customAddons[addon.id] || 0;
                        return (
                          <div
                            key={addon.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-gray-900">{addon.name}</span>
                              <span className="text-[#B91C1C] font-bold ml-2 tabular-nums">
                                +{formatMenuPriceBrl(addon.price)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={qty <= 0}
                                onClick={() =>
                                  setCustomAddons((prev) => ({
                                    ...prev,
                                    [addon.id]: Math.max(0, (prev[addon.id] || 0) - 1),
                                  }))
                                }
                                aria-label={`Remover adicional ${addon.name}`}
                                className="w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="w-5 text-center font-bold tabular-nums">{qty}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomAddons((prev) => ({
                                    ...prev,
                                    [addon.id]: Math.min(10, (prev[addon.id] || 0) + 1),
                                  }))
                                }
                                aria-label={`Adicionar adicional ${addon.name}`}
                                className="w-7 h-7 rounded-full bg-[#B91C1C] text-white flex items-center justify-center cursor-pointer"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* +18 Age Verification Gate */}
              {(customizingItem.requiresAge18 ||
                visibleCategories.find((c) => c.id === customizingItem.categoryId)?.requiresAge18) && (
                <div
                  data-testid="age18-modal-gate"
                  className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-3"
                >
                  <p className="text-xs font-bold text-amber-950">
                    Verificação Obrigatória (+18) — Bebida Alcoólica
                  </p>
                  <label className="flex items-start gap-2 text-xs text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="age18-modal-checkbox"
                      checked={modalAgeConfirmed}
                      onChange={(e) => {
                        setModalAgeConfirmed(e.target.checked);
                        setModalError(null);
                      }}
                      className="w-4 h-4 accent-[#B91C1C] mt-0.5 shrink-0"
                    />
                    <span>Declaro que tenho 18 anos ou mais (Lei nº 13.106/2015).</span>
                  </label>
                  <div className="space-y-1">
                    <label
                      htmlFor="modal-birth-year"
                      className="block text-[11px] font-semibold text-amber-900"
                    >
                      Ano de nascimento *
                    </label>
                    <input
                      id="modal-birth-year"
                      type="number"
                      min={1900}
                      max={new Date().getFullYear()}
                      placeholder="Ex.: 1994"
                      data-testid="age18-modal-birthyear"
                      value={modalBirthYear}
                      onChange={(e) => {
                        setModalBirthYear(e.target.value);
                        setModalError(null);
                      }}
                      className="w-36 bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-sm font-semibold tabular-nums"
                    />
                  </div>
                </div>
              )}

              {/* Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="customize-dish-notes"
                  className="block text-xs font-bold uppercase tracking-wider text-gray-700"
                >
                  Observações para a cozinha (opcional)
                </label>
                <textarea
                  id="customize-dish-notes"
                  rows={2}
                  placeholder="Ex.: menos sal, gelo e limão à parte..."
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
                />
              </div>

              {modalError && (
                <div
                  role="alert"
                  data-testid="age18-modal-error"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-800"
                >
                  {modalError}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Diminuir quantidade"
                  disabled={customQty <= 1}
                  onClick={() => setCustomQty((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 rounded-full border border-gray-300 bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Minus size={15} />
                </button>
                <span className="w-7 text-center text-sm font-bold tabular-nums">{customQty}</span>
                <button
                  type="button"
                  aria-label="Aumentar quantidade"
                  onClick={() => setCustomQty((q) => Math.min(50, q + 1))}
                  className="w-9 h-9 rounded-full bg-[#B91C1C] text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus size={15} />
                </button>
              </div>

              <button
                type="submit"
                data-testid="confirm-customize-btn"
                style={{ backgroundColor: theme.buttonColor }}
                className="px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold shadow cursor-pointer hover:opacity-90 tabular-nums"
              >
                Adicionar · {formatMenuPriceBrl(modalPriceInfo.unitPrice * customQty)}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cart & Checkout Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-xs flex justify-end animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label="Carrinho e finalização do pedido"
          data-testid="restaurant-cart-drawer"
          onClick={() => setIsCartOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white text-gray-900 h-full flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingBag size={20} className="text-[#B91C1C]" />
                <h4 className="font-serif text-xl font-bold text-gray-900">
                  {confirmedOrderResult ? 'Pedido Registrado' : `Seu Pedido · ${currentRestaurant.name}`}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Fechar carrinho"
                className="w-9 h-9 rounded-full border border-gray-200 hover:bg-gray-50 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {confirmedOrderResult ? (
              <div
                data-testid="order-confirmation-receipt"
                className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1"
              >
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
                  <CheckCircle2 size={34} className="mx-auto text-emerald-700" />
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Comprovante de Pedido
                  </p>
                  <h5 className="font-serif text-2xl font-bold text-gray-900">
                    Pedido #{confirmedOrderResult.order.orderNumber}
                  </h5>
                  <p className="text-xs text-gray-600">
                    Registrado em {confirmedOrderResult.order.restaurantName}. Total:{' '}
                    <strong className="text-gray-900 tabular-nums">
                      {formatMenuPriceBrl(confirmedOrderResult.order.total)}
                    </strong>
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 p-4 space-y-2 text-xs">
                  <p className="font-bold text-gray-800 uppercase tracking-wider text-[11px]">
                    Resumo dos itens
                  </p>
                  {confirmedOrderResult.order.items.map((line, i) => (
                    <div key={i} className="flex justify-between gap-2 py-1 border-b border-gray-100 last:border-b-0">
                      <span>
                        {line.quantity}x {line.itemName}
                        {line.variationLabel ? ` (${line.variationLabel})` : ''}
                        {line.flavor ? ` · ${line.flavor}` : ''}
                        {line.milkOptionLabel ? ` · ${line.milkOptionLabel}` : ''}
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatMenuPriceBrl(line.lineTotal)}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-gray-200 flex justify-between font-bold text-sm text-gray-900 tabular-nums">
                    <span>Total</span>
                    <span>{formatMenuPriceBrl(confirmedOrderResult.order.total)}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 leading-relaxed">
                  <strong>Aviso importante:</strong> o botão abaixo encaminha seu pedido para o
                  atendimento do restaurante via WhatsApp e <strong>não</strong> confirma pagamento
                  online ou aceitação automática. A equipe confirmará o preparo com você.
                </div>

                <div className="flex flex-col gap-2.5">
                  <a
                    href={confirmedOrderResult.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="order-whatsapp-link"
                    className="w-full py-3.5 rounded-xl bg-[#25d366] hover:bg-[#20ba5a] text-white text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow"
                  >
                    <MessageCircle size={17} />
                    <span>Enviar Pedido pelo WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedOrderResult(null);
                      setIsCartOpen(false);
                    }}
                    className="w-full py-2.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Voltar ao cardápio
                  </button>
                </div>
              </div>
            ) : restaurantCartItems.length === 0 ? (
              <div className="p-8 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
                <ShoppingBag size={36} className="text-gray-300" />
                <p className="font-serif text-lg font-bold text-gray-900">
                  Seu carrinho está vazio
                </p>
                <p className="text-xs text-gray-500 max-w-xs">
                  Escolha entradas, moquecas, peixes ou bebidas no cardápio de{' '}
                  {currentRestaurant.name}.
                </p>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {/* Cart Items List */}
                  <div className="space-y-3">
                    {restaurantCartItems.map((line) => (
                      <div
                        key={line.cartItemId}
                        data-testid={`cart-line-${line.itemId}`}
                        className="rounded-2xl border border-gray-200 p-3.5 space-y-2 bg-gray-50/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-gray-900">{line.itemName}</p>
                            <p className="text-[11px] text-gray-600">
                              {[
                                line.variationLabel,
                                line.flavor ? `Sabor ${line.flavor}` : null,
                                line.milkOptionLabel,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {line.removedAccompaniments && line.removedAccompaniments.length > 0 && (
                              <p className="text-[11px] text-amber-800">
                                Sem: {line.removedAccompaniments.join(', ')}
                              </p>
                            )}
                            {line.notes && (
                              <p className="text-[11px] italic text-gray-500">Obs.: {line.notes}</p>
                            )}
                          </div>
                          <span className="font-bold text-sm text-[#B91C1C] tabular-nums shrink-0">
                            {formatMenuPriceBrl(line.unitPrice * line.quantity)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Diminuir ${line.itemName}`}
                              onClick={() => adjustCartLineQty(line.cartItemId, -1)}
                              className="w-7 h-7 rounded-full border border-gray-300 bg-white flex items-center justify-center cursor-pointer"
                            >
                              <Minus size={12} />
                            </button>
                            <span className="w-6 text-center text-xs font-bold tabular-nums">
                              {line.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Aumentar ${line.itemName}`}
                              onClick={() => adjustCartLineQty(line.cartItemId, 1)}
                              className="w-7 h-7 rounded-full bg-[#B91C1C] text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus size={12} />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeCartLine(line.cartItemId)}
                            aria-label={`Remover ${line.itemName} do carrinho`}
                            className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 size={13} />
                            Remover
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Fulfillment Modality */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Como deseja receber? *
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(currentRestaurant.deliveryConfig.enabledModalities || [
                        'delivery',
                        'pickup',
                        'dine_in',
                      ]).map((mod) => (
                        <button
                          key={mod}
                          type="button"
                          data-testid={`fulfillment-${mod}`}
                          onClick={() => setFulfillmentType(mod)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                            fulfillmentType === mod
                              ? 'border-[#B91C1C] bg-red-50/70 text-[#B91C1C]'
                              : 'border-gray-200 bg-white text-gray-700'
                          }`}
                        >
                          {FULFILLMENT_LABELS[mod]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Customer Contact */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="order-customer-name" className="block text-xs font-semibold text-gray-700">
                        Seu nome *
                      </label>
                      <input
                        id="order-customer-name"
                        type="text"
                        required
                        data-testid="checkout-name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Nome completo"
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="order-customer-phone" className="block text-xs font-semibold text-gray-700">
                        Telefone / WhatsApp *
                      </label>
                      <input
                        id="order-customer-phone"
                        type="tel"
                        required
                        data-testid="checkout-phone"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="(98) 9xxxx-xxxx"
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  {/* Delivery Address */}
                  {fulfillmentType === 'delivery' && (
                    <div className="space-y-3 rounded-2xl bg-gray-50 border border-gray-200 p-3.5">
                      <div className="space-y-1">
                        <label htmlFor="order-address" className="block text-xs font-semibold text-gray-700">
                          Endereço de entrega *
                        </label>
                        <input
                          id="order-address"
                          type="text"
                          required
                          data-testid="checkout-address"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Rua, número e bairro"
                          className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label htmlFor="order-region" className="block text-xs font-semibold text-gray-700">
                            Região / Localidade
                          </label>
                          {currentRestaurant.deliveryConfig.servedRegions.length > 0 ? (
                            <select
                              id="order-region"
                              value={deliveryRegion}
                              onChange={(e) => setDeliveryRegion(e.target.value)}
                              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm"
                            >
                              <option value="">Selecione...</option>
                              {currentRestaurant.deliveryConfig.servedRegions.map((reg) => (
                                <option key={reg} value={reg}>
                                  {reg}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id="order-region"
                              type="text"
                              value={deliveryRegion}
                              onChange={(e) => setDeliveryRegion(e.target.value)}
                              placeholder="Ex.: Centro da Raposa"
                              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm"
                            />
                          )}
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="order-reference" className="block text-xs font-semibold text-gray-700">
                            Ponto de referência
                          </label>
                          <input
                            id="order-reference"
                            type="text"
                            value={addressReference}
                            onChange={(e) => setAddressReference(e.target.value)}
                            placeholder="Opcional"
                            className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs sm:text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Payment Method */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Forma de pagamento (na entrega/local) *
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(currentRestaurant.deliveryConfig.acceptedPayments || [
                        'pix',
                        'cash',
                        'debit',
                        'credit',
                      ]).map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                            paymentMethod === method
                              ? 'border-[#B91C1C] bg-red-50/70 text-[#B91C1C]'
                              : 'border-gray-200 bg-white text-gray-700'
                          }`}
                        >
                          {PAYMENT_LABELS[method]}
                        </button>
                      ))}
                    </div>
                    {paymentMethod === 'cash' && (
                      <div className="space-y-1 pt-1">
                        <label htmlFor="cash-change" className="block text-xs font-semibold text-gray-700">
                          Troco para quanto? (R$ — opcional)
                        </label>
                        <input
                          id="cash-change"
                          type="number"
                          min={0}
                          step="1"
                          value={cashChangeFor}
                          onChange={(e) => setCashChangeFor(e.target.value)}
                          placeholder="Ex.: 200"
                          className="w-40 rounded-xl border border-gray-300 px-3 py-1.5 text-xs sm:text-sm"
                        />
                      </div>
                    )}
                  </div>

                  {/* Checkout 18+ Check when Alcohol in Cart */}
                  {cartTotals.hasAlcoholicItems && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 space-y-2.5">
                      <p className="text-xs font-bold text-amber-950">
                        Confirmação de Maioridade (+18) para Bebida Alcoólica
                      </p>
                      <label className="flex items-start gap-2 text-xs text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checkoutAgeConfirmed}
                          onChange={(e) => setCheckoutAgeConfirmed(e.target.checked)}
                          className="w-4 h-4 accent-[#B91C1C] mt-0.5 shrink-0"
                        />
                        <span>Confirmo ter 18 anos ou mais.</span>
                      </label>
                      <div className="space-y-1">
                        <label htmlFor="checkout-birth-year" className="block text-[11px] font-semibold text-amber-900">
                          Ano de nascimento *
                        </label>
                        <input
                          id="checkout-birth-year"
                          type="number"
                          min={1900}
                          max={new Date().getFullYear()}
                          value={checkoutBirthYear}
                          onChange={(e) => setCheckoutBirthYear(e.target.value)}
                          placeholder="Ex.: 1994"
                          className="w-32 bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label htmlFor="order-general-notes" className="block text-xs font-semibold text-gray-700">
                      Observações gerais do pedido
                    </label>
                    <textarea
                      id="order-general-notes"
                      rows={2}
                      value={generalNotes}
                      onChange={(e) => setGeneralNotes(e.target.value)}
                      placeholder="Ex.: horário preferido, pedido sob encomenda para domingo..."
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>

                  {checkoutError && (
                    <div
                      role="alert"
                      data-testid="checkout-error"
                      className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-800"
                    >
                      {checkoutError}
                    </div>
                  )}
                </div>

                {/* Totals + Submit */}
                <div className="p-5 border-t border-gray-200 bg-gray-50 space-y-3 shrink-0">
                  <div className="space-y-1 text-xs text-gray-700 tabular-nums">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatMenuPriceBrl(cartTotals.subtotal)}</span>
                    </div>
                    {fulfillmentType === 'delivery' && (
                      <div className="flex justify-between">
                        <span>Taxa de entrega</span>
                        <span>
                          {cartTotals.deliveryFee > 0
                            ? formatMenuPriceBrl(cartTotals.deliveryFee)
                            : 'Grátis / a combinar'}
                        </span>
                      </div>
                    )}
                    {cartTotals.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Desconto</span>
                        <span>-{formatMenuPriceBrl(cartTotals.discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-extrabold text-gray-900 pt-1 border-t border-gray-200">
                      <span>Total do Pedido</span>
                      <span data-testid="cart-total-value" className="text-[#B91C1C]">
                        {formatMenuPriceBrl(cartTotals.total)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    data-testid="checkout-submit-btn"
                    disabled={isSubmittingOrder}
                    style={{ backgroundColor: theme.buttonColor }}
                    className="w-full py-3 rounded-xl text-white text-xs sm:text-sm font-bold uppercase tracking-wider shadow cursor-pointer hover:opacity-90 disabled:opacity-60"
                  >
                    {isSubmittingOrder
                      ? 'Registrando pedido...'
                      : `Finalizar Pedido (${formatMenuPriceBrl(cartTotals.total)})`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Menu Image Zoom Lightbox Modal */}
      {zoomedMenuImage && (
        <div
          className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedMenuImage.caption || 'Imagem ampliada do cardápio'}
          data-testid="menu-image-lightbox"
          onClick={() => setZoomedMenuImage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-gray-200 flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-100">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 truncate">
                {zoomedMenuImage.caption || `Cardápio · ${currentRestaurant.name}`}
              </p>
              <button
                type="button"
                onClick={() => setZoomedMenuImage(null)}
                aria-label="Fechar ampliação"
                className="w-8 h-8 rounded-full border border-gray-200 hover:bg-gray-50 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-gray-950 flex items-center justify-center p-2 sm:p-4">
              <img
                src={zoomedMenuImage.url}
                alt={zoomedMenuImage.caption || `Cardápio ${currentRestaurant.name}`}
                className="max-h-[76vh] w-auto max-w-full object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Direct Fallback Bar at bottom of Storefront */}
      <div className="px-4 sm:px-8 py-4 bg-gray-100 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-600">
        <span>
          Dúvidas sobre reservas de moquecas para domingos/feriados ou pratos especiais?
        </span>
        <a
          href={`https://wa.me/${(currentRestaurant.whatsapp || settings.whatsapp || '5598987099003').replace(/\D/g, '')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-bold text-[#B91C1C] hover:underline shrink-0"
        >
          <MessageCircle size={14} />
          <span>Falar com {currentRestaurant.name}</span>
        </a>
      </div>
    </div>
  );
};
