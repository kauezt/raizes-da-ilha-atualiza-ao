import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  ReactNode,
} from 'react';
import {
  AppData,
  DigitalMenu,
  SiteSettings,
  PackageItem,
  TourItem,
  StayItem,
  DishItem,
  GalleryItem,
  TestimonialItem,
  ExperienceCategoryId,
  ExperienceCategoryConfig,
  ExperienceCategoryItem,
  RestaurantProfile,
  PriceHistoryEntry,
  AdminAuditLogEntry,
} from '../types';
import { DEFAULT_DATA } from '../data/defaultData';
import { loadAppData, loadSyncFallback, saveAppData } from '../utils/storage';
import { createWhatsAppLink } from '../config/whatsapp';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  mergeExperienceCategories,
  reorderCategoryItemsList,
  upsertExperienceItemList,
} from '../utils/experienceCategories';
import {
  duplicateDigitalMenu,
  normalizeDigitalMenus,
  resolveActiveDigitalMenus,
  resolveDisplayDigitalMenu,
  setDefaultDigitalMenu as setDefaultMenuInList,
  upgradeStarterDigitalMenus,
} from '../utils/digitalMenu';
import { normalizeRestaurants } from '../utils/restaurantCatalog';
import { TOUR_TIDE_MANDATORY_NOTICE } from '../utils/questionnaire';
import { normalizeHeroCta2Settings } from '../utils/siteContent';
import {
  createAdminRestaurant,
  deleteAdminMenu,
  fetchAdminRestaurantsState,
  fetchPublicRestaurantsState,
  saveAdminMenu,
  updateAdminRestaurant,
} from '../utils/serverApi';
import {
  auth,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
} from '../lib/firebase';
import {
  checkIsAdminUser,
  deleteCatalogItemFromCloud,
  deleteDigitalMenuFromCloud,
  deleteExperienceItemFromCloud,
  fetchCloudAppData,
  isVerifiedBootstrappedAdmin,
  pushCatalogItemToCloud,
  pushCategoryToCloud,
  pushDigitalMenuToCloud,
  pushExperienceItemToCloud,
  pushRestaurantToCloud,
  pushSettingsToCloud,
  subscribeAuthenticatedAdminChanges,
  syncEntireAppDataToCloud,
  syncSignedInUserProfile,
} from '../lib/firestoreSync';
import { formatSaveErrorMessage } from '../utils/firestorePayload';

const EDIT_MODE_KEY = 'raizes_da_ilha_edit_mode';

export type CollectionName =
  | 'packages'
  | 'tours'
  | 'stays'
  | 'dishes'
  | 'gallery'
  | 'tests';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

function mergeWithDefaults(parsed?: Partial<AppData> | null): AppData {
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_DATA;
  }
  const mergedSettings = {
    ...DEFAULT_DATA.settings,
    ...(parsed.settings || {}),
    whatsappAutoRedirect:
      typeof parsed.settings?.whatsappAutoRedirect === 'boolean'
        ? parsed.settings.whatsappAutoRedirect
        : DEFAULT_DATA.settings.whatsappAutoRedirect,
  };

  // Upgrade unmodified legacy defaults to the new São Luís reference defaults
  if (mergedSettings.heroTitle === 'Viva a ilha. Sinta as raízes.') {
    mergedSettings.heroTitle = DEFAULT_DATA.settings.heroTitle;
  }
  if (
    mergedSettings.heroSub ===
    'Uma experiência completa entre natureza, sabores, hospedagem e o encanto das águas calmas do manguezal.'
  ) {
    mergedSettings.heroSub = DEFAULT_DATA.settings.heroSub;
  }
  if (
    !mergedSettings.heroImage ||
    mergedSettings.heroImage.includes('photo-1540541338287')
  ) {
    mergedSettings.heroImage = DEFAULT_DATA.settings.heroImage;
  }
  if (!mergedSettings.heroCta1Text || mergedSettings.heroCta1Text === 'Montar meu roteiro') {
    mergedSettings.heroCta1Text = DEFAULT_DATA.settings.heroCta1Text;
  }
  if (!mergedSettings.heroCta1Link || mergedSettings.heroCta1Link === '#pacotes') {
    mergedSettings.heroCta1Link = DEFAULT_DATA.settings.heroCta1Link;
  }
  const normalizedHeroCta2 = normalizeHeroCta2Settings(mergedSettings);
  mergedSettings.heroCta2Text = normalizedHeroCta2.heroCta2Text;
  mergedSettings.heroCta2Link = normalizedHeroCta2.heroCta2Link;
  if (
    mergedSettings.aboutTitle === 'Uma experiência que começa muito antes do embarque.'
  ) {
    mergedSettings.aboutTitle = DEFAULT_DATA.settings.aboutTitle;
  }
  if (
    mergedSettings.aboutText?.startsWith(
      'O Raízes da Ilha nasceu do amor pela nossa terra e pela rica biodiversidade dos manguezais.'
    )
  ) {
    mergedSettings.aboutText = DEFAULT_DATA.settings.aboutText;
  }
  if (
    !mergedSettings.aboutImage ||
    mergedSettings.aboutImage.includes('photo-1507525428034')
  ) {
    mergedSettings.aboutImage = DEFAULT_DATA.settings.aboutImage;
  }
  if (
    !mergedSettings.tourImage ||
    mergedSettings.tourImage.includes('photo-1507525428034')
  ) {
    mergedSettings.tourImage = DEFAULT_DATA.settings.tourImage;
  }
  if (!mergedSettings.tiktok) {
    mergedSettings.tiktok = DEFAULT_DATA.settings.tiktok;
  }
  if (!mergedSettings.youtube) {
    mergedSettings.youtube = DEFAULT_DATA.settings.youtube;
  }
  if (
    !mergedSettings.address ||
    mergedSettings.address.includes('Polo Ecoturístico dos Manguezais') ||
    mergedSettings.address === 'São Luís — Maranhão, Brasil'
  ) {
    mergedSettings.address = DEFAULT_DATA.settings.address;
  }
  if (mergedSettings.heroBadge === 'Raízes da Ilha • São Luís – MA') {
    mergedSettings.heroBadge = DEFAULT_DATA.settings.heroBadge;
  }
  if (
    mergedSettings.heroSub ===
    'Descubra São Luís de um jeito único, conectando história, cultura e natureza.'
  ) {
    mergedSettings.heroSub = DEFAULT_DATA.settings.heroSub;
  }
  if (
    mergedSettings.aboutText?.startsWith(
      'A Raízes da Ilha nasceu para valorizar o que há de mais autêntico em São Luís:'
    )
  ) {
    mergedSettings.aboutText = DEFAULT_DATA.settings.aboutText;
  }
  if (
    mergedSettings.gallerySub ===
    'Casarões coloniais, pôr do sol na orla, sabores da terra e as belezas naturais de São Luís e da Raposa.'
  ) {
    mergedSettings.gallerySub = DEFAULT_DATA.settings.gallerySub;
  }
  if (
    mergedSettings.footerText ===
    'Descubra São Luís e a ilha de um jeito único, conectando história, cultura e natureza.'
  ) {
    mergedSettings.footerText = DEFAULT_DATA.settings.footerText;
  }
  if (mergedSettings.footerSub === 'São Luís — Maranhão, Brasil') {
    mergedSettings.footerSub = DEFAULT_DATA.settings.footerSub;
  }
  if (
    mergedSettings.qStayDurationHelp ===
    'Detalharemos disponibilidade e valores certinhos com você quando encaminharmos para o WhatsApp.'
  ) {
    mergedSettings.qStayDurationHelp = DEFAULT_DATA.settings.qStayDurationHelp;
  }
  if (
    mergedSettings.qStep4InfoNote ===
    'Não exibimos preços fixos aqui porque cada roteiro varia conforme maré, época do ano e composição do grupo. Nossa equipe enviará a proposta detalhada no WhatsApp.'
  ) {
    mergedSettings.qStep4InfoNote = DEFAULT_DATA.settings.qStep4InfoNote;
  }

  if (
    !mergedSettings.qTourTideNotice ||
    mergedSettings.qTourTideNotice.startsWith('HORÁRIO E DIA SUJEITO A MUDANÇAS.')
  ) {
    mergedSettings.qTourTideNotice = TOUR_TIDE_MANDATORY_NOTICE;
  }

  const normalizedExperienceCategories = mergeExperienceCategories(
    DEFAULT_DATA.experienceCategories || [],
    parsed.experienceCategories
  ).map((cat) =>
    cat.id === 'roteiros' &&
    cat.modalSubtitle === 'Passeios guiados por São Luís, igarapés e bancos de areia da ilha.'
      ? {
          ...cat,
          modalSubtitle: 'Passeios guiados pela Raposa, igarapés e bancos de areia da ilha.',
        }
      : cat
  );

  return {
    settings: mergedSettings,
    packages: Array.isArray(parsed.packages) ? parsed.packages : DEFAULT_DATA.packages,
    tours: Array.isArray(parsed.tours) ? parsed.tours : DEFAULT_DATA.tours,
    stays: Array.isArray(parsed.stays) ? parsed.stays : DEFAULT_DATA.stays,
    dishes: Array.isArray(parsed.dishes) ? parsed.dishes : DEFAULT_DATA.dishes,
    gallery: Array.isArray(parsed.gallery) ? parsed.gallery : DEFAULT_DATA.gallery,
    tests: Array.isArray(parsed.tests) ? parsed.tests : DEFAULT_DATA.tests,
    experienceCategories: normalizedExperienceCategories,
    experienceItems: Array.isArray(parsed.experienceItems)
      ? parsed.experienceItems
      : DEFAULT_DATA.experienceItems,
    digitalMenus: upgradeStarterDigitalMenus(normalizeDigitalMenus(parsed.digitalMenus)),
    restaurants: normalizeRestaurants(parsed.restaurants),
  };
}

interface AppContextType {
  data: AppData;
  settings: SiteSettings;
  packages: PackageItem[];
  tours: TourItem[];
  stays: StayItem[];
  dishes: DishItem[];
  gallery: GalleryItem[];
  tests: TestimonialItem[];
  experienceCategories: ExperienceCategoryConfig[];
  experienceItems: ExperienceCategoryItem[];
  digitalMenus: DigitalMenu[];
  activeDigitalMenus: DigitalMenu[];
  defaultDigitalMenu: DigitalMenu | null;
  restaurants: RestaurantProfile[];
  activeRestaurants: RestaurantProfile[];
  defaultRestaurant: RestaurantProfile | null;
  restaurantPriceHistory: PriceHistoryEntry[];
  restaurantAuditLogs: AdminAuditLogEntry[];
  isRestaurantAdmin: boolean;
  saveRestaurantProfile: (
    restaurantId: string,
    patch: Partial<RestaurantProfile>
  ) => Promise<boolean>;
  createRestaurantProfile: (data: Partial<RestaurantProfile>) => Promise<RestaurantProfile | null>;
  refreshRestaurantsFromServer: () => Promise<void>;
  activePackages: PackageItem[];
  activeTours: TourItem[];
  activeStays: StayItem[];
  activeDishes: DishItem[];
  activeGallery: GalleryItem[];
  activeTests: TestimonialItem[];
  isHydrated: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  getLastSaveError: () => string | null;
  lastSavedAt: number | null;
  updateSettings: (newSettings: Partial<SiteSettings>) => Promise<boolean>;
  updateExperienceCategory: (category: ExperienceCategoryConfig) => Promise<boolean>;
  saveExperienceItem: (
    item: Partial<ExperienceCategoryItem> & { categoryId: ExperienceCategoryId }
  ) => Promise<boolean>;
  deleteExperienceItem: (id: string) => Promise<boolean>;
  toggleExperienceItemActive: (id: string) => Promise<boolean>;
  reorderExperienceItem: (
    categoryId: ExperienceCategoryId,
    id: string,
    direction: 'up' | 'down'
  ) => Promise<boolean>;
  saveDigitalMenu: (menu: DigitalMenu) => Promise<boolean>;
  deleteDigitalMenu: (menuId: string) => Promise<boolean>;
  duplicateDigitalMenuById: (menuId: string) => Promise<DigitalMenu | null>;
  setDefaultDigitalMenuById: (menuId: string) => Promise<boolean>;
  toggleDigitalMenuActive: (menuId: string) => Promise<boolean>;
  saveItem: (collection: CollectionName, item: any) => Promise<boolean>;
  deleteItem: (collection: CollectionName, id: string) => Promise<boolean>;
  toggleItemActive: (collection: CollectionName, id: string) => Promise<boolean>;
  reorderItem: (
    collection: CollectionName,
    id: string,
    direction: 'up' | 'down'
  ) => Promise<boolean>;
  seedDemo: (collection?: CollectionName) => Promise<boolean>;
  resetAll: () => Promise<boolean>;
  formatCurrency: (n: number | string | undefined) => string;
  getWhatsAppUrl: (message?: string) => string;
  isAdminOpen: boolean;
  setIsAdminOpen: (open: boolean) => void;
  adminInitialTab: string;
  adminInitialCategory: ExperienceCategoryId | null;
  adminInitialEditItem: any | null;
  clearAdminInitialEditItem: () => void;
  openAdminTo: (tab: string, item?: any, categoryId?: ExperienceCategoryId) => void;
  editMode: boolean;
  setEditMode: (enabled: boolean) => void;
  lightboxIndex: number | null;
  setLightboxIndex: (index: number | null) => void;
  exportBackupData: () => void;
  importBackupData: (jsonStr: string) => Promise<boolean>;
  firebaseUser: User | null;
  isAuthReady: boolean;
  isCloudAdmin: boolean;
  isCloudSyncing: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutGoogle: () => Promise<void>;
  syncAllToCloud: () => Promise<boolean>;
  hasMobileCartBar: boolean;
  setHasMobileCartBar: (visible: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(() => {
    const syncFallback = loadSyncFallback();
    return mergeWithDefaults(syncFallback);
  });

  const dataRef = useRef<AppData>(data);
  const hasLocalMutationRef = useRef<boolean>(false);
  const saveQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));

  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveErrorRef = useRef<string | null>(null);
  const setSaveErrorState = useCallback((msg: string | null) => {
    saveErrorRef.current = msg;
    setSaveError(msg);
  }, []);
  const getLastSaveError = useCallback(() => saveErrorRef.current, []);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isCloudAdmin, setIsCloudAdmin] = useState<boolean>(false);
  const [isRestaurantAdmin, setIsRestaurantAdmin] = useState<boolean>(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);
  const [restaurantPriceHistory, setRestaurantPriceHistory] = useState<PriceHistoryEntry[]>([]);
  const [restaurantAuditLogs, setRestaurantAuditLogs] = useState<AdminAuditLogEntry[]>([]);

  const firebaseUserRef = useRef<User | null>(null);
  const isCloudAdminRef = useRef<boolean>(false);
  const isRestaurantAdminRef = useRef<boolean>(false);

  const [isAdminOpen, setIsAdminOpenState] = useState<boolean>(() => {
    return window.location.hash === '#admin';
  });

  const [adminInitialTab, setAdminInitialTab] = useState<string>('settings');
  const [adminInitialCategory, setAdminInitialCategory] = useState<ExperienceCategoryId | null>(null);
  const [adminInitialEditItem, setAdminInitialEditItem] = useState<any | null>(null);

  const [editMode, setEditModeState] = useState<boolean>(() => {
    const saved = localStorage.getItem(EDIT_MODE_KEY);
    return saved !== null ? saved === 'true' : false;
  });

  const setEditMode = (enabled: boolean) => {
    const safeEnabled = enabled && isCloudAdminRef.current;
    setEditModeState(safeEnabled);
    try {
      localStorage.setItem(EDIT_MODE_KEY, String(safeEnabled));
    } catch {
      // Ignore
    }
  };

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [hasMobileCartBar, setHasMobileCartBar] = useState<boolean>(false);

  const applyCloudSnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof fetchCloudAppData>>) => {
      const hasCloudData =
        snapshot.settings !== null ||
        snapshot.experienceCategories.length > 0 ||
        snapshot.experienceItems.length > 0 ||
        snapshot.digitalMenus.length > 0 ||
        Object.keys(snapshot.catalogByCollection).length > 0;

      if (!hasCloudData) return;

      const current = dataRef.current;
      const merged = mergeWithDefaults({
        ...current,
        settings: snapshot.settings
          ? { ...current.settings, ...snapshot.settings }
          : current.settings,
        experienceCategories:
          snapshot.experienceCategories.length > 0
            ? snapshot.experienceCategories
            : current.experienceCategories,
        experienceItems:
          snapshot.experienceItems.length > 0
            ? snapshot.experienceItems
            : current.experienceItems,
        digitalMenus:
          snapshot.digitalMenus.length > 0
            ? snapshot.digitalMenus
            : current.digitalMenus,
        restaurants:
          snapshot.restaurants && snapshot.restaurants.length > 0
            ? snapshot.restaurants
            : current.restaurants,
        packages: snapshot.catalogByCollection.packages?.length
          ? snapshot.catalogByCollection.packages
          : current.packages,
        tours: snapshot.catalogByCollection.tours?.length
          ? snapshot.catalogByCollection.tours
          : current.tours,
        stays: snapshot.catalogByCollection.stays?.length
          ? snapshot.catalogByCollection.stays
          : current.stays,
        dishes: snapshot.catalogByCollection.dishes?.length
          ? snapshot.catalogByCollection.dishes
          : current.dishes,
        gallery: snapshot.catalogByCollection.gallery?.length
          ? snapshot.catalogByCollection.gallery
          : current.gallery,
        tests: snapshot.catalogByCollection.tests?.length
          ? snapshot.catalogByCollection.tests
          : current.tests,
      });
      dataRef.current = merged;
      setData(merged);
      void saveAppData(merged);
    },
    []
  );

  const refreshRestaurantsFromServer = useCallback(async () => {
    try {
      const activeUser = firebaseUserRef.current;
      if (activeUser && (isCloudAdminRef.current || isRestaurantAdminRef.current)) {
        const adminState = await fetchAdminRestaurantsState(activeUser);
        setRestaurantPriceHistory(adminState.priceHistory);
        setRestaurantAuditLogs(adminState.auditLogs);
        if (adminState.restaurants.length > 0 || adminState.menus.length > 0) {
          const merged = mergeWithDefaults({
            ...dataRef.current,
            restaurants: adminState.restaurants.length > 0 ? adminState.restaurants : dataRef.current.restaurants,
            digitalMenus: adminState.menus.length > 0 ? adminState.menus : dataRef.current.digitalMenus,
          });
          dataRef.current = merged;
          setData(merged);
          void saveAppData(merged);
          return;
        }
      }
      const pubState = await fetchPublicRestaurantsState();
      if (pubState.restaurants.length > 0 || pubState.menus.length > 0) {
        const merged = mergeWithDefaults({
          ...dataRef.current,
          restaurants: pubState.restaurants.length > 0 ? pubState.restaurants : dataRef.current.restaurants,
          digitalMenus: pubState.menus.length > 0 ? pubState.menus : dataRef.current.digitalMenus,
        });
        dataRef.current = merged;
        setData(merged);
        void saveAppData(merged);
      }
    } catch {
      // Fallback safely to existing local/cloud state
    }
  }, []);

  // Hydrate full data from IndexedDB, Express Server & Firestore on startup
  useEffect(() => {
    let cancelled = false;
    void testConnection();

    loadAppData()
      .then((loaded) => {
        if (cancelled) return;
        if (loaded && !hasLocalMutationRef.current) {
          const merged = mergeWithDefaults(loaded);
          dataRef.current = merged;
          setData(merged);
        }
      })
      .catch((err) => {
        console.warn('Error hydrating saved data:', err);
      })
      .finally(async () => {
        if (!cancelled) {
          setIsHydrated(true);
        }
        try {
          const cloudSnapshot = await fetchCloudAppData(false);
          if (!cancelled && !hasLocalMutationRef.current) {
            applyCloudSnapshot(cloudSnapshot);
          }
        } catch (err) {
          console.warn('Initial cloud fetch skipped:', err);
        }
        if (!cancelled && !hasLocalMutationRef.current) {
          await refreshRestaurantsFromServer();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyCloudSnapshot, refreshRestaurantsFromServer]);

  // Monitor Firebase Auth state and attach onSnapshot only after auth is ready & authenticated
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      firebaseUserRef.current = user;
      setFirebaseUser(user);
      setIsAuthReady(true);

      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (user) {
        const isOwner = isVerifiedBootstrappedAdmin(user);
        if (!isOwner) {
          isCloudAdminRef.current = false;
          isRestaurantAdminRef.current = false;
          setIsCloudAdmin(false);
          setIsRestaurantAdmin(false);
          setRestaurantPriceHistory([]);
          setRestaurantAuditLogs([]);
          setEditModeState(false);
          void signOutFirebase().catch(() => undefined);
          return;
        }

        try {
          await syncSignedInUserProfile(user);
        } catch (err) {
          console.warn('Profile sync failed:', err);
        }

        const adminFlag = await checkIsAdminUser(user).catch(() => false);
        isCloudAdminRef.current = adminFlag;
        isRestaurantAdminRef.current = adminFlag;
        setIsCloudAdmin(adminFlag);
        setIsRestaurantAdmin(adminFlag);
        if (!adminFlag) {
          setEditModeState(false);
        } else {
          try {
            const savedPref = localStorage.getItem(EDIT_MODE_KEY);
            setEditModeState(savedPref === 'true');
          } catch {
            setEditModeState(false);
          }
        }

        try {
          const cloudSnapshot = await fetchCloudAppData(adminFlag);
          if (!hasLocalMutationRef.current) {
            applyCloudSnapshot(cloudSnapshot);
          }
        } catch (err) {
          console.warn('Authenticated cloud refresh failed:', err);
        }

        // Load multi-restaurant admin authority on Express server for verified owner
        if (adminFlag) {
          try {
            const adminRestState = await fetchAdminRestaurantsState(user);
            setRestaurantPriceHistory(adminRestState.priceHistory);
            setRestaurantAuditLogs(adminRestState.auditLogs);
            if (!hasLocalMutationRef.current && (adminRestState.restaurants.length > 0 || adminRestState.menus.length > 0)) {
              const merged = mergeWithDefaults({
                ...dataRef.current,
                restaurants: adminRestState.restaurants.length > 0 ? adminRestState.restaurants : dataRef.current.restaurants,
                digitalMenus: adminRestState.menus.length > 0 ? adminRestState.menus : dataRef.current.digitalMenus,
              });
              dataRef.current = merged;
              setData(merged);
              void saveAppData(merged);
            }
          } catch {
            setRestaurantPriceHistory([]);
            setRestaurantAuditLogs([]);
          }

          unsubscribeSnapshot = subscribeAuthenticatedAdminChanges(user, (cloudSettings) => {
            const merged = mergeWithDefaults({
              ...dataRef.current,
              settings: { ...dataRef.current.settings, ...cloudSettings },
            });
            dataRef.current = merged;
            setData(merged);
            void saveAppData(merged);
          });
        }
      } else {
        isCloudAdminRef.current = false;
        isRestaurantAdminRef.current = false;
        setIsCloudAdmin(false);
        setIsRestaurantAdmin(false);
        setRestaurantPriceHistory([]);
        setRestaurantAuditLogs([]);
        setEditModeState(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
      }
    };
  }, [applyCloudSnapshot]);

  // Sync admin open with URL hash
  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminOpenState(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const ensureAdminAccess = useCallback((allowRestaurantAdmin = false): boolean => {
    if (
      !firebaseUserRef.current ||
      (!isCloudAdminRef.current && !(allowRestaurantAdmin && isRestaurantAdminRef.current))
    ) {
      setSaveStatus('error');
      setSaveErrorState('Acesso restrito: faça login como administrador autorizado para alterar o site.');
      return false;
    }
    return true;
  }, [setSaveErrorState]);

  const persistNextData = useCallback(
    (computeNext: (prev: AppData) => AppData, allowRestaurantAdmin = false): Promise<boolean> => {
      if (!ensureAdminAccess(allowRestaurantAdmin)) {
        return Promise.resolve(false);
      }
      hasLocalMutationRef.current = true;
      const nextData = computeNext(dataRef.current);
      dataRef.current = nextData;
      setData(nextData);
      setSaveStatus('saving');
      setSaveErrorState(null);

      const runSave = saveQueueRef.current.then(async () => {
        const result = await saveAppData(dataRef.current);
        if (result.ok) {
          setSaveStatus('saved');
          setSaveErrorState(null);
          setLastSavedAt(Date.now());
          return true;
        } else {
          setSaveStatus('error');
          setSaveErrorState(formatSaveErrorMessage(result.error || 'Não foi possível salvar as alterações.'));
          return false;
        }
      });

      saveQueueRef.current = runSave.catch(() => false);
      return runSave;
    },
    [ensureAdminAccess, setSaveErrorState]
  );

  const setIsAdminOpen = (open: boolean) => {
    setIsAdminOpenState(open);
    if (open) {
      if (window.location.hash !== '#admin') {
        window.location.hash = '#admin';
      }
    } else {
      if (window.location.hash === '#admin') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      setAdminInitialEditItem(null);
    }
  };

  const clearAdminInitialEditItem = useCallback(() => {
    setAdminInitialEditItem(null);
  }, []);

  const openAdminTo = (tab: string, item?: any, categoryId?: ExperienceCategoryId) => {
    setAdminInitialTab(tab);
    setAdminInitialEditItem(item || null);
    setAdminInitialCategory(categoryId || null);
    setIsAdminOpen(true);
  };

  const runCloudMutation = useCallback(async (task: (user: User) => Promise<void>): Promise<boolean> => {
    const activeUser = firebaseUserRef.current;
    if (!activeUser || !isCloudAdminRef.current) return false;
    setIsCloudSyncing(true);
    try {
      await task(activeUser);
      setSaveStatus('saved');
      setSaveErrorState(null);
      setLastSavedAt(Date.now());
      return true;
    } catch (err) {
      const msg = formatSaveErrorMessage(err);
      console.error('Cloud sync error:', err);
      setSaveStatus('error');
      setSaveErrorState(msg);
      return false;
    } finally {
      setIsCloudSyncing(false);
    }
  }, [setSaveErrorState]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSaveErrorState(null);
    try {
      const user = await signInWithGooglePopup();
      if (!isVerifiedBootstrappedAdmin(user)) {
        await signOutFirebase().catch(() => undefined);
        setSaveErrorState('Acesso negado: somente o e-mail autorizado do proprietário pode acessar.');
        return null;
      }
      return user;
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      setSaveErrorState('Não foi possível concluir o login com Google.');
      return null;
    }
  }, [setSaveErrorState]);

  const signOutGoogle = useCallback(async (): Promise<void> => {
    await signOutFirebase();
  }, []);

  const syncAllToCloud = useCallback(async (): Promise<boolean> => {
    const activeUser = firebaseUserRef.current;
    if (!activeUser || !isCloudAdminRef.current) {
      setSaveStatus('error');
      setSaveErrorState('Faça login como administrador autorizado para salvar tudo na nuvem.');
      return false;
    }
    setIsCloudSyncing(true);
    setSaveStatus('saving');
    setSaveErrorState(null);
    try {
      await saveAppData(dataRef.current);
      await syncEntireAppDataToCloud(activeUser, dataRef.current);
      setSaveStatus('saved');
      setSaveErrorState(null);
      setLastSavedAt(Date.now());
      return true;
    } catch (err) {
      const msg = formatSaveErrorMessage(err);
      console.error('Full cloud sync failed:', err);
      setSaveStatus('error');
      setSaveErrorState(msg);
      return false;
    } finally {
      setIsCloudSyncing(false);
    }
  }, [setSaveErrorState]);

  const updateSettings = useCallback(
    async (newSettings: Partial<SiteSettings>): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...newSettings },
      }));
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation((u) => pushSettingsToCloud(u, dataRef.current.settings));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const updateExperienceCategory = useCallback(
    async (category: ExperienceCategoryConfig): Promise<boolean> => {
      const ok = await persistNextData((prev) => {
        const current = prev.experienceCategories || DEFAULT_DATA.experienceCategories || [];
        const exists = current.some((c) => c.id === category.id);
        const nextCategories = exists
          ? current.map((c) => (c.id === category.id ? { ...c, ...category } : c))
          : [...current, category];
        return {
          ...prev,
          experienceCategories: nextCategories,
        };
      });
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation((u) => pushCategoryToCloud(u, category));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const saveExperienceItem = useCallback(
    async (
      item: Partial<ExperienceCategoryItem> & { categoryId: ExperienceCategoryId }
    ): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        experienceItems: upsertExperienceItemList(prev.experienceItems || [], item),
      }));
      if (!ok) return false;
      const savedList = dataRef.current.experienceItems || [];
      const target = item._id
        ? savedList.find((x) => x._id === item._id)
        : savedList[savedList.length - 1];
      if (target && isCloudAdminRef.current) {
        return runCloudMutation(async (u) => {
          const cat = (dataRef.current.experienceCategories || []).find(
            (c) => c.id === target.categoryId
          );
          if (cat) await pushCategoryToCloud(u, cat);
          await pushExperienceItemToCloud(u, target);
        });
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const deleteExperienceItem = useCallback(
    async (id: string): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        experienceItems: (prev.experienceItems || []).filter((item) => item._id !== id),
      }));
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation(() => deleteExperienceItemFromCloud(id));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const toggleExperienceItemActive = useCallback(
    async (id: string): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        experienceItems: (prev.experienceItems || []).map((item) =>
          item._id === id ? { ...item, ativo: !item.ativo } : item
        ),
      }));
      if (!ok) return false;
      const target = (dataRef.current.experienceItems || []).find((x) => x._id === id);
      if (target && isCloudAdminRef.current) {
        return runCloudMutation((u) => pushExperienceItemToCloud(u, target));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const reorderExperienceItem = useCallback(
    async (
      categoryId: ExperienceCategoryId,
      id: string,
      direction: 'up' | 'down'
    ): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        experienceItems: reorderCategoryItemsList(
          prev.experienceItems || [],
          categoryId,
          id,
          direction
        ),
      }));
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation(async (u) => {
          const catItems = (dataRef.current.experienceItems || []).filter(
            (x) => x.categoryId === categoryId
          );
          for (const entry of catItems) {
            await pushExperienceItemToCloud(u, entry);
          }
        });
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const saveDigitalMenu = useCallback(
    async (menu: DigitalMenu): Promise<boolean> => {
      const normalized = normalizeDigitalMenus([menu])[0];
      const ok = await persistNextData((prev) => {
        const current = normalizeDigitalMenus(prev.digitalMenus);
        const exists = current.some((m) => m.id === normalized.id);
        let nextMenus = exists
          ? current.map((m) => (m.id === normalized.id ? normalized : m))
          : [...current, normalized];

        if (normalized.isDefault) {
          nextMenus = setDefaultMenuInList(nextMenus, normalized.id);
        }
        return {
          ...prev,
          digitalMenus: nextMenus,
        };
      }, true);

      if (!ok) return false;

      const activeUser = firebaseUserRef.current;
      let serverSynced = false;
      if (activeUser) {
        try {
          const res = await saveAdminMenu(activeUser, normalized);
          serverSynced = true;
          if (res.priceChanges.length > 0) {
            setRestaurantPriceHistory((prev) => [...res.priceChanges, ...prev].slice(0, 200));
          }
          if (res.auditLog) {
            setRestaurantAuditLogs((prev) => [res.auditLog, ...prev].slice(0, 200));
          }
        } catch (err) {
          console.warn('Server menu sync warning:', err);
          if (!isCloudAdminRef.current) {
            setSaveStatus('error');
            setSaveErrorState(formatSaveErrorMessage(err));
            return false;
          }
        }
      }
      if (isCloudAdminRef.current) {
        return runCloudMutation(async (u) => {
          const list = dataRef.current.digitalMenus || [];
          if (normalized.isDefault) {
            for (const m of list) {
              await pushDigitalMenuToCloud(u, m);
            }
          } else {
            const target = list.find((m) => m.id === normalized.id);
            if (target) await pushDigitalMenuToCloud(u, target);
          }
        });
      }
      return serverSynced || ok;
    },
    [persistNextData, runCloudMutation, setSaveErrorState]
  );

  const deleteDigitalMenu = useCallback(
    async (menuId: string): Promise<boolean> => {
      const ok = await persistNextData((prev) => {
        const remaining = (prev.digitalMenus || []).filter((m) => m.id !== menuId);
        if (remaining.length > 0 && !remaining.some((m) => m.isDefault)) {
          remaining[0] = { ...remaining[0], isDefault: true, active: true };
        }
        return {
          ...prev,
          digitalMenus: remaining,
        };
      }, true);

      if (!ok) return false;

      const activeUser = firebaseUserRef.current;
      if (activeUser) {
        try {
          await deleteAdminMenu(activeUser, menuId);
        } catch (err) {
          console.warn('Server delete menu warning:', err);
        }
      }
      if (isCloudAdminRef.current) {
        return runCloudMutation(async (u) => {
          await deleteDigitalMenuFromCloud(menuId);
          const list = dataRef.current.digitalMenus || [];
          for (const m of list) {
            await pushDigitalMenuToCloud(u, m);
          }
        });
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const duplicateDigitalMenuById = useCallback(
    async (menuId: string): Promise<DigitalMenu | null> => {
      const current = normalizeDigitalMenus(dataRef.current.digitalMenus);
      const source = current.find((m) => m.id === menuId);
      if (!source) return null;
      const copy = duplicateDigitalMenu(source, current);
      const ok = await persistNextData(
        (prev) => ({
          ...prev,
          digitalMenus: [...normalizeDigitalMenus(prev.digitalMenus), copy],
        }),
        true
      );
      if (!ok) return null;

      const activeUser = firebaseUserRef.current;
      if (activeUser) {
        void saveAdminMenu(activeUser, copy).catch(() => undefined);
      }
      if (isCloudAdminRef.current) {
        const cloudOk = await runCloudMutation((u) => pushDigitalMenuToCloud(u, copy));
        if (!cloudOk) return null;
      }
      return copy;
    },
    [persistNextData, runCloudMutation]
  );

  const setDefaultDigitalMenuById = useCallback(
    async (menuId: string): Promise<boolean> => {
      const ok = await persistNextData(
        (prev) => ({
          ...prev,
          digitalMenus: setDefaultMenuInList(normalizeDigitalMenus(prev.digitalMenus), menuId),
        }),
        true
      );
      if (!ok) return false;

      const activeUser = firebaseUserRef.current;
      const target = (dataRef.current.digitalMenus || []).find((m) => m.id === menuId);
      if (activeUser && target) {
        void saveAdminMenu(activeUser, target).catch(() => undefined);
      }
      if (isCloudAdminRef.current) {
        return runCloudMutation(async (u) => {
          for (const m of dataRef.current.digitalMenus || []) {
            await pushDigitalMenuToCloud(u, m);
          }
        });
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const toggleDigitalMenuActive = useCallback(
    async (menuId: string): Promise<boolean> => {
      const ok = await persistNextData(
        (prev) => ({
          ...prev,
          digitalMenus: normalizeDigitalMenus(prev.digitalMenus).map((m) =>
            m.id === menuId ? { ...m, active: !m.active } : m
          ),
        }),
        true
      );
      if (!ok) return false;

      const activeUser = firebaseUserRef.current;
      const target = (dataRef.current.digitalMenus || []).find((m) => m.id === menuId);
      if (activeUser && target) {
        void saveAdminMenu(activeUser, target).catch(() => undefined);
      }
      if (isCloudAdminRef.current && target) {
        return runCloudMutation((u) => pushDigitalMenuToCloud(u, target));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const saveRestaurantProfile = useCallback(
    async (restaurantId: string, patch: Partial<RestaurantProfile>): Promise<boolean> => {
      const activeUser = firebaseUserRef.current;
      if (!ensureAdminAccess(true) || !activeUser) return false;
      try {
        const res = await updateAdminRestaurant(activeUser, restaurantId, patch);
        const savedRest = res.restaurant;
        await persistNextData((prev) => {
          const current = normalizeRestaurants(prev.restaurants);
          const nextRestaurants = current.some((r) => r.id === savedRest.id)
            ? current.map((r) =>
                r.id === savedRest.id
                  ? savedRest
                  : savedRest.isDefault
                  ? { ...r, isDefault: false }
                  : r
              )
            : [...current, savedRest];
          return { ...prev, restaurants: nextRestaurants };
        }, true);
        if (res.auditLog) {
          setRestaurantAuditLogs((prev) => [res.auditLog, ...prev].slice(0, 200));
        }
        if (isCloudAdminRef.current) {
          return runCloudMutation((u) => pushRestaurantToCloud(u, savedRest));
        }
        return true;
      } catch (err) {
        if (isCloudAdminRef.current) {
          const existingRest = normalizeRestaurants(dataRef.current.restaurants).find(
            (r) => r.id === restaurantId
          );
          if (existingRest) {
            const mergedRest = normalizeRestaurants([{ ...existingRest, ...patch, id: restaurantId }])[0];
            await persistNextData((prev) => ({
              ...prev,
              restaurants: normalizeRestaurants(prev.restaurants).map((r) =>
                r.id === restaurantId ? mergedRest : r
              ),
            }), true);
            return runCloudMutation((u) => pushRestaurantToCloud(u, mergedRest));
          }
        }
        setSaveStatus('error');
        setSaveErrorState(formatSaveErrorMessage(err));
        return false;
      }
    },
    [ensureAdminAccess, persistNextData, runCloudMutation, setSaveErrorState]
  );

  const createRestaurantProfile = useCallback(
    async (payload: Partial<RestaurantProfile>): Promise<RestaurantProfile | null> => {
      const activeUser = firebaseUserRef.current;
      if (!ensureAdminAccess(false) || !activeUser) return null;
      try {
        const res = await createAdminRestaurant(activeUser, payload);
        await persistNextData((prev) => {
          const currentRest = normalizeRestaurants(prev.restaurants).map((r) =>
            res.restaurant.isDefault ? { ...r, isDefault: false } : r
          );
          const currentMenus = normalizeDigitalMenus(prev.digitalMenus);
          return {
            ...prev,
            restaurants: [...currentRest, res.restaurant],
            digitalMenus: [...currentMenus, res.menu],
          };
        }, false);
        if (res.auditLog) {
          setRestaurantAuditLogs((prev) => [res.auditLog, ...prev].slice(0, 200));
        }
        if (isCloudAdminRef.current) {
          const cloudOk = await runCloudMutation(async (u) => {
            await pushRestaurantToCloud(u, res.restaurant);
            await pushDigitalMenuToCloud(u, res.menu);
          });
          if (!cloudOk) return null;
        }
        return res.restaurant;
      } catch (err) {
        setSaveStatus('error');
        setSaveErrorState(formatSaveErrorMessage(err));
        return null;
      }
    },
    [ensureAdminAccess, persistNextData, runCloudMutation, setSaveErrorState]
  );

  const saveItem = useCallback(
    async (collection: CollectionName, item: any): Promise<boolean> => {
      let resolvedId = item._id || '';
      const ok = await persistNextData((prev) => {
        const list = [...(prev[collection] as any[])];
        const savedId =
          item._id ||
          'item-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        resolvedId = savedId;

        if (item._id) {
          const idx = list.findIndex((x) => x._id === item._id);
          if (idx !== -1) {
            list[idx] = { ...list[idx], ...item, _id: savedId };
          } else {
            list.push({ ...item, _id: savedId });
          }
        } else {
          const newItem = {
            ...item,
            _id: savedId,
            ordem: item.ordem !== undefined && item.ordem !== '' ? Number(item.ordem) : list.length + 1,
            ativo: item.ativo ?? true,
          };
          list.push(newItem);
        }

        // If gallery item set as principal, unmark other gallery items
        if (collection === 'gallery' && item.principal) {
          return {
            ...prev,
            gallery: list.map((g) =>
              g._id === savedId ? { ...g, principal: true } : { ...g, principal: false }
            ),
          };
        }

        return {
          ...prev,
          [collection]: list,
        };
      });
      if (!ok) return false;
      if (resolvedId && isCloudAdminRef.current) {
        const savedTarget = ((dataRef.current[collection] as any[]) || []).find(
          (x) => x._id === resolvedId
        );
        if (savedTarget) {
          return runCloudMutation((u) => pushCatalogItemToCloud(u, collection, savedTarget));
        }
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const deleteItem = useCallback(
    async (collection: CollectionName, id: string): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        [collection]: (prev[collection] as any[]).filter((x) => x._id !== id),
      }));
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation(() => deleteCatalogItemFromCloud(id));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const toggleItemActive = useCallback(
    async (collection: CollectionName, id: string): Promise<boolean> => {
      const ok = await persistNextData((prev) => ({
        ...prev,
        [collection]: (prev[collection] as any[]).map((x) =>
          x._id === id ? { ...x, ativo: !x.ativo } : x
        ),
      }));
      if (!ok) return false;
      const target = ((dataRef.current[collection] as any[]) || []).find((x) => x._id === id);
      if (target && isCloudAdminRef.current) {
        return runCloudMutation((u) => pushCatalogItemToCloud(u, collection, target));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const reorderItem = useCallback(
    async (
      collection: CollectionName,
      id: string,
      direction: 'up' | 'down'
    ): Promise<boolean> => {
      const ok = await persistNextData((prev) => {
        const list = [...(prev[collection] as any[])]
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
          .map((item) => ({ ...item }));
        const idx = list.findIndex((x) => x._id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= list.length) return prev;

        const currentOrder = list[idx].ordem ?? idx + 1;
        const targetOrder = list[targetIdx].ordem ?? targetIdx + 1;
        list[idx].ordem = targetOrder;
        list[targetIdx].ordem = currentOrder;

        return {
          ...prev,
          [collection]: list,
        };
      });
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation(async (u) => {
          for (const entry of (dataRef.current[collection] as any[]) || []) {
            await pushCatalogItemToCloud(u, collection, entry);
          }
        });
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const seedDemo = useCallback(
    async (collection?: CollectionName): Promise<boolean> => {
      const ok = await persistNextData((prev) => {
        if (collection) {
          return {
            ...prev,
            [collection]: DEFAULT_DATA[collection],
          };
        }
        return DEFAULT_DATA;
      });
      if (!ok) return false;
      if (isCloudAdminRef.current) {
        return runCloudMutation((u) => syncEntireAppDataToCloud(u, dataRef.current));
      }
      return true;
    },
    [persistNextData, runCloudMutation]
  );

  const resetAll = useCallback(async (): Promise<boolean> => {
    const ok = await persistNextData(() => DEFAULT_DATA);
    if (!ok) return false;
    if (isCloudAdminRef.current) {
      return runCloudMutation((u) => syncEntireAppDataToCloud(u, dataRef.current));
    }
    return true;
  }, [persistNextData, runCloudMutation]);

  const formatCurrency = (n: number | string | undefined): string => {
    if (n === '' || n === undefined || n === null) return '';
    const num = Number(n);
    if (isNaN(num)) return String(n);
    return (
      'R$ ' +
      num.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  };

  const getWhatsAppUrl = (message?: string): string => {
    const defaultMsg =
      message ||
      data.settings.whatsappDefaultMsg ||
      'Olá! Gostaria de mais informações sobre o Raízes da Ilha.';
    return createWhatsAppLink(defaultMsg, data.settings.whatsapp);
  };

  const exportBackupData = () => {
    try {
      const blob = new Blob([JSON.stringify(dataRef.current, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', url);
      downloadAnchor.setAttribute(
        'download',
        `raizes-da-ilha-backup-${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      console.error('Export failed', e);
    }
  };

  const importBackupData = useCallback(
    async (jsonStr: string): Promise<boolean> => {
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed === 'object') {
          const merged = mergeWithDefaults(parsed);
          const ok = await persistNextData(() => merged);
          if (!ok) return false;
          if (isCloudAdminRef.current) {
            return runCloudMutation((u) => syncEntireAppDataToCloud(u, dataRef.current));
          }
          return true;
        }
      } catch (e) {
        console.error('Invalid backup JSON', e);
        setSaveStatus('error');
        setSaveErrorState(formatSaveErrorMessage(e));
      }
      return false;
    },
    [persistNextData, runCloudMutation, setSaveErrorState]
  );

  const activePackages = useMemo(() => {
    return (data.packages || [])
      .filter((p) => p.ativo !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }, [data.packages]);

  const activeTours = useMemo(() => {
    return (data.tours || [])
      .filter((t) => t.ativo !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }, [data.tours]);

  const activeStays = useMemo(() => {
    return (data.stays || [])
      .filter((s) => s.ativo !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }, [data.stays]);

  const activeDishes = useMemo(() => {
    return (data.dishes || [])
      .filter((d) => d.ativo !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }, [data.dishes]);

  const activeGallery = useMemo(() => {
    return (data.gallery || [])
      .filter((g) => g.ativo !== false)
      .sort((a, b) => {
        if (a.principal && !b.principal) return -1;
        if (!a.principal && b.principal) return 1;
        return (a.ordem || 0) - (b.ordem || 0);
      });
  }, [data.gallery]);

  const activeTests = useMemo(() => {
    return (data.tests || [])
      .filter((t) => t.ativo !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }, [data.tests]);

  const digitalMenus = useMemo(
    () => normalizeDigitalMenus(data.digitalMenus),
    [data.digitalMenus]
  );

  const activeDigitalMenus = useMemo(
    () => resolveActiveDigitalMenus(digitalMenus),
    [digitalMenus]
  );

  const defaultDigitalMenu = useMemo(
    () => resolveDisplayDigitalMenu(digitalMenus),
    [digitalMenus]
  );

  const restaurants = useMemo(
    () => normalizeRestaurants(data.restaurants),
    [data.restaurants]
  );

  const activeRestaurants = useMemo(
    () =>
      restaurants
        .filter((r) => r.active !== false)
        .sort((a, b) => {
          if (a.isDefault && !b.isDefault) return -1;
          if (!a.isDefault && b.isDefault) return 1;
          return a.name.localeCompare(b.name, 'pt-BR');
        }),
    [restaurants]
  );

  const defaultRestaurant = useMemo(
    () => activeRestaurants.find((r) => r.isDefault) || activeRestaurants[0] || null,
    [activeRestaurants]
  );

  return (
    <AppContext.Provider
      value={{
        data,
        settings: data.settings,
        packages: data.packages,
        tours: data.tours,
        stays: data.stays,
        dishes: data.dishes,
        gallery: data.gallery,
        tests: data.tests,
        experienceCategories:
          data.experienceCategories || DEFAULT_DATA.experienceCategories || [],
        experienceItems: data.experienceItems || DEFAULT_DATA.experienceItems || [],
        digitalMenus,
        activeDigitalMenus,
        defaultDigitalMenu,
        restaurants,
        activeRestaurants,
        defaultRestaurant,
        restaurantPriceHistory,
        restaurantAuditLogs,
        isRestaurantAdmin,
        saveRestaurantProfile,
        createRestaurantProfile,
        refreshRestaurantsFromServer,
        activePackages,
        activeTours,
        activeStays,
        activeDishes,
        activeGallery,
        activeTests,
        isHydrated,
        saveStatus,
        saveError,
        getLastSaveError,
        lastSavedAt,
        updateSettings,
        updateExperienceCategory,
        saveExperienceItem,
        deleteExperienceItem,
        toggleExperienceItemActive,
        reorderExperienceItem,
        saveDigitalMenu,
        deleteDigitalMenu,
        duplicateDigitalMenuById,
        setDefaultDigitalMenuById,
        toggleDigitalMenuActive,
        saveItem,
        deleteItem,
        toggleItemActive,
        reorderItem,
        seedDemo,
        resetAll,
        formatCurrency,
        getWhatsAppUrl,
        isAdminOpen,
        setIsAdminOpen,
        adminInitialTab,
        adminInitialCategory,
        adminInitialEditItem,
        clearAdminInitialEditItem,
        openAdminTo,
        editMode: editMode && isCloudAdmin,
        setEditMode,
        lightboxIndex,
        setLightboxIndex,
        exportBackupData,
        importBackupData,
        firebaseUser,
        isAuthReady,
        isCloudAdmin,
        isCloudSyncing,
        signInWithGoogle,
        signOutGoogle,
        syncAllToCloud,
        hasMobileCartBar,
        setHasMobileCartBar,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
