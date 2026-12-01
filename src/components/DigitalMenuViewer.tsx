import React, { useMemo, useState, useEffect } from 'react';
import {
  DigitalMenu,
  DigitalMenuCategory,
  DigitalMenuItem,
  MenuGalleryImage,
} from '../types';
import {
  buildRestaurantMenuWhatsAppUrl,
  calculateDigitalMenuSelectionSubtotal,
  cloneDigitalMenuTheme,
  formatMenuPriceBrl,
  MenuSelectionEntry,
  resolveActiveDigitalMenus,
  resolveDisplayDigitalMenu,
} from '../utils/digitalMenu';
import {
  getStartingPriceForItem,
  isMenuItemAvailableNow,
  itemHasVariationsOrOptions,
} from '../utils/restaurantCatalog';
import {
  Check,
  ChefHat,
  Eye,
  Image as ImageIcon,
  Info,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
  ZoomIn,
} from 'lucide-react';

interface DigitalMenuViewerProps {
  menus: DigitalMenu[];
  selectedDishes?: Record<string, number>;
  dishNotes?: Record<string, string>;
  onQuantityChange?: (dishId: string, delta: number) => void;
  onDishNoteChange?: (dishId: string, note: string) => void;
  whatsappNumber?: string;
  customerName?: string;
  preferredDate?: string;
  generalNotes?: string;
  variant?: 'embedded' | 'modal';
  onCloseModal?: () => void;
}

export const DigitalMenuViewer: React.FC<DigitalMenuViewerProps> = ({
  menus,
  selectedDishes,
  dishNotes,
  onQuantityChange,
  onDishNoteChange,
  whatsappNumber,
  customerName,
  preferredDate,
  generalNotes,
  variant = 'embedded',
  onCloseModal,
}) => {
  const activeMenus = useMemo(() => resolveActiveDigitalMenus(menus), [menus]);
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(
    () => resolveDisplayDigitalMenu(menus)?.id || null
  );
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailDish, setDetailDish] = useState<DigitalMenuItem | null>(null);
  const [detailQty, setDetailQty] = useState<number>(1);
  const [detailNote, setDetailNote] = useState<string>('');
  const [zoomedMenuImage, setZoomedMenuImage] = useState<MenuGalleryImage | null>(null);

  // Standalone local fallback when not controlled by parent questionnaire
  const [localDishes, setLocalDishes] = useState<Record<string, number>>({});
  const [localNotes, setLocalNotes] = useState<Record<string, string>>({});

  const quantities = selectedDishes ?? localDishes;
  const notesMap = dishNotes ?? localNotes;

  const currentMenu = useMemo(
    () => resolveDisplayDigitalMenu(menus, selectedMenuId),
    [menus, selectedMenuId]
  );

  useEffect(() => {
    if (currentMenu && currentMenu.id !== selectedMenuId) {
      setSelectedMenuId(currentMenu.id);
    }
  }, [currentMenu, selectedMenuId]);

  useEffect(() => {
    setActiveCategoryFilter('all');
    setSearchQuery('');
  }, [currentMenu?.id]);

  const adjustQuantity = (dishId: string, delta: number) => {
    if (onQuantityChange) {
      onQuantityChange(dishId, delta);
      return;
    }
    setLocalDishes((prev) => {
      const nextQty = Math.max(0, Math.min(50, (prev[dishId] || 0) + delta));
      const copy = { ...prev };
      if (nextQty <= 0) {
        delete copy[dishId];
      } else {
        copy[dishId] = nextQty;
      }
      return copy;
    });
  };

  const updateNote = (dishId: string, note: string) => {
    if (onDishNoteChange) {
      onDishNoteChange(dishId, note);
      return;
    }
    setLocalNotes((prev) => ({
      ...prev,
      [dishId]: note,
    }));
  };

  const openDishDetail = (item: DigitalMenuItem) => {
    const existingQty = quantities[item.id] || 0;
    setDetailQty(existingQty > 0 ? existingQty : 1);
    setDetailNote(notesMap[item.id] || '');
    setDetailDish(item);
  };

  const applyDishDetailSelection = () => {
    if (!detailDish || !detailDish.available) {
      setDetailDish(null);
      return;
    }
    const currentQty = quantities[detailDish.id] || 0;
    const delta = detailQty - currentQty;
    if (delta !== 0) {
      adjustQuantity(detailDish.id, delta);
    }
    updateNote(detailDish.id, detailNote);
    setDetailDish(null);
  };

  const theme = useMemo(() => cloneDigitalMenuTheme(currentMenu?.theme), [currentMenu?.theme]);

  const orderedCategories = useMemo<DigitalMenuCategory[]>(() => {
    if (!currentMenu) return [];
    return [...currentMenu.categories].sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const allItemsInMenu = useMemo(() => {
    if (!currentMenu) return [];
    return [...currentMenu.items].sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const sortedMenuImages = useMemo<MenuGalleryImage[]>(() => {
    if (!currentMenu || !Array.isArray(currentMenu.menuImages)) return [];
    return [...currentMenu.menuImages]
      .filter((img) => Boolean(img.url))
      .sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItemsInMenu.filter((item) => {
      if (activeCategoryFilter !== 'all' && item.categoryId !== activeCategoryFilter) {
        return false;
      }
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allItemsInMenu, activeCategoryFilter, searchQuery]);

  // Selection summary across all menus (using items from current active menu + fallback)
  const selectionEntries = useMemo<MenuSelectionEntry[]>(() => {
    const itemLookup = new Map<string, DigitalMenuItem>();
    for (const m of activeMenus) {
      for (const item of m.items) {
        if (!itemLookup.has(item.id)) {
          itemLookup.set(item.id, item);
        }
      }
    }

    const entries: MenuSelectionEntry[] = [];
    for (const [dishId, qty] of Object.entries(quantities)) {
      if (qty <= 0) continue;
      const item = itemLookup.get(dishId);
      if (!item || !item.available) continue;
      entries.push({
        item,
        quantity: qty,
        note: notesMap[dishId],
      });
    }
    return entries;
  }, [activeMenus, quantities, notesMap]);

  const selectionSubtotal = useMemo(
    () => calculateDigitalMenuSelectionSubtotal(selectionEntries),
    [selectionEntries]
  );

  const totalSelectedUnits = useMemo(
    () => selectionEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [selectionEntries]
  );

  const whatsappDirectUrl = useMemo(() => {
    return buildRestaurantMenuWhatsAppUrl(
      {
        menuName: currentMenu?.name || 'Cardápio Digital',
        entries: selectionEntries,
        customerName,
        preferredDate,
        generalNotes,
      },
      whatsappNumber
    );
  }, [currentMenu?.name, selectionEntries, customerName, preferredDate, generalNotes, whatsappNumber]);

  if (!currentMenu) {
    return (
      <div className="rounded-2xl bg-white border border-gray-200 p-8 text-center space-y-2 text-gray-600">
        <UtensilsCrossed size={28} className="mx-auto text-red-700/60" />
        <p className="font-semibold text-gray-900">Cardápio digital temporariamente indisponível</p>
        <p className="text-xs">
          No momento não há nenhum cardápio ativo publicado. Nossa equipe atenderá à la carte pelo WhatsApp.
        </p>
      </div>
    );
  }

  // Group filtered items by category so it feels like a real restaurant menu
  const groupedSections: Array<{
    categoryId: string;
    categoryName: string;
    items: DigitalMenuItem[];
  }> = [];

  if (activeCategoryFilter === 'all') {
    for (const cat of orderedCategories) {
      const catItems = filteredItems.filter((item) => item.categoryId === cat.id);
      if (catItems.length > 0) {
        groupedSections.push({
          categoryId: cat.id,
          categoryName: cat.name,
          items: catItems,
        });
      }
    }
    const uncategorized = filteredItems.filter(
      (item) => !orderedCategories.some((c) => c.id === item.categoryId)
    );
    if (uncategorized.length > 0) {
      groupedSections.push({
        categoryId: 'outros',
        categoryName: 'Outras Opções',
        items: uncategorized,
      });
    }
  } else {
    const activeCat = orderedCategories.find((c) => c.id === activeCategoryFilter);
    if (filteredItems.length > 0) {
      groupedSections.push({
        categoryId: activeCategoryFilter,
        categoryName: activeCat?.name || 'Pratos',
        items: filteredItems,
      });
    }
  }

  return (
    <div
      data-testid="digital-menu-viewer"
      style={{
        backgroundColor: theme.primaryColor,
        color: theme.textColor,
        borderColor: `${theme.secondaryColor}26`,
      }}
      className={`rounded-3xl border shadow-lg overflow-hidden ${
        variant === 'modal' ? 'max-h-[90vh] flex flex-col' : ''
      }`}
    >
      {/* Restaurant Menu Header (White + Red Editorial Theme by default) */}
      <div
        style={{
          borderBottomColor: `${theme.secondaryColor}22`,
          backgroundColor: theme.primaryColor,
        }}
        className="px-5 sm:px-7 py-5 border-b space-y-4 shrink-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {currentMenu.logo ? (
              <img
                src={currentMenu.logo}
                alt={`Logo ${currentMenu.name}`}
                className="w-14 h-14 rounded-2xl object-contain bg-white border border-gray-200 p-1 shadow-xs shrink-0"
              />
            ) : (
              <div
                style={{
                  backgroundColor: theme.highlightColor,
                  color: theme.secondaryColor,
                  borderColor: `${theme.secondaryColor}30`,
                }}
                className="w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0"
              >
                <ChefHat size={24} />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  style={{
                    backgroundColor: theme.secondaryColor,
                    color: '#FFFFFF',
                  }}
                  className="text-[10px] font-bold uppercase tracking-[0.16em] px-2.5 py-0.5 rounded-full"
                >
                  Cardápio Digital
                </span>
                {currentMenu.isDefault && activeMenus.length > 1 && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                    Principal
                  </span>
                )}
              </div>
              <h4
                data-testid="digital-menu-title"
                className="font-serif text-xl sm:text-2xl font-bold mt-1 truncate"
                style={{ color: theme.textColor }}
              >
                {currentMenu.name}
              </h4>
              {currentMenu.description && (
                <p className="text-xs sm:text-sm opacity-75 leading-snug mt-0.5">
                  {currentMenu.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              style={{
                backgroundColor: theme.highlightColor,
                borderColor: `${theme.secondaryColor}30`,
              }}
              className="px-4 py-2 rounded-2xl border text-right"
            >
              <p className="text-[10px] uppercase tracking-wider font-bold opacity-70">
                Seleção do cardápio
              </p>
              <p
                data-testid="restaurant-subtotal"
                style={{ color: theme.secondaryColor }}
                className="font-serif text-lg sm:text-xl font-bold tabular-nums"
              >
                {totalSelectedUnits > 0
                  ? formatMenuPriceBrl(selectionSubtotal)
                  : 'À la carte'}
              </p>
            </div>

            {variant === 'modal' && onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Fechar cardápio digital"
                className="w-10 h-10 rounded-full border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Multiple Active Menus Switcher */}
        {activeMenus.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mr-1">
              Cardápios:
            </span>
            {activeMenus.map((menu) => {
              const isSelected = menu.id === currentMenu.id;
              return (
                <button
                  key={menu.id}
                  type="button"
                  data-testid={`menu-switch-${menu.id}`}
                  onClick={() => setSelectedMenuId(menu.id)}
                  style={
                    isSelected
                      ? {
                          backgroundColor: theme.secondaryColor,
                          color: '#FFFFFF',
                          borderColor: theme.secondaryColor,
                        }
                      : {
                          backgroundColor: '#FFFFFF',
                          color: theme.textColor,
                          borderColor: '#E5E7EB',
                        }
                  }
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer"
                >
                  {menu.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Search & Categories Navigation (only when menu has items) */}
        {allItemsInMenu.length > 0 && (
          <div className="space-y-3 pt-1">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar prato ou bebida no cardápio..."
                aria-label="Buscar no cardápio"
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 bg-gray-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-600/35"
              />
            </div>

            <div
              role="tablist"
              aria-label="Categorias do cardápio"
              className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCategoryFilter === 'all'}
                onClick={() => setActiveCategoryFilter('all')}
                style={
                  activeCategoryFilter === 'all'
                    ? {
                        backgroundColor: theme.buttonColor,
                        color: '#FFFFFF',
                        borderColor: theme.buttonColor,
                      }
                    : {
                        backgroundColor: '#FFFFFF',
                        color: theme.textColor,
                        borderColor: '#E5E7EB',
                      }
                }
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                Todos ({allItemsInMenu.length})
              </button>

              {orderedCategories
                .filter((cat) => allItemsInMenu.some((i) => i.categoryId === cat.id))
                .map((cat) => {
                  const count = allItemsInMenu.filter((i) => i.categoryId === cat.id).length;
                  const isSelected = activeCategoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      data-testid={`menu-cat-tab-${cat.id}`}
                      onClick={() => setActiveCategoryFilter(cat.id)}
                      style={
                        isSelected
                          ? {
                              backgroundColor: theme.buttonColor,
                              color: '#FFFFFF',
                              borderColor: theme.buttonColor,
                            }
                          : {
                              backgroundColor: '#FFFFFF',
                              color: theme.textColor,
                              borderColor: '#E5E7EB',
                            }
                      }
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0"
                    >
                      {cat.name} ({count})
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* Menu Body */}
      <div
        className={`p-5 sm:p-7 space-y-8 ${
          variant === 'modal' ? 'overflow-y-auto flex-1' : ''
        }`}
      >
        {/* Menu Images Showcase */}
        {sortedMenuImages.length > 0 && (
          <div className="space-y-3" data-testid="digital-menu-images-space">
            <div className="flex items-center gap-3">
              <span
                style={{ backgroundColor: theme.secondaryColor }}
                className="w-1.5 h-6 rounded-full shrink-0"
              />
              <h5
                className="font-serif text-lg sm:text-xl font-bold tracking-tight"
                style={{ color: theme.textColor }}
              >
                Cardápio &amp; Imagens
              </h5>
              <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {sortedMenuImages.map((img, idx) => {
                const zoom = img.crop?.zoom ?? 1;
                const posX = img.crop?.posX ?? 50;
                const posY = img.crop?.posY ?? 50;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setZoomedMenuImage(img)}
                    aria-label={img.caption || `Ampliar imagem do cardápio ${idx + 1}`}
                    className="group relative rounded-2xl border border-gray-200 bg-white overflow-hidden text-left shadow-xs hover:shadow-md transition-all cursor-pointer"
                  >
                    <div className="relative h-56 w-full bg-gray-100 overflow-hidden">
                      <img
                        src={img.url}
                        alt={img.caption || `Cardápio ${currentMenu.name} - imagem ${idx + 1}`}
                        style={{
                          objectPosition: `${posX}% ${posY}%`,
                          transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                        }}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 bg-black/65 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full">
                        <ZoomIn size={12} />
                        Ampliar
                      </span>
                    </div>
                    {img.caption && (
                      <p className="px-3.5 py-2.5 text-xs font-medium text-gray-700">
                        {img.caption}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {allItemsInMenu.length === 0 ? (
          sortedMenuImages.length === 0 && (
            <div
              data-testid="digital-menu-empty-space"
              className="py-10 px-6 text-center space-y-2.5 border border-dashed border-gray-200 rounded-2xl bg-gray-50/60"
            >
              <ImageIcon size={28} className="mx-auto text-[#B91C1C]/55" />
              <p className="font-serif text-lg font-bold text-gray-900">
                Espaço para o Cardápio e Imagens
              </p>
              <p className="text-xs text-gray-600 max-w-md mx-auto leading-relaxed">
                Espaço reservado para o cardápio digital e fotos do restaurante. Consulte nossa equipe pelo WhatsApp para pratos e valores do dia.
              </p>
            </div>
          )
        ) : groupedSections.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-gray-200 rounded-2xl">
            <UtensilsCrossed size={24} className="mx-auto opacity-40" />
            <p className="text-sm font-semibold">Nenhum prato encontrado nesta categoria.</p>
            <p className="text-xs opacity-70">
              Tente escolher outra categoria ou limpar o termo de busca.
            </p>
          </div>
        ) : (
          groupedSections.map((section) => (
            <div key={section.categoryId} className="space-y-4">
              <div className="flex items-center gap-3">
                <span
                  style={{ backgroundColor: theme.secondaryColor }}
                  className="w-1.5 h-6 rounded-full shrink-0"
                />
                <h5
                  className="font-serif text-lg sm:text-xl font-bold tracking-tight"
                  style={{ color: theme.textColor }}
                >
                  {section.categoryName}
                </h5>
                <span className="h-px flex-1 bg-gray-200" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {section.items.map((item) => {
                  const qty = quantities[item.id] || 0;
                  const note = notesMap[item.id] || '';
                  const parentCat = orderedCategories.find((c) => c.id === item.categoryId);
                  const availability = isMenuItemAvailableNow(item, parentCat);
                  const isAvailable = availability.available;
                  const startingPrice = getStartingPriceForItem(item);
                  const hasVariations = Boolean(item.variations && item.variations.length > 0);
                  const isAge18 = Boolean(item.requiresAge18 || parentCat?.requiresAge18);
                  const cropScale = item.photoCrop?.zoom ?? 1;
                  const cropX = item.photoCrop?.posX ?? 50;
                  const cropY = item.photoCrop?.posY ?? 50;

                  return (
                    <article
                      key={item.id}
                      data-testid={`dish-row-${item.id}`}
                      style={{
                        backgroundColor: qty > 0 ? theme.highlightColor : '#FFFFFF',
                        borderColor:
                          qty > 0 ? theme.secondaryColor : 'rgba(229, 231, 235, 1)',
                      }}
                      className={`rounded-2xl border overflow-hidden flex flex-col transition-all shadow-xs ${
                        !isAvailable ? 'opacity-70 bg-gray-50' : 'hover:shadow-md'
                      }`}
                    >
                      {/* Food Photography (Only real uploaded photos, clean restaurant fallback otherwise) */}
                      <div className="relative h-44 w-full bg-gray-100 overflow-hidden">
                        {item.photo ? (
                          <img
                            src={item.photo}
                            alt={item.name}
                            style={{
                              objectPosition: `${cropX}% ${cropY}%`,
                              transform: cropScale !== 1 ? `scale(${cropScale})` : undefined,
                            }}
                            className={`w-full h-full object-cover transition-transform ${
                              !isAvailable ? 'grayscale' : ''
                            }`}
                          />
                        ) : (
                          <div
                            style={{
                              background: `linear-gradient(135deg, ${theme.highlightColor} 0%, #FFFFFF 100%)`,
                            }}
                            className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center border-b border-gray-100"
                          >
                            <div
                              style={{
                                borderColor: `${theme.secondaryColor}35`,
                                color: theme.secondaryColor,
                              }}
                              className="w-12 h-12 rounded-full border bg-white flex items-center justify-center shadow-xs"
                            >
                              <UtensilsCrossed size={22} />
                            </div>
                            <span className="text-[11px] font-medium text-gray-500">
                              Imagem ilustrativa · Aguardando foto real
                            </span>
                          </div>
                        )}

                        {!isAvailable && (
                          <div className="absolute top-3 left-3 bg-gray-900/85 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
                            {availability.badge || 'Indisponível'}
                          </div>
                        )}

                        {isAge18 && isAvailable && (
                          <div className="absolute top-3 left-3 bg-amber-900/90 text-amber-50 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                            +18
                          </div>
                        )}

                        {qty > 0 && isAvailable && (
                          <div
                            style={{ backgroundColor: theme.secondaryColor }}
                            className="absolute top-3 right-3 text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow flex items-center gap-1 tabular-nums"
                          >
                            <Check size={12} />
                            <span>{qty} no pedido</span>
                          </div>
                        )}
                      </div>

                      {/* Dish Copy & Controls */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h6 className="font-serif text-base sm:text-lg font-bold leading-snug">
                              {item.name}
                            </h6>
                            <span
                              style={{ color: theme.secondaryColor }}
                              className="text-sm sm:text-base font-extrabold tabular-nums shrink-0 text-right"
                            >
                              {startingPrice > 0
                                ? hasVariations || itemHasVariationsOrOptions(item) && item.price <= 0
                                  ? `A partir de ${formatMenuPriceBrl(startingPrice)}`
                                  : formatMenuPriceBrl(startingPrice)
                                : 'Sob consulta'}
                            </span>
                          </div>

                          {item.description && (
                            <p className="text-xs opacity-75 leading-relaxed line-clamp-3">
                              {item.description}
                            </p>
                          )}

                          {item.accompaniments && item.accompaniments.length > 0 && (
                            <p className="text-[11px] text-gray-500 leading-snug">
                              Acompanha: {item.accompaniments.join(', ')}
                            </p>
                          )}

                          {note.trim() && (
                            <p className="text-[11px] italic text-gray-600 bg-white/80 border border-gray-200 rounded-lg px-2.5 py-1">
                              Obs.: {note}
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openDishDetail(item)}
                            aria-label={`Ver detalhes de ${item.name}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold underline-offset-2 hover:underline cursor-pointer"
                            style={{ color: theme.secondaryColor }}
                          >
                            <Eye size={13} />
                            <span>Ver detalhes</span>
                          </button>

                          {isAvailable ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                data-testid={`dish-minus-${item.id}`}
                                aria-label={`Remover ${item.name}`}
                                disabled={qty <= 0}
                                onClick={() => adjustQuantity(item.id, -1)}
                                className="w-8 h-8 rounded-full border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-35 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Minus size={14} />
                              </button>
                              <span
                                data-testid={`dish-qty-${item.id}`}
                                className="w-6 text-center text-sm font-bold tabular-nums"
                              >
                                {qty}
                              </span>
                              <button
                                type="button"
                                data-testid={`dish-plus-${item.id}`}
                                aria-label={`Adicionar ${item.name}`}
                                onClick={() => adjustQuantity(item.id, 1)}
                                style={{
                                  backgroundColor: theme.buttonColor,
                                  color: '#FFFFFF',
                                }}
                                className="w-8 h-8 rounded-full hover:opacity-90 flex items-center justify-center cursor-pointer shadow-xs"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-gray-500">
                              Indisponível no momento
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))
        )}

        {/* Transparent WhatsApp Selection Notice & Direct Send */}
        <div
          style={{
            backgroundColor: theme.highlightColor,
            borderColor: `${theme.secondaryColor}2E`,
          }}
          className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-2.5 text-xs leading-relaxed">
            <Info
              size={16}
              className="shrink-0 mt-0.5"
              style={{ color: theme.secondaryColor }}
            />
            <div>
              <p className="font-semibold">
                Solicitação via WhatsApp (sem pagamento online)
              </p>
              <p className="opacity-75">
                {totalSelectedUnits > 0
                  ? `${totalSelectedUnits} ${
                      totalSelectedUnits === 1 ? 'item selecionado' : 'itens selecionados'
                    } (${formatMenuPriceBrl(
                      selectionSubtotal
                    )}). A disponibilidade e o horário são confirmados pela equipe.`
                  : 'Escolha os pratos que desejar para incluir na sua reserva ou enviar diretamente ao WhatsApp do restaurante.'}
              </p>
            </div>
          </div>

          <a
            href={whatsappDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="digital-menu-whatsapp-cta"
            style={{
              backgroundColor: theme.buttonColor,
              color: '#FFFFFF',
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm hover:opacity-90 transition-opacity shrink-0"
          >
            <MessageCircle size={15} />
            <span>Enviar seleção pelo WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Dish Detail Modal */}
      {detailDish && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes de ${detailDish.name}`}
        >
          <div className="bg-white text-gray-900 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-gray-200 max-h-[90vh] flex flex-col">
            <div className="relative h-56 sm:h-64 bg-gray-100 shrink-0">
              {detailDish.photo ? (
                <img
                  src={detailDish.photo}
                  alt={detailDish.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  style={{ backgroundColor: theme.highlightColor }}
                  className="w-full h-full flex flex-col items-center justify-center gap-2"
                >
                  <UtensilsCrossed size={32} style={{ color: theme.secondaryColor }} />
                  <span className="text-xs text-gray-500">
                    Fotografia ainda não cadastrada pelo restaurante
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setDetailDish(null)}
                aria-label="Fechar detalhes do prato"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-gray-800 shadow flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <h5 className="font-serif text-2xl font-bold text-gray-900">
                  {detailDish.name}
                </h5>
                <span
                  style={{ color: theme.secondaryColor }}
                  className="text-xl font-extrabold tabular-nums shrink-0"
                >
                  {getStartingPriceForItem(detailDish) > 0
                    ? detailDish.variations && detailDish.variations.length > 0
                      ? `A partir de ${formatMenuPriceBrl(getStartingPriceForItem(detailDish))}`
                      : formatMenuPriceBrl(getStartingPriceForItem(detailDish))
                    : 'Sob consulta'}
                </span>
              </div>

              {detailDish.description && (
                <p className="text-sm text-gray-600 leading-relaxed">
                  {detailDish.description}
                </p>
              )}

              {detailDish.variations && detailDish.variations.length > 0 && (
                <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 space-y-1.5">
                  <p className="text-xs font-semibold text-gray-700">Tamanhos / Opções:</p>
                  <div className="flex flex-wrap gap-2">
                    {detailDish.variations.map((v) => (
                      <span
                        key={v.id}
                        className="text-xs px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-800 tabular-nums"
                      >
                        {v.label}: {formatMenuPriceBrl(v.price)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detailDish.accompaniments && detailDish.accompaniments.length > 0 && (
                <p className="text-xs text-gray-600">
                  <strong>Acompanhamentos:</strong> {detailDish.accompaniments.join(', ')}
                </p>
              )}

              {detailDish.available ? (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="dish-detail-note"
                      className="block text-xs font-semibold uppercase tracking-wide text-gray-600"
                    >
                      Observação do prato (opcional)
                    </label>
                    <textarea
                      id="dish-detail-note"
                      rows={2}
                      placeholder="Ex.: sem cebola, ponto da carne, molho à parte..."
                      value={detailNote}
                      onChange={(e) => setDetailNote(e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-600/35"
                    />
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Diminuir quantidade no detalhe"
                        disabled={detailQty <= 0}
                        onClick={() => setDetailQty((q) => Math.max(0, q - 1))}
                        className="w-10 h-10 rounded-full border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <Minus size={16} />
                      </button>
                      <span className="w-8 text-center text-base font-bold tabular-nums">
                        {detailQty}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar quantidade no detalhe"
                        onClick={() => setDetailQty((q) => Math.min(50, q + 1))}
                        style={{
                          backgroundColor: theme.buttonColor,
                          color: '#FFFFFF',
                        }}
                        className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                      >
                        <Plus size={16} />
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="dish-detail-confirm"
                      onClick={applyDishDetailSelection}
                      style={{
                        backgroundColor: theme.buttonColor,
                        color: '#FFFFFF',
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold uppercase tracking-wider shadow cursor-pointer hover:opacity-90"
                    >
                      <ShoppingBag size={15} />
                      <span>
                        {detailQty > 0
                          ? `Confirmar (${formatMenuPriceBrl(getStartingPriceForItem(detailDish) * detailQty)})`
                          : 'Remover do pedido'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-gray-100 border border-gray-200 p-3 text-xs text-gray-600 font-medium">
                  Este prato está marcado como indisponível pelo restaurante no momento.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Zoomed Menu Image Lightbox */}
      {zoomedMenuImage && (
        <div
          className="fixed inset-0 z-[95] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedMenuImage.caption || 'Imagem do cardápio ampliada'}
          onClick={() => setZoomedMenuImage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomedMenuImage(null)}
              aria-label="Fechar imagem ampliada"
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-gray-900 shadow flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>
            <img
              src={zoomedMenuImage.url}
              alt={zoomedMenuImage.caption || 'Imagem do cardápio'}
              className="w-full max-h-[80vh] object-contain bg-black"
            />
            {zoomedMenuImage.caption && (
              <p className="px-4 py-3 text-xs sm:text-sm font-medium text-gray-800 bg-white border-t border-gray-200">
                {zoomedMenuImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
