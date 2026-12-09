import { User } from 'firebase/auth';
import {
  AdminAuditLogEntry,
  DigitalMenu,
  FulfillmentType,
  GuestArrivalRecord,
  GuestArrivalStatus,
  PaymentMethodType,
  PriceHistoryEntry,
  RestaurantOrder,
  RestaurantOrderStatus,
  RestaurantProfile,
} from '../types';
import { compressImageFile } from './imageUtils';
import { validateImageFileClient } from './digitalMenu';

export interface UploadedImageResult {
  url: string;
  filename: string;
  mimeType: string;
  size: number;
}

export async function uploadAdminImageFile(
  file: File,
  user: User | null,
  options: { maxDimension?: number; preserveTransparency?: boolean } = {}
): Promise<UploadedImageResult> {
  if (!user) {
    throw new Error('Faça login como administrador para enviar fotografias.');
  }

  const check = validateImageFileClient(file);
  if (!check.valid) {
    throw new Error(check.error || 'Arquivo de imagem inválido.');
  }

  const dataBase64 = await compressImageFile(file, {
    maxDimension: options.maxDimension ?? 1400,
    quality: 0.8,
    preserveTransparency: options.preserveTransparency ?? false,
    maxDataUrlLength: 160000,
  });

  try {
    const idToken = await user.getIdToken();
    const response = await fetch('/api/uploads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        filename: file.name,
        dataBase64,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as Partial<UploadedImageResult> & {
      error?: string;
    };
    if (response.ok && payload.url) {
      return {
        url: payload.url,
        filename: payload.filename || '',
        mimeType: payload.mimeType || 'image/jpeg',
        size: payload.size || 0,
      };
    }

    if (response.status === 401 || response.status === 403 || response.status === 400 || response.status === 413) {
      throw new Error(payload.error || 'Falha ao enviar imagem para o servidor.');
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Sessão inválida') ||
        err.message.includes('Acesso restrito') ||
        err.message.includes('Formato não permitido') ||
        err.message.includes('excede o limite'))
    ) {
      throw err;
    }
  }

  return {
    url: dataBase64,
    filename: file.name,
    mimeType: 'image/jpeg',
    size: dataBase64.length,
  };
}

export async function deleteUploadedImageByUrl(
  url: string | undefined,
  user: User | null
): Promise<void> {
  if (!url || !user || !url.startsWith('/uploads/')) return;
  const filename = url.replace(/^\/uploads\//, '').split('?')[0];
  if (!filename) return;

  try {
    const idToken = await user.getIdToken();
    await fetch(`/api/uploads/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {
    // Non-fatal cleanup
  }
}

export interface SubmitArrivalInput {
  reservationId?: string;
  clientName?: string;
  clientPhone?: string;
  arrivalDate: string;
  arrivalTime: string;
  guestsCount: number;
}

export interface SubmitArrivalResponse {
  arrival: GuestArrivalRecord;
  confirmToken: string;
}

export async function submitGuestArrival(
  input: SubmitArrivalInput
): Promise<SubmitArrivalResponse> {
  const response = await fetch('/api/arrivals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<SubmitArrivalResponse> & {
    error?: string;
  };
  if (!response.ok || !payload.arrival || !payload.confirmToken) {
    throw new Error(payload.error || 'Não foi possível registrar os dados de chegada.');
  }

  return {
    arrival: payload.arrival,
    confirmToken: payload.confirmToken,
  };
}

export async function confirmGuestArrivalWhatsApp(
  arrivalId: string,
  confirmToken: string
): Promise<GuestArrivalRecord> {
  const response = await fetch(`/api/arrivals/${encodeURIComponent(arrivalId)}/confirm`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmToken }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    arrival?: GuestArrivalRecord;
    error?: string;
  };
  if (!response.ok || !payload.arrival) {
    throw new Error(payload.error || 'Não foi possível confirmar o envio no WhatsApp.');
  }

  return payload.arrival;
}

export async function fetchAdminArrivals(user: User): Promise<GuestArrivalRecord[]> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/arrivals', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    arrivals?: GuestArrivalRecord[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao carregar registros de chegada.');
  }
  return Array.isArray(payload.arrivals) ? payload.arrivals : [];
}

export async function updateAdminArrival(
  user: User,
  id: string,
  patch: { status?: GuestArrivalStatus; adminNotes?: string }
): Promise<GuestArrivalRecord> {
  const idToken = await user.getIdToken();
  const response = await fetch(`/api/arrivals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(patch),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    arrival?: GuestArrivalRecord;
    error?: string;
  };
  if (!response.ok || !payload.arrival) {
    throw new Error(payload.error || 'Erro ao atualizar registro.');
  }
  return payload.arrival;
}

export async function deleteAdminArrival(user: User, id: string): Promise<void> {
  const idToken = await user.getIdToken();
  const response = await fetch(`/api/arrivals/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Erro ao excluir registro.');
  }
}

// --- Multi-Restaurant Digital Menu & Authoritative Orders API ---

export interface PublicRestaurantsStateResponse {
  restaurants: RestaurantProfile[];
  menus: DigitalMenu[];
}

export async function fetchPublicRestaurantsState(): Promise<PublicRestaurantsStateResponse> {
  const response = await fetch('/api/restaurants');
  const payload = (await response.json().catch(() => ({}))) as Partial<PublicRestaurantsStateResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao carregar cardápios dos restaurantes.');
  }
  return {
    restaurants: Array.isArray(payload.restaurants) ? payload.restaurants : [],
    menus: Array.isArray(payload.menus) ? payload.menus : [],
  };
}

export interface SubmitRestaurantOrderInput {
  restaurantId: string;
  menuId?: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  deliveryAddress?: string;
  deliveryRegion?: string;
  addressReference?: string;
  paymentMethod: PaymentMethodType;
  cashChangeFor?: number;
  generalNotes?: string;
  ageConfirmed18Plus?: boolean;
  ageBirthYear?: number;
  items: Array<{
    itemId: string;
    variationId?: string;
    flavor?: string;
    milkOptionId?: string;
    removedAccompaniments?: string[];
    addons?: Array<{ id: string; quantity: number }>;
    quantity: number;
    notes?: string;
  }>;
}

export interface SubmitRestaurantOrderResponse {
  order: RestaurantOrder;
  whatsappUrl: string;
}

export async function submitRestaurantOrder(
  input: SubmitRestaurantOrderInput
): Promise<SubmitRestaurantOrderResponse> {
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = (await response.json().catch(() => ({}))) as Partial<SubmitRestaurantOrderResponse> & {
    error?: string;
  };
  if (!response.ok || !payload.order || !payload.whatsappUrl) {
    throw new Error(payload.error || 'Não foi possível enviar o pedido. Verifique os campos e tente novamente.');
  }
  return {
    order: payload.order,
    whatsappUrl: payload.whatsappUrl,
  };
}

export interface AdminRestaurantsStateResponse {
  restaurants: RestaurantProfile[];
  menus: DigitalMenu[];
  priceHistory: PriceHistoryEntry[];
  auditLogs: AdminAuditLogEntry[];
  isGlobalAdmin: boolean;
}

export async function fetchAdminRestaurantsState(
  user: User
): Promise<AdminRestaurantsStateResponse> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/admin/restaurants-state', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const payload = (await response.json().catch(() => ({}))) as Partial<AdminRestaurantsStateResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao carregar painel administrativo de restaurantes.');
  }
  return {
    restaurants: Array.isArray(payload.restaurants) ? payload.restaurants : [],
    menus: Array.isArray(payload.menus) ? payload.menus : [],
    priceHistory: Array.isArray(payload.priceHistory) ? payload.priceHistory : [],
    auditLogs: Array.isArray(payload.auditLogs) ? payload.auditLogs : [],
    isGlobalAdmin: Boolean(payload.isGlobalAdmin),
  };
}

export async function createAdminRestaurant(
  user: User,
  data: Partial<RestaurantProfile>
): Promise<{ restaurant: RestaurantProfile; menu: DigitalMenu; auditLog: AdminAuditLogEntry }> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/admin/restaurants', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(data),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    restaurant?: RestaurantProfile;
    menu?: DigitalMenu;
    auditLog?: AdminAuditLogEntry;
    error?: string;
  };
  if (!response.ok || !payload.restaurant || !payload.menu) {
    throw new Error(payload.error || 'Erro ao criar estabelecimento.');
  }
  return {
    restaurant: payload.restaurant,
    menu: payload.menu,
    auditLog: payload.auditLog!,
  };
}

export async function updateAdminRestaurant(
  user: User,
  restaurantId: string,
  patch: Partial<RestaurantProfile>
): Promise<{ restaurant: RestaurantProfile; auditLog: AdminAuditLogEntry }> {
  const idToken = await user.getIdToken();
  const response = await fetch(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(patch),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    restaurant?: RestaurantProfile;
    auditLog?: AdminAuditLogEntry;
    error?: string;
  };
  if (!response.ok || !payload.restaurant) {
    throw new Error(payload.error || 'Erro ao salvar dados do restaurante.');
  }
  return {
    restaurant: payload.restaurant,
    auditLog: payload.auditLog!,
  };
}

export async function saveAdminMenu(
  user: User,
  menu: DigitalMenu
): Promise<{ menu: DigitalMenu; priceChanges: PriceHistoryEntry[]; auditLog: AdminAuditLogEntry }> {
  const idToken = await user.getIdToken();
  const response = await fetch(`/api/admin/menus/${encodeURIComponent(menu.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(menu),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    menu?: DigitalMenu;
    priceChanges?: PriceHistoryEntry[];
    auditLog?: AdminAuditLogEntry;
    error?: string;
  };
  if (!response.ok || !payload.menu) {
    throw new Error(payload.error || 'Erro ao salvar cardápio no servidor.');
  }
  return {
    menu: payload.menu,
    priceChanges: Array.isArray(payload.priceChanges) ? payload.priceChanges : [],
    auditLog: payload.auditLog!,
  };
}

export async function deleteAdminMenu(user: User, menuId: string): Promise<void> {
  const idToken = await user.getIdToken();
  const response = await fetch(`/api/admin/menus/${encodeURIComponent(menuId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Erro ao excluir cardápio.');
  }
}

export async function fetchAdminOrders(
  user: User,
  filters: { restaurantId?: string; status?: string; date?: string } = {}
): Promise<RestaurantOrder[]> {
  const idToken = await user.getIdToken();
  const params = new URLSearchParams();
  if (filters.restaurantId) params.set('restaurantId', filters.restaurantId);
  if (filters.status) params.set('status', filters.status);
  if (filters.date) params.set('date', filters.date);
  const queryStr = params.toString();
  const response = await fetch(`/api/admin/orders${queryStr ? `?${queryStr}` : ''}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    orders?: RestaurantOrder[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao carregar pedidos do restaurante.');
  }
  return Array.isArray(payload.orders) ? payload.orders : [];
}

export async function updateAdminOrderStatus(
  user: User,
  orderId: string,
  status: RestaurantOrderStatus
): Promise<RestaurantOrder> {
  const idToken = await user.getIdToken();
  const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ status }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    order?: RestaurantOrder;
    error?: string;
  };
  if (!response.ok || !payload.order) {
    throw new Error(payload.error || 'Erro ao atualizar status do pedido.');
  }
  return payload.order;
}

