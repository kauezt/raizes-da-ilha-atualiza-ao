import React, { useMemo, useState } from 'react';
import {
  DigitalMenu,
  DigitalMenuItem,
  MenuGalleryImage,
} from '../types';
import {
  formatMenuPriceBrl,
  resolveActiveDigitalMenus,
  resolveDisplayDigitalMenu,
} from '../utils/digitalMenu';
import {
  getStartingPriceForItem,
  isMenuItemAvailableNow,
} from '../utils/restaurantCatalog';
import {
  ChevronLeft,
  ChevronRight,
  Edit2,
  Image as ImageIcon,
  Minus,
  Plus,
  UtensilsCrossed,
  X,
  ZoomIn,
} from 'lucide-react';

interface QuestionnaireMenuSpaceProps {
  menus: DigitalMenu[];
  selectedDishes: Record<string, number>;
  onQuantityChange: (dishId: string, delta: number) => void;
  isAdmin?: boolean;
  onManageMenu?: () => void;
}

export const QuestionnaireMenuSpace: React.FC<QuestionnaireMenuSpaceProps> = ({
  menus,
  selectedDishes,
  onQuantityChange,
  isAdmin = false,
  onManageMenu,
}) => {
  const activeMenus = useMemo(() => resolveActiveDigitalMenus(menus), [menus]);
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(
    () => resolveDisplayDigitalMenu(menus)?.id || null
  );
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null);

  const currentMenu = useMemo(
    () => resolveDisplayDigitalMenu(menus, selectedMenuId),
    [menus, selectedMenuId]
  );

  const sortedMenuImages = useMemo<MenuGalleryImage[]>(() => {
    if (!currentMenu || !Array.isArray(currentMenu.menuImages)) return [];
    return [...currentMenu.menuImages]
      .filter((img) => Boolean(img.url))
      .sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const orderedItems = useMemo<DigitalMenuItem[]>(() => {
    if (!currentMenu || !Array.isArray(currentMenu.items)) return [];
    return [...currentMenu.items].sort((a, b) => a.order - b.order);
  }, [currentMenu]);

  const zoomedImage =
    zoomedIndex !== null && sortedMenuImages[zoomedIndex]
      ? sortedMenuImages[zoomedIndex]
      : null;

  return (
    <div
      data-testid="questionnaire-menu-space"
      className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 sm:p-5 space-y-4"
    >
      {/* Clean Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#44757A]/12 text-[#44757A] flex items-center justify-center shrink-0">
            <UtensilsCrossed size={18} />
          </span>
          <div>
            <h5 className="font-serif text-base sm:text-lg font-bold text-[#1D373A]">
              Cardápio do Restaurante
            </h5>
            <p className="text-xs text-[#1C3437]/75">
              {sortedMenuImages.length > 0
                ? 'Toque em qualquer imagem do cardápio para ampliar.'
                : 'Espaço reservado para as imagens e opções do cardápio.'}
            </p>
          </div>
        </div>

        {isAdmin && onManageMenu && (
          <button
            type="button"
            data-testid="questionnaire-manage-menu-btn"
            onClick={onManageMenu}
            className="inline-flex items-center gap-1.5 bg-[#44757A] hover:bg-[#31575B] text-[#F6F2E4] text-xs font-bold px-3.5 py-2 rounded-full shadow-xs transition-colors cursor-pointer"
          >
            <Edit2 size={13} />
            <span>
              {sortedMenuImages.length > 0
                ? 'Editar Cardápio'
                : 'Adicionar Cardápio'}
            </span>
          </button>
        )}
      </div>

      {/* Multiple Active Menus Switcher (only when >1 active menu) */}
      {activeMenus.length > 1 && currentMenu && (
        <div className="flex flex-wrap items-center gap-2">
          {activeMenus.map((menu) => {
            const isSelected = menu.id === currentMenu.id;
            return (
              <button
                key={menu.id}
                type="button"
                onClick={() => setSelectedMenuId(menu.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#44757A] text-[#F6F2E4] border-[#44757A]'
                    : 'bg-[var(--off)] text-[#1D373A] border-[var(--line)] hover:bg-[var(--sand)]'
                }`}
              >
                {menu.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Uploaded Menu Images Grid */}
      {sortedMenuImages.length > 0 ? (
        <div
          data-testid="questionnaire-menu-images"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          {sortedMenuImages.map((img, idx) => {
            const zoom = img.crop?.zoom ?? 1;
            const posX = img.crop?.posX ?? 50;
            const posY = img.crop?.posY ?? 50;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setZoomedIndex(idx)}
                aria-label={img.caption || `Ampliar página ${idx + 1} do cardápio`}
                className="group relative rounded-2xl border border-[var(--line)] bg-[var(--off)] overflow-hidden text-left shadow-xs hover:shadow-md transition-all cursor-pointer"
              >
                <div className="relative h-56 w-full bg-[#EDE6D1]/50 overflow-hidden">
                  <img
                    src={img.url}
                    alt={img.caption || `Cardápio - imagem ${idx + 1}`}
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
                  <p className="px-3.5 py-2 text-xs font-medium text-[#1D373A]">
                    {img.caption}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      ) : orderedItems.length === 0 ? (
        <div
          data-testid="questionnaire-menu-empty"
          className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--off)]/80 py-8 px-5 text-center space-y-2.5"
        >
          <ImageIcon size={28} className="mx-auto text-[#44757A]/60" />
          <p className="font-serif text-base sm:text-lg font-bold text-[#1D373A]">
            Espaço para o Cardápio
          </p>
          <p className="text-xs text-[#1C3437]/75 max-w-md mx-auto leading-relaxed">
            {isAdmin
              ? 'Adicione as fotos ou páginas do seu cardápio para que os clientes visualizem diretamente ao selecionar Restaurante no questionário.'
              : 'Em breve o cardápio completo estará disponível aqui. Você pode informar preferências ou observações abaixo e combinar tudo pelo WhatsApp.'}
          </p>
          {isAdmin && onManageMenu && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onManageMenu}
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm cursor-pointer"
              >
                <Plus size={14} />
                <span>Adicionar imagens do cardápio</span>
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* Optional compact priced items if admin adds individual dishes later */}
      {orderedItems.length > 0 && currentMenu && (
        <div className="space-y-2.5 pt-2 border-t border-[var(--line)]">
          <p className="text-xs font-bold uppercase tracking-wider text-[#44757A]">
            Opções disponíveis
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {orderedItems.map((item) => {
              const qty = selectedDishes[item.id] || 0;
              const parentCat = currentMenu.categories.find(
                (c) => c.id === item.categoryId
              );
              const availability = isMenuItemAvailableNow(item, parentCat);
              const startingPrice = getStartingPriceForItem(item);

              return (
                <div
                  key={item.id}
                  data-testid={`dish-row-${item.id}`}
                  className="rounded-xl border border-[var(--line)] bg-[var(--off)] p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.photo && (
                      <img
                        src={item.photo}
                        alt={item.name}
                        className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[var(--line)]"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1D373A] truncate">
                        {item.name}
                      </p>
                      <p className="text-xs font-bold text-[#B74C1E] tabular-nums">
                        {startingPrice > 0
                          ? formatMenuPriceBrl(startingPrice)
                          : 'Sob consulta'}
                      </p>
                    </div>
                  </div>

                  {availability.available ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`dish-minus-${item.id}`}
                        aria-label={`Remover ${item.name}`}
                        disabled={qty <= 0}
                        onClick={() => onQuantityChange(item.id, -1)}
                        className="w-8 h-8 rounded-full border border-[var(--line)] bg-white hover:bg-[var(--sand)] disabled:opacity-35 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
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
                        onClick={() => onQuantityChange(item.id, 1)}
                        className="w-8 h-8 rounded-full bg-[#44757A] text-white hover:bg-[#31575B] flex items-center justify-center cursor-pointer"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-gray-500 shrink-0">
                      Indisponível
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Zoom Lightbox for Menu Images */}
      {zoomedImage && zoomedIndex !== null && (
        <div
          className="fixed inset-0 z-[95] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedImage.caption || 'Imagem do cardápio ampliada'}
          onClick={() => setZoomedIndex(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomedIndex(null)}
              aria-label="Fechar imagem ampliada"
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-gray-900 shadow flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>

            {sortedMenuImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setZoomedIndex(
                      (zoomedIndex - 1 + sortedMenuImages.length) %
                        sortedMenuImages.length
                    )
                  }
                  aria-label="Imagem anterior do cardápio"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-gray-900 shadow flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setZoomedIndex((zoomedIndex + 1) % sortedMenuImages.length)
                  }
                  aria-label="Próxima imagem do cardápio"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-gray-900 shadow flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}

            <img
              src={zoomedImage.url}
              alt={zoomedImage.caption || 'Imagem do cardápio'}
              className="w-full max-h-[82vh] object-contain bg-black"
            />
            {zoomedImage.caption && (
              <p className="px-4 py-3 text-xs sm:text-sm font-medium text-gray-800 bg-white border-t border-gray-200">
                {zoomedImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
