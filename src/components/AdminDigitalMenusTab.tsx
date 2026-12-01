import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { resolveRestaurantCoverSrc } from '../data/restaurantAssets';
import {
  DigitalMenu,
  DigitalMenuCategory,
  DigitalMenuItem,
  FulfillmentType,
  ImageCropConfig,
  ItemVariation,
  MenuGalleryImage,
  PaymentMethodType,
  RestaurantProfile,
} from '../types';
import {
  cloneDigitalMenuTheme,
  DEFAULT_DIGITAL_MENU_THEME,
  DEFAULT_MENU_CATEGORIES,
  formatMenuPriceBrl,
  reorderMenuCategories,
} from '../utils/digitalMenu';
import {
  FULFILLMENT_LABELS,
  getStartingPriceForItem,
  PAYMENT_LABELS,
} from '../utils/restaurantCatalog';
import { deleteUploadedImageByUrl, uploadAdminImageFile } from '../utils/serverApi';
import { AdminRestaurantOrdersTab } from './AdminRestaurantOrdersTab';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  ClipboardList,
  Copy,
  Crop,
  Edit2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Search,
  Star,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';

interface AdminDigitalMenusTabProps {
  showStatus: (type: 'success' | 'error', text: string) => void;
  onCloseAdmin: () => void;
}

type AdminRestaurantSubTab = 'menu' | 'profile' | 'orders';

const WEEKDAY_NAMES = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

function createEmptyMenu(restaurantId: string, existingCount: number): DigitalMenu {
  const id = `menu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  return {
    id,
    restaurantId,
    name: `Cardápio ${existingCount + 1}`,
    description: '',
    logo: '',
    active: true,
    isDefault: false,
    theme: { ...DEFAULT_DIGITAL_MENU_THEME },
    categories: DEFAULT_MENU_CATEGORIES.map((c, i) => ({
      id: `cat-${Date.now().toString(36)}-${i + 1}`,
      name: c.name,
      order: i + 1,
      visible: true,
    })),
    items: [],
  };
}

interface ImageCropControlsProps {
  label: string;
  imageSrc: string;
  crop?: ImageCropConfig;
  aspectClass?: string;
  onChange: (next: ImageCropConfig) => void;
}

const ImageCropControls: React.FC<ImageCropControlsProps> = ({
  label,
  imageSrc,
  crop,
  aspectClass = 'h-32 w-full',
  onChange,
}) => {
  const zoom = crop?.zoom ?? 1;
  const posX = crop?.posX ?? 50;
  const posY = crop?.posY ?? 50;

  return (
    <div className="rounded-2xl bg-white border border-[var(--line)] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--gm)] inline-flex items-center gap-1.5">
          <Crop size={12} />
          {label}
        </span>
        <button
          type="button"
          onClick={() => onChange({ zoom: 1, posX: 50, posY: 50 })}
          className="text-[11px] text-gray-500 hover:text-[var(--g)] underline cursor-pointer"
        >
          Centralizar
        </button>
      </div>

      <div className={`relative rounded-xl overflow-hidden bg-gray-100 border border-gray-200 ${aspectClass}`}>
        <img
          src={imageSrc}
          alt={label}
          style={{
            objectPosition: `${posX}% ${posY}%`,
            transform: `scale(${zoom})`,
          }}
          className="w-full h-full object-cover"
        />
      </div>

      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <label className="space-y-1">
          <span className="block text-gray-600 font-medium">Zoom ({zoom.toFixed(1)}x)</span>
          <input
            type="range"
            min={1}
            max={2.2}
            step={0.1}
            value={zoom}
            onChange={(e) =>
              onChange({ zoom: Number(e.target.value), posX, posY })
            }
            className="w-full accent-[var(--g)]"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-gray-600 font-medium">Horiz. ({posX}%)</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={posX}
            onChange={(e) =>
              onChange({ zoom, posX: Number(e.target.value), posY })
            }
            className="w-full accent-[var(--g)]"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-gray-600 font-medium">Vert. ({posY}%)</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={posY}
            onChange={(e) =>
              onChange({ zoom, posX, posY: Number(e.target.value) })
            }
            className="w-full accent-[var(--g)]"
          />
        </label>
      </div>
    </div>
  );
};

export const AdminDigitalMenusTab: React.FC<AdminDigitalMenusTabProps> = ({
  showStatus,
  onCloseAdmin,
}) => {
  const {
    restaurants,
    digitalMenus,
    saveDigitalMenu,
    deleteDigitalMenu,
    duplicateDigitalMenuById,
    setDefaultDigitalMenuById,
    toggleDigitalMenuActive,
    saveRestaurantProfile,
    createRestaurantProfile,
    firebaseUser,
    isCloudAdmin,
    saveError,
  } = useApp();

  const [subTab, setSubTab] = useState<AdminRestaurantSubTab>('menu');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    () => restaurants[0]?.id || 'rest-o-capote'
  );
  const [draftRestaurant, setDraftRestaurant] = useState<RestaurantProfile | null>(
    () => (restaurants[0] ? structuredClone(restaurants[0]) : null)
  );
  const [hasProfileUnsaved, setHasProfileUnsaved] = useState<boolean>(false);

  // Create new establishment form modal state
  const [showNewRestaurantModal, setShowNewRestaurantModal] = useState<boolean>(false);
  const [newRestName, setNewRestName] = useState<string>('');
  const [newRestAddress, setNewRestAddress] = useState<string>('');
  const [newRestPhone, setNewRestPhone] = useState<string>('');
  const [newRestAdminEmails, setNewRestAdminEmails] = useState<string>('');

  // Menus filtered for selected restaurant
  const menusForRestaurant = useMemo(() => {
    const matched = digitalMenus.filter(
      (m) =>
        m.restaurantId === selectedRestaurantId ||
        (!m.restaurantId && selectedRestaurantId === 'rest-o-capote')
    );
    return matched.length > 0 ? matched : digitalMenus;
  }, [digitalMenus, selectedRestaurantId]);

  const [selectedMenuId, setSelectedMenuId] = useState<string>(
    () => menusForRestaurant[0]?.id || ''
  );
  const [draftMenu, setDraftMenu] = useState<DigitalMenu | null>(
    () => (menusForRestaurant[0] ? structuredClone(menusForRestaurant[0]) : null)
  );
  const [hasUnsaved, setHasUnsaved] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);

  // Category controls
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState<string>('');

  // Dish editor state
  const [editingDish, setEditingDish] = useState<{
    isNew: boolean;
    data: DigitalMenuItem;
  } | null>(null);
  const [dishCategoryFilter, setDishCategoryFilter] = useState<string>('all');
  const [dishSearch, setDishSearch] = useState<string>('');
  const [confirmDeleteMenuId, setConfirmDeleteMenuId] = useState<string | null>(null);
  const [confirmClearAllDishes, setConfirmClearAllDishes] = useState<boolean>(false);
  const [editingGalleryCropId, setEditingGalleryCropId] = useState<string | null>(null);

  // Sync restaurant draft when restaurants change
  useEffect(() => {
    if (!restaurants.length) return;
    const found =
      restaurants.find((r) => r.id === selectedRestaurantId) || restaurants[0];
    if (!hasProfileUnsaved || found.id !== draftRestaurant?.id) {
      setSelectedRestaurantId(found.id);
      setDraftRestaurant(structuredClone(found));
      setHasProfileUnsaved(false);
    }
  }, [restaurants, selectedRestaurantId, hasProfileUnsaved, draftRestaurant?.id]);

  // Sync menu draft when menus or selected restaurant change
  useEffect(() => {
    if (!menusForRestaurant.length) {
      setDraftMenu(null);
      return;
    }
    const found =
      menusForRestaurant.find((m) => m.id === selectedMenuId) || menusForRestaurant[0];
    if (!hasUnsaved || found.id !== draftMenu?.id) {
      setSelectedMenuId(found.id);
      setDraftMenu(structuredClone(found));
      setHasUnsaved(false);
    }
  }, [menusForRestaurant, selectedMenuId, hasUnsaved, draftMenu?.id]);

  const selectRestaurant = (rest: RestaurantProfile) => {
    setSelectedRestaurantId(rest.id);
    setDraftRestaurant(structuredClone(rest));
    setHasProfileUnsaved(false);
    setEditingDish(null);
    setConfirmDeleteMenuId(null);
    const nextMenus = digitalMenus.filter(
      (m) => m.restaurantId === rest.id || (!m.restaurantId && rest.id === 'rest-o-capote')
    );
    if (nextMenus[0]) {
      setSelectedMenuId(nextMenus[0].id);
      setDraftMenu(structuredClone(nextMenus[0]));
      setHasUnsaved(false);
    }
  };

  const selectMenu = (menu: DigitalMenu) => {
    setSelectedMenuId(menu.id);
    setDraftMenu(structuredClone(menu));
    setHasUnsaved(false);
    setEditingDish(null);
    setConfirmDeleteMenuId(null);
  };

  const handleCreateEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRestName.trim()) {
      showStatus('error', 'Informe o nome do estabelecimento.');
      return;
    }
    setIsSaving(true);
    try {
      const emails = newRestAdminEmails
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const created = await createRestaurantProfile({
        name: newRestName.trim(),
        address: newRestAddress.trim(),
        phone: newRestPhone.trim(),
        whatsapp: newRestPhone.replace(/\D/g, ''),
        adminEmails: emails.length > 0 ? emails : undefined,
      });
      if (created) {
        setShowNewRestaurantModal(false);
        setNewRestName('');
        setNewRestAddress('');
        setNewRestPhone('');
        setNewRestAdminEmails('');
        selectRestaurant(created);
        showStatus('success', `Estabelecimento "${created.name}" criado!`);
      } else {
        showStatus('error', saveError || 'Não foi possível criar o estabelecimento.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveProfile = async (andClose = false) => {
    if (!draftRestaurant) return;
    if (!draftRestaurant.name.trim()) {
      showStatus('error', 'Informe o nome do restaurante.');
      return;
    }
    setIsSaving(true);
    try {
      const ok = await saveRestaurantProfile(draftRestaurant.id, draftRestaurant);
      if (ok) {
        setHasProfileUnsaved(false);
        showStatus('success', `Perfil de "${draftRestaurant.name}" salvo!`);
        if (andClose) onCloseAdmin();
      } else {
        showStatus('error', saveError || 'Não foi possível salvar os dados do restaurante.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestaurantImageUpload = async (
    target: 'coverImage' | 'logo',
    file: File
  ) => {
    if (!draftRestaurant) return;
    setUploadingTarget(target);
    const previousUrl = draftRestaurant[target];
    try {
      const uploaded = await uploadAdminImageFile(file, firebaseUser, {
        maxDimension: target === 'coverImage' ? 1600 : 600,
        preserveTransparency: target === 'logo',
      });
      setDraftRestaurant((prev) => (prev ? { ...prev, [target]: uploaded.url } : null));
      setHasProfileUnsaved(true);
      if (previousUrl && previousUrl !== uploaded.url && previousUrl.startsWith('/uploads/')) {
        void deleteUploadedImageByUrl(previousUrl, firebaseUser);
      }
      showStatus('success', 'Imagem enviada! Clique em "Salvar Estabelecimento" para confirmar.');
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleCreateMenu = async () => {
    const fresh = createEmptyMenu(selectedRestaurantId, menusForRestaurant.length);
    setIsSaving(true);
    try {
      const ok = await saveDigitalMenu(fresh);
      if (ok) {
        selectMenu(fresh);
        showStatus('success', `Cardápio "${fresh.name}" criado!`);
      } else {
        showStatus('error', saveError || 'Não foi possível criar o novo cardápio.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicateMenu = async (menuId: string) => {
    setIsSaving(true);
    try {
      const copy = await duplicateDigitalMenuById(menuId);
      if (copy) {
        selectMenu(copy);
        showStatus('success', `Cardápio duplicado como "${copy.name}".`);
      } else {
        showStatus('error', saveError || 'Erro ao duplicar o cardápio.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMenu = async (andClose = false) => {
    if (!draftMenu) return;
    if (!draftMenu.name.trim()) {
      showStatus('error', 'Informe o nome do cardápio antes de salvar.');
      return;
    }
    setIsSaving(true);
    try {
      const ok = await saveDigitalMenu({
        ...draftMenu,
        restaurantId: draftMenu.restaurantId || selectedRestaurantId,
        name: draftMenu.name.trim(),
        updatedAt: new Date().toISOString(),
      });
      if (ok) {
        setHasUnsaved(false);
        showStatus('success', `Cardápio "${draftMenu.name}" salvo com sucesso!`);
        if (andClose) onCloseAdmin();
      } else {
        showStatus('error', saveError || 'Erro ao salvar alterações do cardápio.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDishPhotoUpload = async (file: File) => {
    if (!editingDish) return;
    setUploadingTarget('dish-photo');
    const prevUrl = editingDish.data.photo;
    try {
      const uploaded = await uploadAdminImageFile(file, firebaseUser, {
        maxDimension: 1400,
        preserveTransparency: false,
      });
      setEditingDish((prev) =>
        prev
          ? {
              ...prev,
              data: {
                ...prev.data,
                photo: uploaded.url,
                photoCrop: prev.data.photoCrop || { zoom: 1, posX: 50, posY: 50 },
              },
            }
          : null
      );
      if (prevUrl && prevUrl !== uploaded.url) {
        void deleteUploadedImageByUrl(prevUrl, firebaseUser);
      }
      showStatus('success', 'Foto do prato enviada para o servidor!');
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Erro ao enviar fotografia.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleUploadMenuGalleryImages = async (files: FileList) => {
    if (!draftMenu || files.length === 0) return;
    setUploadingTarget('menu-gallery');
    try {
      const currentImages = draftMenu.menuImages || [];
      const uploadedEntries: MenuGalleryImage[] = [];
      for (const file of Array.from(files)) {
        const uploaded = await uploadAdminImageFile(file, firebaseUser, {
          maxDimension: 1600,
          preserveTransparency: false,
        });
        uploadedEntries.push({
          id: `mimg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          url: uploaded.url,
          caption: '',
          crop: { zoom: 1, posX: 50, posY: 50 },
          order: currentImages.length + uploadedEntries.length + 1,
        });
      }
      const nextMenu: DigitalMenu = {
        ...draftMenu,
        menuImages: [...currentImages, ...uploadedEntries],
        updatedAt: new Date().toISOString(),
      };
      setDraftMenu(nextMenu);
      const ok = await saveDigitalMenu(nextMenu);
      if (ok) {
        setHasUnsaved(false);
        showStatus(
          'success',
          `${uploadedEntries.length} ${uploadedEntries.length === 1 ? 'imagem adicionada' : 'imagens adicionadas'} ao espaço do cardápio!`
        );
      } else {
        setHasUnsaved(true);
        showStatus('error', saveError || 'Imagem enviada; clique em "Salvar Cardápio" para publicar.');
      }
    } catch (err) {
      showStatus('error', err instanceof Error ? err.message : 'Erro ao enviar imagens do cardápio.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleReorderMenuGalleryImage = (imgId: string, dir: 'up' | 'down') => {
    if (!draftMenu) return;
    const sorted = [...(draftMenu.menuImages || [])].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((i) => i.id === imgId);
    if (idx < 0) return;
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const swapped = [...sorted];
    [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];
    setDraftMenu({
      ...draftMenu,
      menuImages: swapped.map((img, i) => ({ ...img, order: i + 1 })),
    });
    setHasUnsaved(true);
  };

  const handleDeleteMenuGalleryImage = async (img: MenuGalleryImage) => {
    if (!draftMenu) return;
    if (img.url.startsWith('/uploads/')) {
      void deleteUploadedImageByUrl(img.url, firebaseUser);
    }
    const nextImages = (draftMenu.menuImages || [])
      .filter((i) => i.id !== img.id)
      .map((i, idx) => ({ ...i, order: idx + 1 }));
    const nextMenu: DigitalMenu = {
      ...draftMenu,
      menuImages: nextImages,
      updatedAt: new Date().toISOString(),
    };
    setDraftMenu(nextMenu);
    if (editingGalleryCropId === img.id) setEditingGalleryCropId(null);
    const ok = await saveDigitalMenu(nextMenu);
    if (ok) {
      setHasUnsaved(false);
      showStatus('success', 'Imagem removida do espaço do cardápio.');
    } else {
      setHasUnsaved(true);
    }
  };

  const handleAddCategory = () => {
    if (!draftMenu || !newCategoryName.trim()) return;
    const newCat: DigitalMenuCategory = {
      id: `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: newCategoryName.trim(),
      order: draftMenu.categories.length + 1,
      visible: true,
    };
    setDraftMenu({
      ...draftMenu,
      categories: [...draftMenu.categories, newCat],
    });
    setNewCategoryName('');
    setHasUnsaved(true);
  };

  const handleCommitCategoryRename = (catId: string) => {
    if (!draftMenu || !editingCategoryName.trim()) {
      setEditingCategoryId(null);
      return;
    }
    setDraftMenu({
      ...draftMenu,
      categories: draftMenu.categories.map((c) =>
        c.id === catId ? { ...c, name: editingCategoryName.trim() } : c
      ),
    });
    setEditingCategoryId(null);
    setEditingCategoryName('');
    setHasUnsaved(true);
  };

  const handleDeleteCategory = (catId: string) => {
    if (!draftMenu) return;
    setDraftMenu({
      ...draftMenu,
      categories: draftMenu.categories
        .filter((c) => c.id !== catId)
        .map((c, i) => ({ ...c, order: i + 1 })),
    });
    setHasUnsaved(true);
  };

  const handleReorderCategory = (catId: string, dir: 'up' | 'down') => {
    if (!draftMenu) return;
    setDraftMenu({
      ...draftMenu,
      categories: reorderMenuCategories(draftMenu.categories, catId, dir),
    });
    setHasUnsaved(true);
  };

  const handleSaveDishEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftMenu || !editingDish) return;
    if (!editingDish.data.name.trim()) {
      showStatus('error', 'Informe o nome do produto.');
      return;
    }

    const cleanVariations = (editingDish.data.variations || [])
      .map((v) => ({
        ...v,
        label: v.label.trim(),
        price: Math.max(0, Number(v.price) || 0),
      }))
      .filter((v) => v.label.length > 0);

    const cleanDish: DigitalMenuItem = {
      ...editingDish.data,
      name: editingDish.data.name.trim(),
      description: editingDish.data.description.trim(),
      price: Math.max(0, Number(editingDish.data.price) || 0),
      variations: cleanVariations.length > 0 ? cleanVariations : undefined,
      flavors: editingDish.data.flavors?.filter((f) => f.trim().length > 0),
      accompaniments: editingDish.data.accompaniments?.filter((a) => a.trim().length > 0),
    };

    const exists = draftMenu.items.some((i) => i.id === cleanDish.id);
    const nextItems = exists
      ? draftMenu.items.map((i) => (i.id === cleanDish.id ? cleanDish : i))
      : [...draftMenu.items, cleanDish];

    const updatedMenu: DigitalMenu = {
      ...draftMenu,
      restaurantId: draftMenu.restaurantId || selectedRestaurantId,
      name: draftMenu.name.trim() || 'Cardápio Principal',
      items: nextItems,
      updatedAt: new Date().toISOString(),
    };

    setDraftMenu(updatedMenu);
    setEditingDish(null);
    setIsSaving(true);
    try {
      const ok = await saveDigitalMenu(updatedMenu);
      if (ok) {
        setHasUnsaved(false);
        showStatus(
          'success',
          `Produto "${cleanDish.name}" salvo e publicado no cardápio!`
        );
      } else {
        setHasUnsaved(true);
        showStatus(
          'error',
          saveError || 'Produto atualizado localmente; clique em "Salvar Cardápio".'
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicateDish = async (item: DigitalMenuItem) => {
    if (!draftMenu) return;
    const copy: DigitalMenuItem = {
      ...structuredClone(item),
      id: `mitem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${item.name} (Cópia)`,
      order: draftMenu.items.length + 1,
    };
    const updatedMenu: DigitalMenu = {
      ...draftMenu,
      items: [...draftMenu.items, copy],
      updatedAt: new Date().toISOString(),
    };
    setDraftMenu(updatedMenu);
    const ok = await saveDigitalMenu(updatedMenu);
    if (ok) {
      setHasUnsaved(false);
      showStatus('success', `Produto "${item.name}" duplicado.`);
    } else {
      setHasUnsaved(true);
    }
  };

  const handleDeleteDish = async (item: DigitalMenuItem) => {
    if (!draftMenu) return;
    if (item.photo) {
      void deleteUploadedImageByUrl(item.photo, firebaseUser);
    }
    const updatedMenu: DigitalMenu = {
      ...draftMenu,
      items: draftMenu.items.filter((i) => i.id !== item.id),
      updatedAt: new Date().toISOString(),
    };
    setDraftMenu(updatedMenu);
    const ok = await saveDigitalMenu(updatedMenu);
    if (ok) {
      setHasUnsaved(false);
      showStatus('success', `Produto "${item.name}" removido do cardápio.`);
    } else {
      setHasUnsaved(true);
    }
  };

  const handleToggleDishAvailable = async (itemId: string) => {
    if (!draftMenu) return;
    const updatedMenu: DigitalMenu = {
      ...draftMenu,
      items: draftMenu.items.map((i) =>
        i.id === itemId ? { ...i, available: !i.available } : i
      ),
      updatedAt: new Date().toISOString(),
    };
    setDraftMenu(updatedMenu);
    const ok = await saveDigitalMenu(updatedMenu);
    if (ok) {
      setHasUnsaved(false);
    } else {
      setHasUnsaved(true);
    }
  };

  const handleInlineDishPriceChange = (itemId: string, nextPrice: number, variationId?: string) => {
    if (!draftMenu) return;
    const sanitized = Math.max(0, Number.isFinite(nextPrice) ? nextPrice : 0);
    setDraftMenu({
      ...draftMenu,
      items: draftMenu.items.map((item) => {
        if (item.id !== itemId) return item;
        if (variationId && item.variations) {
          return {
            ...item,
            variations: item.variations.map((v) =>
              v.id === variationId ? { ...v, price: sanitized } : v
            ),
          };
        }
        return { ...item, price: sanitized };
      }),
    });
    setHasUnsaved(true);
  };

  const handleClearAllDishes = async () => {
    if (!draftMenu) return;
    for (const item of draftMenu.items) {
      if (item.photo && item.photo.startsWith('/uploads/')) {
        void deleteUploadedImageByUrl(item.photo, firebaseUser);
      }
    }
    const updatedMenu: DigitalMenu = {
      ...draftMenu,
      items: [],
      updatedAt: new Date().toISOString(),
    };
    setDraftMenu(updatedMenu);
    setConfirmClearAllDishes(false);
    setIsSaving(true);
    try {
      const ok = await saveDigitalMenu(updatedMenu);
      if (ok) {
        setHasUnsaved(false);
        showStatus('success', 'Todos os produtos foram removidos do cardápio.');
      } else {
        setHasUnsaved(true);
        showStatus('error', saveError || 'Clique em "Salvar Cardápio" para confirmar a limpeza.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const orderedCategories = draftMenu
    ? [...draftMenu.categories].sort((a, b) => a.order - b.order)
    : [];

  const filteredDishes = draftMenu
    ? draftMenu.items
        .filter((item) =>
          dishCategoryFilter === 'all' ? true : item.categoryId === dishCategoryFilter
        )
        .filter((item) =>
          dishSearch.trim()
            ? item.name.toLowerCase().includes(dishSearch.trim().toLowerCase()) ||
              item.description.toLowerCase().includes(dishSearch.trim().toLowerCase())
            : true
        )
        .sort((a, b) => a.order - b.order)
    : [];

  const coverPreview = resolveRestaurantCoverSrc(draftRestaurant?.coverImage);

  return (
    <div className="space-y-6" data-testid="admin-digital-menus-tab">
      {/* Multi-Restaurant Selector & Sub-Tabs */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl text-[var(--g)] font-bold">
              Gestão de Restaurantes &amp; Cardápio Digital
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink)]/70">
              Administre o Restaurante O Capote ou crie novos estabelecimentos independentes com horários, cardápios, recorte de fotos e pedidos.
            </p>
          </div>

          {isCloudAdmin && (
            <button
              type="button"
              data-testid="admin-create-restaurant-btn"
              onClick={() => setShowNewRestaurantModal((v) => !v)}
              className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold uppercase tracking-wider shadow-xs cursor-pointer"
            >
              <Building2 size={15} />
              <span>Novo Estabelecimento</span>
            </button>
          )}
        </div>

        {/* Create New Establishment Form */}
        {showNewRestaurantModal && isCloudAdmin && (
          <form
            onSubmit={handleCreateEstablishment}
            className="rounded-2xl bg-[#EDE6D1]/70 border border-[var(--g)]/35 p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
          >
            <div className="md:col-span-2 flex items-center justify-between">
              <strong className="text-sm text-[var(--g)]">Cadastrar Novo Estabelecimento</strong>
              <button
                type="button"
                onClick={() => setShowNewRestaurantModal(false)}
                className="text-xs underline text-gray-600 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Nome do restaurante *"
              value={newRestName}
              onChange={(e) => setNewRestName(e.target.value)}
              className="bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs sm:text-sm"
            />
            <input
              type="text"
              placeholder="Telefone / WhatsApp"
              value={newRestPhone}
              onChange={(e) => setNewRestPhone(e.target.value)}
              className="bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs sm:text-sm"
            />
            <input
              type="text"
              placeholder="Endereço completo"
              value={newRestAddress}
              onChange={(e) => setNewRestAddress(e.target.value)}
              className="bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs sm:text-sm"
            />
            <input
              type="text"
              placeholder="E-mails dos administradores (separados por vírgula)"
              value={newRestAdminEmails}
              onChange={(e) => setNewRestAdminEmails(e.target.value)}
              className="bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs sm:text-sm"
            />
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {isSaving ? 'Criando...' : 'Criar Estabelecimento'}
              </button>
            </div>
          </form>
        )}

        {/* Active Restaurant Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {restaurants.map((rest) => {
            const active = rest.id === selectedRestaurantId;
            return (
              <button
                key={rest.id}
                type="button"
                onClick={() => selectRestaurant(rest)}
                className={`px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--g)] text-white border-[var(--g)] shadow-sm'
                    : 'bg-[var(--off)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--sand)]'
                }`}
              >
                <Store size={14} />
                <span>{rest.name}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
          <button
            type="button"
            data-testid="admin-subtab-menu"
            onClick={() => setSubTab('menu')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'menu'
                ? 'bg-[#B91C1C] text-white'
                : 'bg-[var(--off)] text-[var(--ink)] border border-[var(--line)]'
            }`}
          >
            <UtensilsCrossed size={14} />
            <span>Categorias &amp; Produtos</span>
          </button>

          <button
            type="button"
            data-testid="admin-subtab-profile"
            onClick={() => setSubTab('profile')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'profile'
                ? 'bg-[#B91C1C] text-white'
                : 'bg-[var(--off)] text-[var(--ink)] border border-[var(--line)]'
            }`}
          >
            <Store size={14} />
            <span>Perfil, Horários &amp; Delivery</span>
          </button>

          <button
            type="button"
            data-testid="admin-subtab-orders"
            onClick={() => setSubTab('orders')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'orders'
                ? 'bg-[#B91C1C] text-white'
                : 'bg-[var(--off)] text-[var(--ink)] border border-[var(--line)]'
            }`}
          >
            <ClipboardList size={14} />
            <span>Pedidos &amp; Histórico</span>
          </button>
        </div>
      </div>

      {/* SUBTAB 1: PROFILE, SCHEDULE, CROPPER & DELIVERY */}
      {subTab === 'profile' && draftRestaurant && (
        <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-8 shadow-xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
            <div>
              <h3 className="font-serif text-xl font-bold text-[var(--g)]">
                Configurações de {draftRestaurant.name}
              </h3>
              <p className="text-xs text-[var(--ink)]/65">
                Edite endereço, telefone, horários, avisos especiais, capa/logo com recorte e regras de entrega.
              </p>
            </div>
            {hasProfileUnsaved && (
              <span className="text-xs bg-amber-100 text-amber-800 px-3 py-1 rounded-full font-semibold">
                Alterações pendentes
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Nome do Estabelecimento *
              </label>
              <input
                type="text"
                value={draftRestaurant.name}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, name: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Telefone Delivery
              </label>
              <input
                type="text"
                value={draftRestaurant.phone}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, phone: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                WhatsApp de Pedidos (somente dígitos, com 55)
              </label>
              <input
                type="text"
                value={draftRestaurant.whatsapp}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, whatsapp: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Status de Funcionamento
              </label>
              <select
                value={draftRestaurant.forceStatus}
                onChange={(e) => {
                  setDraftRestaurant({
                    ...draftRestaurant,
                    forceStatus: e.target.value as 'auto' | 'open' | 'closed',
                  });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
              >
                <option value="auto">Automático conforme horários da semana</option>
                <option value="open">Forçar Aberto agora</option>
                <option value="closed">Forçar Fechado no momento</option>
              </select>
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Endereço
              </label>
              <input
                type="text"
                value={draftRestaurant.address}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, address: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Descrição do Restaurante
              </label>
              <textarea
                rows={2}
                value={draftRestaurant.description}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, description: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl p-3 text-sm"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Texto resumido de horários
              </label>
              <input
                type="text"
                value={draftRestaurant.openingHoursText}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, openingHoursText: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
              />
            </div>

            {/* 7-day schedule */}
            <div className="md:col-span-2 space-y-2">
              <p className="text-xs font-semibold uppercase text-[var(--gm)]">
                Horários por Dia da Semana (Fuso Maranhão)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {draftRestaurant.schedule.map((rule) => (
                  <div
                    key={rule.day}
                    className="rounded-xl bg-[var(--off)] border border-[var(--line)] p-2.5 space-y-2 text-xs"
                  >
                    <label className="flex items-center justify-between font-bold cursor-pointer">
                      <span>{WEEKDAY_NAMES[rule.day]}</span>
                      <input
                        type="checkbox"
                        checked={rule.open}
                        onChange={(e) => {
                          setDraftRestaurant({
                            ...draftRestaurant,
                            schedule: draftRestaurant.schedule.map((s) =>
                              s.day === rule.day ? { ...s, open: e.target.checked } : s
                            ),
                          });
                          setHasProfileUnsaved(true);
                        }}
                        className="w-4 h-4 accent-[var(--g)]"
                      />
                    </label>
                    {rule.open && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={rule.start}
                          onChange={(e) => {
                            setDraftRestaurant({
                              ...draftRestaurant,
                              schedule: draftRestaurant.schedule.map((s) =>
                                s.day === rule.day ? { ...s, start: e.target.value } : s
                              ),
                            });
                            setHasProfileUnsaved(true);
                          }}
                          className="bg-white border border-gray-200 rounded px-1.5 py-1 text-[11px] flex-1"
                        />
                        <span>às</span>
                        <input
                          type="time"
                          value={rule.end}
                          onChange={(e) => {
                            setDraftRestaurant({
                              ...draftRestaurant,
                              schedule: draftRestaurant.schedule.map((s) =>
                                s.day === rule.day ? { ...s, end: e.target.value } : s
                              ),
                            });
                            setHasProfileUnsaved(true);
                          }}
                          className="bg-white border border-gray-200 rounded px-1.5 py-1 text-[11px] flex-1"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Cover + Crop */}
            <div className="space-y-3 rounded-2xl bg-[var(--off)] border border-[var(--line)] p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase text-[var(--gm)]">
                  Foto de Capa do Restaurante
                </label>
                <label className="cursor-pointer bg-white border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5">
                  {uploadingTarget === 'coverImage' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Upload size={13} />
                  )}
                  <span>Enviar capa</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleRestaurantImageUpload('coverImage', f);
                    }}
                  />
                </label>
              </div>

              <ImageCropControls
                label="Enquadramento & Zoom da Capa"
                imageSrc={coverPreview.src}
                crop={draftRestaurant.coverCrop}
                onChange={(crop) => {
                  setDraftRestaurant({ ...draftRestaurant, coverCrop: crop });
                  setHasProfileUnsaved(true);
                }}
              />
            </div>

            {/* Logo + Crop */}
            <div className="space-y-3 rounded-2xl bg-[var(--off)] border border-[var(--line)] p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase text-[var(--gm)]">
                  Logotipo do Restaurante
                </label>
                <label className="cursor-pointer bg-white border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5">
                  {uploadingTarget === 'logo' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Upload size={13} />
                  )}
                  <span>Enviar logo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleRestaurantImageUpload('logo', f);
                    }}
                  />
                </label>
              </div>

              {draftRestaurant.logo ? (
                <ImageCropControls
                  label="Enquadramento & Zoom da Logo"
                  imageSrc={draftRestaurant.logo}
                  crop={draftRestaurant.logoCrop}
                  aspectClass="h-32 w-32 mx-auto"
                  onChange={(crop) => {
                    setDraftRestaurant({ ...draftRestaurant, logoCrop: crop });
                    setHasProfileUnsaved(true);
                  }}
                />
              ) : (
                <div className="h-32 rounded-2xl border border-dashed border-[var(--line)] bg-white flex flex-col items-center justify-center text-xs text-gray-500">
                  <ImageIcon size={24} className="mb-1 opacity-45" />
                  <span>Nenhuma logo enviada ainda</span>
                </div>
              )}
            </div>

            {/* Notices & Disclaimer */}
            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Avisos Especiais (1 por linha)
              </label>
              <textarea
                rows={2}
                value={draftRestaurant.specialNotices.join('\n')}
                onChange={(e) => {
                  setDraftRestaurant({
                    ...draftRestaurant,
                    specialNotices: e.target.value.split('\n').filter(Boolean),
                  });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl p-3 text-xs sm:text-sm"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                Aviso de Transparência de Preços
              </label>
              <input
                type="text"
                value={draftRestaurant.pricingDisclaimer || ''}
                onChange={(e) => {
                  setDraftRestaurant({ ...draftRestaurant, pricingDisclaimer: e.target.value });
                  setHasProfileUnsaved(true);
                }}
                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-xs sm:text-sm"
              />
            </div>

            {/* Delivery Config */}
            <div className="md:col-span-2 rounded-2xl bg-[var(--off)] border border-[var(--line)] p-4 space-y-4">
              <h4 className="font-serif text-base font-bold text-[var(--g)]">
                Delivery, Retirada &amp; Pagamentos
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-gray-700">Taxa entrega (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={draftRestaurant.deliveryConfig.deliveryFee}
                    onChange={(e) => {
                      setDraftRestaurant({
                        ...draftRestaurant,
                        deliveryConfig: {
                          ...draftRestaurant.deliveryConfig,
                          deliveryFee: Number(e.target.value) || 0,
                        },
                      });
                      setHasProfileUnsaved(true);
                    }}
                    className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-gray-700">Grátis acima de (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={draftRestaurant.deliveryConfig.freeDeliveryMin}
                    onChange={(e) => {
                      setDraftRestaurant({
                        ...draftRestaurant,
                        deliveryConfig: {
                          ...draftRestaurant.deliveryConfig,
                          freeDeliveryMin: Number(e.target.value) || 0,
                        },
                      });
                      setHasProfileUnsaved(true);
                    }}
                    className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-gray-700">Pedido mínimo (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={draftRestaurant.deliveryConfig.minOrderValue ?? 0}
                    onChange={(e) => {
                      setDraftRestaurant({
                        ...draftRestaurant,
                        deliveryConfig: {
                          ...draftRestaurant.deliveryConfig,
                          minOrderValue: Number(e.target.value) || 0,
                        },
                      });
                      setHasProfileUnsaved(true);
                    }}
                    className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-gray-700">Desconto (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    step="1"
                    value={draftRestaurant.deliveryConfig.discountPercent}
                    onChange={(e) => {
                      setDraftRestaurant({
                        ...draftRestaurant,
                        deliveryConfig: {
                          ...draftRestaurant.deliveryConfig,
                          discountPercent: Number(e.target.value) || 0,
                        },
                      });
                      setHasProfileUnsaved(true);
                    }}
                    className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <span className="font-semibold text-gray-700 block">Modalidades ativas</span>
                  <div className="flex flex-wrap gap-2">
                    {(['delivery', 'pickup', 'dine_in'] as FulfillmentType[]).map((mod) => {
                      const active =
                        draftRestaurant.deliveryConfig.enabledModalities.includes(mod);
                      return (
                        <label
                          key={mod}
                          className="inline-flex items-center gap-1.5 bg-white border border-[var(--line)] rounded-lg px-2.5 py-1.5 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={(e) => {
                              const current =
                                draftRestaurant.deliveryConfig.enabledModalities;
                              const next = e.target.checked
                                ? [...current, mod]
                                : current.filter((x) => x !== mod);
                              setDraftRestaurant({
                                ...draftRestaurant,
                                deliveryConfig: {
                                  ...draftRestaurant.deliveryConfig,
                                  enabledModalities:
                                    next.length > 0 ? next : [mod],
                                },
                              });
                              setHasProfileUnsaved(true);
                            }}
                          />
                          <span>{FULFILLMENT_LABELS[mod]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-gray-700 block">Pagamentos aceitos</span>
                  <div className="flex flex-wrap gap-2">
                    {(['pix', 'cash', 'debit', 'credit'] as PaymentMethodType[]).map((pm) => {
                      const active =
                        draftRestaurant.deliveryConfig.acceptedPayments.includes(pm);
                      return (
                        <label
                          key={pm}
                          className="inline-flex items-center gap-1.5 bg-white border border-[var(--line)] rounded-lg px-2.5 py-1.5 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={(e) => {
                              const current =
                                draftRestaurant.deliveryConfig.acceptedPayments;
                              const next = e.target.checked
                                ? [...current, pm]
                                : current.filter((x) => x !== pm);
                              setDraftRestaurant({
                                ...draftRestaurant,
                                deliveryConfig: {
                                  ...draftRestaurant.deliveryConfig,
                                  acceptedPayments:
                                    next.length > 0 ? next : [pm],
                                },
                              });
                              setHasProfileUnsaved(true);
                            }}
                          />
                          <span>{PAYMENT_LABELS[pm]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-gray-700">
                  Regiões / Bairros atendidos (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={draftRestaurant.deliveryConfig.servedRegions.join(', ')}
                  onChange={(e) => {
                    setDraftRestaurant({
                      ...draftRestaurant,
                      deliveryConfig: {
                        ...draftRestaurant.deliveryConfig,
                        servedRegions: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    });
                    setHasProfileUnsaved(true);
                  }}
                  className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs"
                />
              </div>
            </div>

            {isCloudAdmin && (
              <div className="md:col-span-2 space-y-1">
                <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                  E-mails de Administradores deste Restaurante (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={(draftRestaurant.adminEmails || []).join(', ')}
                  onChange={(e) => {
                    setDraftRestaurant({
                      ...draftRestaurant,
                      adminEmails: e.target.value
                        .split(',')
                        .map((s) => s.trim().toLowerCase())
                        .filter(Boolean),
                    });
                    setHasProfileUnsaved(true);
                  }}
                  className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-[var(--line)]">
            <button
              type="button"
              disabled={isSaving || uploadingTarget !== null}
              onClick={() => void handleSaveProfile(false)}
              data-testid="admin-save-restaurant-btn"
              className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
            >
              {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>Salvar Estabelecimento</span>
            </button>
          </div>
        </div>
      )}

      {/* SUBTAB 2: ORDERS & AUDIT */}
      {subTab === 'orders' && (
        <AdminRestaurantOrdersTab
          restaurantId={selectedRestaurantId}
          restaurant={draftRestaurant || undefined}
          showStatus={showStatus}
        />
      )}

      {/* SUBTAB 3: DIGITAL MENU CATEGORIES & PRODUCTS */}
      {subTab === 'menu' && (
        <>
          {/* Menus Selector Card */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-xl text-[var(--g)] font-bold">
                  Cardápios de {draftRestaurant?.name || 'Restaurante'}
                </h3>
                <p className="text-xs text-[var(--ink)]/70">
                  Gerencie cardápios, cores, categorias, variações (P/M/G, Copo/Jarra), sabores e fotos com recorte.
                </p>
              </div>
              <button
                type="button"
                data-testid="admin-create-menu-btn"
                disabled={isSaving}
                onClick={handleCreateMenu}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-wider shadow-xs cursor-pointer disabled:opacity-60"
              >
                <Plus size={15} />
                <span>Novo Cardápio</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {menusForRestaurant.map((menu) => {
                const isSelected = menu.id === draftMenu?.id;
                const menuTheme = cloneDigitalMenuTheme(menu.theme);
                const isConfirmingDel = confirmDeleteMenuId === menu.id;

                return (
                  <div
                    key={menu.id}
                    data-testid={`admin-menu-card-${menu.id}`}
                    className={`rounded-2xl border p-4 space-y-3 transition-all ${
                      isSelected
                        ? 'bg-[#EDE6D1]/80 border-[var(--g)] shadow-sm'
                        : 'bg-[var(--off)] border-[var(--line)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => selectMenu(menu)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: menuTheme.secondaryColor }}
                          />
                          <span className="font-serif font-bold text-base text-[var(--ink)] truncate">
                            {menu.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--ink)]/65 mt-1">
                          {menu.categories.length} categorias · {menu.items.length} produtos
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {menu.isDefault && (
                          <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            <Star size={10} className="fill-amber-500 text-amber-500" />
                            Padrão
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            menu.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {menu.active ? 'Ativo' : 'Oculto'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--line)]">
                      <button
                        type="button"
                        onClick={() => selectMenu(menu)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--g)] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 size={12} />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDuplicateMenu(menu.id)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--sand)] cursor-pointer"
                      >
                        <Copy size={12} />
                        <span>Duplicar</span>
                      </button>

                      {!menu.isDefault && (
                        <button
                          type="button"
                          onClick={() => void setDefaultDigitalMenuById(menu.id)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--sand)] cursor-pointer"
                        >
                          <Star size={12} />
                          <span>Padrão</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void toggleDigitalMenuActive(menu.id)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--sand)] cursor-pointer"
                      >
                        {menu.active ? <EyeOff size={12} /> : <Eye size={12} />}
                        <span>{menu.active ? 'Ocultar' : 'Ativar'}</span>
                      </button>

                      {menusForRestaurant.length > 1 &&
                        (isConfirmingDel ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await deleteDigitalMenu(menu.id);
                                setConfirmDeleteMenuId(null);
                                if (ok) showStatus('success', 'Cardápio excluído.');
                              }}
                              className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMenuId(null)}
                              className="px-2 py-1 rounded-lg border border-[var(--line)] text-[11px]"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMenuId(menu.id)}
                            title="Excluir cardápio"
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Menu Editor */}
          {draftMenu && (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-8 shadow-xl space-y-8">
              {/* Menu Name + Theme Colors */}
              <div className="space-y-4 pb-6 border-b border-[var(--line)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-[var(--g)]">
                    Editando: {draftMenu.name}
                  </h3>
                  <div className="flex items-center gap-2">
                    {hasUnsaved ? (
                      <span className="text-xs bg-amber-100 text-amber-800 px-3 py-1 rounded-full font-semibold">
                        Alterações pendentes
                      </span>
                    ) : (
                      <span className="text-xs bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full font-semibold inline-flex items-center gap-1">
                        <Check size={12} /> Sincronizado
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                      Nome do Cardápio *
                    </label>
                    <input
                      type="text"
                      value={draftMenu.name}
                      onChange={(e) => {
                        setDraftMenu({ ...draftMenu, name: e.target.value });
                        setHasUnsaved(true);
                      }}
                      className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                      Subtítulo / Descrição
                    </label>
                    <input
                      type="text"
                      value={draftMenu.description || ''}
                      onChange={(e) => {
                        setDraftMenu({ ...draftMenu, description: e.target.value });
                        setHasUnsaved(true);
                      }}
                      className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Dedicated Menu Images Gallery Space Manager */}
                <div className="space-y-4 pt-2 pb-4 border-b border-[var(--line)]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-serif text-lg font-bold text-[var(--g)] flex items-center gap-2">
                        <ImageIcon size={18} />
                        <span>Espaço do Cardápio &amp; Galeria de Imagens ({(draftMenu.menuImages || []).length})</span>
                      </h4>
                      <p className="text-xs text-[var(--ink)]/70">
                        Envie fotografias do cardápio para serem exibidas diretamente dentro da opção Restaurante do questionário.
                      </p>
                    </div>

                    <label className="btn-primary cursor-pointer px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2">
                      {uploadingTarget === 'menu-gallery' ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Upload size={15} />
                      )}
                      <span>Enviar Imagens do Cardápio</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        data-testid="admin-menu-gallery-upload"
                        onChange={(e) => {
                          const files = e.target.files;
                          if (files && files.length > 0) {
                            void handleUploadMenuGalleryImages(files);
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {(!draftMenu.menuImages || draftMenu.menuImages.length === 0) ? (
                    <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--off)] p-6 text-center text-xs text-[var(--ink)]/70">
                      Nenhuma imagem do cardápio enviada ainda. Clique em &quot;Enviar Imagens do Cardápio&quot; acima para adicionar.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[...(draftMenu.menuImages || [])]
                        .sort((a, b) => a.order - b.order)
                        .map((img, idx, arr) => {
                          const isCropping = editingGalleryCropId === img.id;
                          const zoom = img.crop?.zoom ?? 1;
                          const posX = img.crop?.posX ?? 50;
                          const posY = img.crop?.posY ?? 50;
                          return (
                            <div
                              key={img.id}
                              className="rounded-2xl bg-[var(--off)] border border-[var(--line)] p-3.5 space-y-3"
                            >
                              <div className="relative h-40 rounded-xl overflow-hidden bg-gray-100 border border-[var(--line)]">
                                <img
                                  src={img.url}
                                  alt={img.caption || `Imagem ${idx + 1} do cardápio`}
                                  style={{
                                    objectPosition: `${posX}% ${posY}%`,
                                    transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                                  }}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute top-2 left-2 bg-black/70 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                                  #{idx + 1}
                                </span>
                              </div>

                              <input
                                type="text"
                                placeholder="Legenda opcional (ex.: Cardápio de Peixes e Moquecas)"
                                value={img.caption || ''}
                                onChange={(e) => {
                                  setDraftMenu({
                                    ...draftMenu,
                                    menuImages: (draftMenu.menuImages || []).map((entry) =>
                                      entry.id === img.id ? { ...entry, caption: e.target.value } : entry
                                    ),
                                  });
                                  setHasUnsaved(true);
                                }}
                                className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs"
                              />

                              {isCropping && (
                                <ImageCropControls
                                  label="Enquadramento & Zoom"
                                  imageSrc={img.url}
                                  crop={img.crop}
                                  aspectClass="h-32 w-full"
                                  onChange={(crop) => {
                                    setDraftMenu({
                                      ...draftMenu,
                                      menuImages: (draftMenu.menuImages || []).map((entry) =>
                                        entry.id === img.id ? { ...entry, crop } : entry
                                      ),
                                    });
                                    setHasUnsaved(true);
                                  }}
                                />
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleReorderMenuGalleryImage(img.id, 'up')}
                                    title="Mover para antes"
                                    className="p-1.5 rounded-lg bg-white border border-[var(--line)] disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === arr.length - 1}
                                    onClick={() => handleReorderMenuGalleryImage(img.id, 'down')}
                                    title="Mover para depois"
                                    className="p-1.5 rounded-lg bg-white border border-[var(--line)] disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingGalleryCropId(isCropping ? null : img.id)
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[var(--line)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Crop size={12} />
                                    <span>{isCropping ? 'Fechar recorte' : 'Recortar'}</span>
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMenuGalleryImage(img)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 size={12} />
                                  <span>Excluir</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--gm)]">
                      <Palette size={14} /> Cores do Cardápio
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftMenu({
                          ...draftMenu,
                          theme: { ...DEFAULT_DIGITAL_MENU_THEME },
                        });
                        setHasUnsaved(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-[var(--line)] cursor-pointer"
                    >
                      <RotateCcw size={11} />
                      Restaurar Branco &amp; Vermelho
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {(
                      [
                        ['primaryColor', 'Fundo'],
                        ['secondaryColor', 'Destaque'],
                        ['buttonColor', 'Botões'],
                        ['highlightColor', 'Realce'],
                        ['textColor', 'Texto'],
                      ] as const
                    ).map(([key, label]) => (
                      <div
                        key={key}
                        className="rounded-xl bg-[var(--off)] border border-[var(--line)] p-2.5 space-y-1"
                      >
                        <span className="block text-[10px] font-semibold text-gray-600">{label}</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={draftMenu.theme[key]}
                            onChange={(e) => {
                              setDraftMenu({
                                ...draftMenu,
                                theme: { ...draftMenu.theme, [key]: e.target.value },
                              });
                              setHasUnsaved(true);
                            }}
                            className="w-7 h-7 rounded border border-gray-300 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={draftMenu.theme[key]}
                            onChange={(e) => {
                              setDraftMenu({
                                ...draftMenu,
                                theme: { ...draftMenu.theme, [key]: e.target.value },
                              });
                              setHasUnsaved(true);
                            }}
                            className="w-full bg-white border border-[var(--line)] rounded px-1.5 py-1 text-[11px] font-mono"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Categories Manager */}
              <div className="space-y-4 pb-6 border-b border-[var(--line)]">
                <h4 className="font-serif text-lg font-bold text-[var(--g)]">
                  Categorias do Cardápio ({orderedCategories.length})
                </h4>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Nova categoria..."
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      }
                    }}
                    className="flex-1 min-w-[200px] bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Adicionar Categoria</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {orderedCategories.map((cat, idx) => (
                    <div
                      key={cat.id}
                      className="rounded-xl bg-[var(--off)] border border-[var(--line)] px-3.5 py-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {editingCategoryId === cat.id ? (
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editingCategoryName}
                              onChange={(e) => setEditingCategoryName(e.target.value)}
                              className="flex-1 bg-white border border-[var(--line)] rounded-lg px-2.5 py-1 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitCategoryRename(cat.id)}
                              className="px-3 py-1 rounded-lg bg-[var(--g)] text-white text-xs font-semibold cursor-pointer"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-xs font-bold text-[var(--gm)] tabular-nums">
                              #{idx + 1}
                            </span>
                            <span className="font-semibold text-sm text-[var(--ink)] truncate">
                              {cat.name}
                            </span>
                            <span className="text-[11px] text-[var(--ink)]/60">
                              ({draftMenu.items.filter((i) => i.categoryId === cat.id).length} itens)
                            </span>
                            {cat.requiresAge18 && (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded">
                                +18
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDraftMenu({
                                ...draftMenu,
                                categories: draftMenu.categories.map((c) =>
                                  c.id === cat.id ? { ...c, visible: c.visible === false } : c
                                ),
                              });
                              setHasUnsaved(true);
                            }}
                            title={cat.visible === false ? 'Mostrar categoria' : 'Ocultar categoria'}
                            className="p-1.5 rounded-lg bg-white border border-[var(--line)] cursor-pointer"
                          >
                            {cat.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleReorderCategory(cat.id, 'up')}
                            title="Subir"
                            className="p-1.5 rounded-lg bg-white border border-[var(--line)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedCategories.length - 1}
                            onClick={() => handleReorderCategory(cat.id, 'down')}
                            title="Descer"
                            className="p-1.5 rounded-lg bg-white border border-[var(--line)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryId(cat.id);
                              setEditingCategoryName(cat.name);
                            }}
                            title="Renomear"
                            className="p-1.5 rounded-lg bg-white border border-[var(--line)] cursor-pointer"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.id)}
                            title="Excluir"
                            className="p-1.5 rounded-lg bg-white border border-red-200 text-red-600 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dishes Manager */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <UtensilsCrossed size={18} className="text-[var(--g)]" />
                    <h4 className="font-serif text-lg font-bold text-[var(--g)]">
                      Produtos &amp; Pratos ({draftMenu.items.length})
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {draftMenu.items.length > 0 &&
                      (confirmClearAllDishes ? (
                        <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-full px-3 py-1">
                          <button
                            type="button"
                            onClick={() => void handleClearAllDishes()}
                            className="text-xs font-bold text-red-700 hover:underline cursor-pointer"
                          >
                            Confirmar remoção total
                          </button>
                          <span className="text-red-300">·</span>
                          <button
                            type="button"
                            onClick={() => setConfirmClearAllDishes(false)}
                            className="text-xs text-gray-600 hover:underline cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearAllDishes(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 size={14} />
                          <span>Remover Todos os Produtos</span>
                        </button>
                      ))}

                    <button
                      type="button"
                      data-testid="admin-add-dish-btn"
                      onClick={() =>
                        setEditingDish({
                          isNew: true,
                          data: {
                            id: `mitem-${Date.now().toString(36)}-${Math.random()
                              .toString(36)
                              .slice(2, 5)}`,
                            categoryId: orderedCategories[0]?.id || '',
                            name: '',
                            description: '',
                            price: 0,
                            photo: '',
                            available: true,
                            order: draftMenu.items.length + 1,
                          },
                        })
                      }
                      className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                      <Plus size={15} />
                      <span>Adicionar Produto</span>
                    </button>
                  </div>
                </div>

                {/* Search + Category filter */}
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                    />
                    <input
                      type="search"
                      value={dishSearch}
                      onChange={(e) => setDishSearch(e.target.value)}
                      placeholder="Buscar produto pelo nome..."
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-[var(--off)] border border-[var(--line)]"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDishCategoryFilter('all')}
                      className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                        dishCategoryFilter === 'all'
                          ? 'bg-[var(--g)] text-white'
                          : 'bg-[var(--sand)] text-[var(--ink)]/80'
                      }`}
                    >
                      Todas ({draftMenu.items.length})
                    </button>
                    {orderedCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setDishCategoryFilter(cat.id)}
                        className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                          dishCategoryFilter === cat.id
                            ? 'bg-[var(--g)] text-white'
                            : 'bg-[var(--sand)] text-[var(--ink)]/80'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dish Editor Form */}
                {editingDish && (
                  <form
                    onSubmit={handleSaveDishEditor}
                    className="rounded-2xl bg-[#EDE6D1]/70 border border-[var(--g)]/35 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="font-serif text-lg font-bold text-[var(--g)]">
                        {editingDish.isNew ? 'Novo Produto' : `Editando: ${editingDish.data.name}`}
                      </h5>
                      <button
                        type="button"
                        onClick={() => setEditingDish(null)}
                        className="text-xs px-3 py-1 rounded-full border border-[var(--line)] bg-white cursor-pointer"
                      >
                        Fechar
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                          Nome do produto *
                        </label>
                        <input
                          type="text"
                          required
                          data-testid="admin-dish-name"
                          value={editingDish.data.name}
                          onChange={(e) =>
                            setEditingDish({
                              ...editingDish,
                              data: { ...editingDish.data, name: e.target.value },
                            })
                          }
                          className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                            Preço base (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            data-testid="admin-dish-price"
                            value={editingDish.data.price}
                            onChange={(e) =>
                              setEditingDish({
                                ...editingDish,
                                data: {
                                  ...editingDish.data,
                                  price: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                            Categoria
                          </label>
                          <select
                            data-testid="admin-dish-category"
                            value={editingDish.data.categoryId}
                            onChange={(e) =>
                              setEditingDish({
                                ...editingDish,
                                data: { ...editingDish.data, categoryId: e.target.value },
                              })
                            }
                            className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-sm"
                          >
                            {orderedCategories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                          Descrição detalhada
                        </label>
                        <textarea
                          rows={2}
                          data-testid="admin-dish-desc"
                          value={editingDish.data.description}
                          onChange={(e) =>
                            setEditingDish({
                              ...editingDish,
                              data: { ...editingDish.data, description: e.target.value },
                            })
                          }
                          className="w-full bg-white border border-[var(--line)] rounded-xl p-3 text-sm"
                        />
                      </div>

                      {/* Variations Editor (Tamanhos / Opções) */}
                      <div className="md:col-span-2 rounded-xl bg-white border border-[var(--line)] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase text-[var(--gm)]">
                            Variações / Tamanhos (opcional)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const current = editingDish.data.variations || [];
                              const nextVar: ItemVariation = {
                                id: `var-${Date.now().toString(36)}`,
                                label: current.length === 0 ? 'Pequena' : 'Nova opção',
                                price: editingDish.data.price || 0,
                                available: true,
                              };
                              setEditingDish({
                                ...editingDish,
                                data: { ...editingDish.data, variations: [...current, nextVar] },
                              });
                            }}
                            className="px-3 py-1 rounded-lg bg-[var(--g)] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={12} />
                            <span>Adicionar Variação</span>
                          </button>
                        </div>

                        {(editingDish.data.variations || []).map((v, idx) => (
                          <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              placeholder="Ex.: Média / Jarra 1 L"
                              value={v.label}
                              onChange={(e) => {
                                const next = [...(editingDish.data.variations || [])];
                                next[idx] = { ...v, label: e.target.value };
                                setEditingDish({
                                  ...editingDish,
                                  data: { ...editingDish.data, variations: next },
                                });
                              }}
                              className="col-span-6 bg-[var(--off)] border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={v.price}
                              onChange={(e) => {
                                const next = [...(editingDish.data.variations || [])];
                                next[idx] = { ...v, price: Number(e.target.value) || 0 };
                                setEditingDish({
                                  ...editingDish,
                                  data: { ...editingDish.data, variations: next },
                                });
                              }}
                              className="col-span-3 bg-[var(--off)] border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <label className="col-span-2 flex items-center gap-1 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={v.available !== false}
                                onChange={(e) => {
                                  const next = [...(editingDish.data.variations || [])];
                                  next[idx] = { ...v, available: e.target.checked };
                                  setEditingDish({
                                    ...editingDish,
                                    data: { ...editingDish.data, variations: next },
                                  });
                                }}
                              />
                              <span>Ativo</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const next = (editingDish.data.variations || []).filter(
                                  (_, i) => i !== idx
                                );
                                setEditingDish({
                                  ...editingDish,
                                  data: { ...editingDish.data, variations: next },
                                });
                              }}
                              className="col-span-1 text-red-600 flex justify-center cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Flavors & Accompaniments */}
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                          Sabores (separados por vírgula)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex.: Cupuaçu, Bacuri, Acerola, Cajá"
                          value={(editingDish.data.flavors || []).join(', ')}
                          onChange={(e) =>
                            setEditingDish({
                              ...editingDish,
                              data: {
                                ...editingDish.data,
                                flavors: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              },
                            })
                          }
                          className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-semibold uppercase text-[var(--gm)]">
                          Acompanhamentos (separados por vírgula)
                        </label>
                        <input
                          type="text"
                          placeholder="Ex.: Arroz branco, farofa, vinagrete"
                          value={(editingDish.data.accompaniments || []).join(', ')}
                          onChange={(e) =>
                            setEditingDish({
                              ...editingDish,
                              data: {
                                ...editingDish.data,
                                accompaniments: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              },
                            })
                          }
                          className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs"
                        />
                      </div>

                      {/* Photo Upload + Interactive Crop */}
                      <div className="md:col-span-2 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase text-[var(--gm)]">
                            Fotografia Real &amp; Recorte
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer bg-white hover:bg-[var(--sand)] border border-[var(--line)] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2">
                              {uploadingTarget === 'dish-photo' ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Upload size={14} />
                              )}
                              <span>
                                {editingDish.data.photo
                                  ? 'Substituir fotografia'
                                  : 'Enviar fotografia real'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) void handleDishPhotoUpload(file);
                                }}
                              />
                            </label>
                            {editingDish.data.photo && (
                              <button
                                type="button"
                                onClick={() => {
                                  const prev = editingDish.data.photo;
                                  setEditingDish({
                                    ...editingDish,
                                    data: { ...editingDish.data, photo: '' },
                                  });
                                  if (prev) void deleteUploadedImageByUrl(prev, firebaseUser);
                                }}
                                className="text-xs text-red-600 hover:underline px-2 cursor-pointer"
                              >
                                Remover foto
                              </button>
                            )}
                          </div>
                        </div>

                        {editingDish.data.photo && (
                          <ImageCropControls
                            label="Zoom e Posição da Foto no Cardápio"
                            imageSrc={editingDish.data.photo}
                            crop={editingDish.data.photoCrop}
                            aspectClass="h-44 w-full max-w-sm"
                            onChange={(crop) =>
                              setEditingDish({
                                ...editingDish,
                                data: { ...editingDish.data, photoCrop: crop },
                              })
                            }
                          />
                        )}
                      </div>

                      {/* Availability Schedule & Flags */}
                      <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-white border border-[var(--line)] p-3 text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingDish.data.available}
                            onChange={(e) =>
                              setEditingDish({
                                ...editingDish,
                                data: { ...editingDish.data, available: e.target.checked },
                              })
                            }
                            className="w-4 h-4 accent-[var(--g)]"
                          />
                          <span>Produto disponível</span>
                        </label>

                        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingDish.data.customizableAccompaniments)}
                            onChange={(e) =>
                              setEditingDish({
                                ...editingDish,
                                data: {
                                  ...editingDish.data,
                                  customizableAccompaniments: e.target.checked,
                                },
                              })
                            }
                            className="w-4 h-4 accent-[var(--g)]"
                          />
                          <span>Cliente pode retirar acomp.</span>
                        </label>

                        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingDish.data.requiresAge18)}
                            onChange={(e) =>
                              setEditingDish({
                                ...editingDish,
                                data: { ...editingDish.data, requiresAge18: e.target.checked },
                              })
                            }
                            className="w-4 h-4 accent-[var(--g)]"
                          />
                          <span>Exige verificação +18</span>
                        </label>
                      </div>

                      <div className="md:col-span-2 flex justify-end pt-1">
                        <button
                          type="submit"
                          data-testid="admin-dish-submit"
                          disabled={isSaving || uploadingTarget !== null}
                          className="btn-primary px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                        >
                          {isSaving ? 'Salvando...' : 'Salvar Produto no Cardápio'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Dishes Grid */}
                {filteredDishes.length === 0 ? (
                  <div className="text-center py-8 rounded-2xl bg-[var(--off)] border border-[var(--line)] text-xs text-[var(--ink)]/70">
                    Nenhum produto cadastrado neste cardápio. Use o espaço de imagens acima ou clique em &quot;Adicionar Produto&quot;.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredDishes.map((item) => {
                      const catName =
                        orderedCategories.find((c) => c.id === item.categoryId)?.name ||
                        'Sem categoria';
                      const startingPrice = getStartingPriceForItem(item);
                      const hasVariations = Boolean(item.variations && item.variations.length > 0);

                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-[var(--off)] border border-[var(--line)] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {item.photo ? (
                                <img
                                  src={item.photo}
                                  alt={item.name}
                                  className="w-16 h-16 rounded-xl object-cover border border-[var(--line)] shrink-0"
                                />
                              ) : (
                                <div className="w-16 h-16 rounded-xl bg-white border border-[var(--line)] flex items-center justify-center text-gray-400 shrink-0">
                                  <UtensilsCrossed size={20} />
                                </div>
                              )}
                              <div className="min-w-0">
                                <h6 className="font-semibold text-sm text-[var(--ink)] truncate">
                                  {item.name}
                                </h6>
                                <p className="text-[11px] text-[var(--ink)]/65 tabular-nums">
                                  {catName} ·{' '}
                                  <strong className="text-[#B91C1C]">
                                    {hasVariations
                                      ? `A partir de ${formatMenuPriceBrl(startingPrice)}`
                                      : formatMenuPriceBrl(startingPrice)}
                                  </strong>
                                </p>
                                <span
                                  className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    item.available
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-gray-200 text-gray-600'
                                  }`}
                                >
                                  {item.available ? 'Disponível' : 'Indisponível'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleToggleDishAvailable(item.id)}
                                title={item.available ? 'Pausar / Esgotado' : 'Ativar'}
                                className="p-2 rounded-lg bg-white border border-[var(--line)] hover:bg-[var(--sand)] cursor-pointer"
                              >
                                {item.available ? <EyeOff size={14} /> : <Eye size={14} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDuplicateDish(item)}
                                title="Duplicar produto"
                                className="p-2 rounded-lg bg-white border border-[var(--line)] hover:bg-[var(--sand)] cursor-pointer"
                              >
                                <Copy size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDish({ isNew: false, data: structuredClone(item) })
                                }
                                title="Editar produto completo"
                                className="p-2 rounded-lg bg-[var(--g)] text-white hover:bg-[var(--gd)] cursor-pointer"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteDish(item)}
                                title="Excluir produto"
                                className="p-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Direct inline price editing for ALL products and variations */}
                          <div className="pt-2 border-t border-[var(--line)] flex flex-wrap items-center gap-2 text-xs">
                            {hasVariations ? (
                              item.variations!.map((v) => (
                                <label
                                  key={v.id}
                                  className="inline-flex items-center gap-1.5 bg-white border border-[var(--line)] rounded-lg px-2 py-1"
                                >
                                  <span className="text-[11px] font-medium text-gray-600">
                                    {v.label} (R$):
                                  </span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    aria-label={`Valor ${v.label} de ${item.name}`}
                                    value={v.price}
                                    onChange={(e) =>
                                      handleInlineDishPriceChange(
                                        item.id,
                                        Number(e.target.value),
                                        v.id
                                      )
                                    }
                                    className="w-20 font-bold text-[#B91C1C] tabular-nums focus:outline-none"
                                  />
                                </label>
                              ))
                            ) : (
                              <label className="inline-flex items-center gap-1.5 bg-white border border-[var(--line)] rounded-lg px-2.5 py-1">
                                <span className="text-[11px] font-medium text-gray-600">
                                  Valor (R$):
                                </span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  aria-label={`Valor de ${item.name}`}
                                  value={item.price}
                                  onChange={(e) =>
                                    handleInlineDishPriceChange(item.id, Number(e.target.value))
                                  }
                                  className="w-24 font-bold text-[#B91C1C] tabular-nums focus:outline-none"
                                />
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Sticky Save Bar */}
              <div className="sticky bottom-0 z-20 -mx-5 sm:-mx-8 -mb-5 sm:-mb-8 px-5 sm:px-8 py-4 bg-[var(--card)]/95 backdrop-blur-md border-t border-[var(--line)] rounded-b-3xl flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={isSaving || uploadingTarget !== null}
                  onClick={() => void handleSaveMenu(false)}
                  data-testid="admin-save-menu-btn"
                  className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold uppercase tracking-wider shadow cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  <span>Salvar Cardápio</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving || uploadingTarget !== null}
                  onClick={() => void handleSaveMenu(true)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold uppercase tracking-wider bg-[var(--g)] hover:bg-[var(--gd)] text-white shadow cursor-pointer disabled:opacity-60"
                >
                  <Check size={16} />
                  <span>Salvar e Ver no Site</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
