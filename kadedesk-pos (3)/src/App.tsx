import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDocsFromCache,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
} from 'firebase/firestore';
import {
  Boxes,
  Calculator,
  Moon,
  Receipt,
  Settings as SettingsIcon,
  Store as StoreIcon,
  Sun,
  Users as UsersIcon,
} from 'lucide-react';
import { CustomersView, type CustomerFormData } from './components/CustomersView';
import { InventoryView, type ProductFormData } from './components/InventoryView';
import { OrdersView } from './components/OrdersView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { RegisterView } from './components/RegisterView';
import { SettingsView } from './components/SettingsView';
import {
  auth,
  clearDriveAccessToken,
  db,
  getDocOfflineFirst,
  googleProvider,
  handleFirestoreError,
  OperationType,
  runFirestoreWrite,
} from './lib/firebase';
import type { BackupOrderRecord, KadeDeskBackupPayload } from './lib/driveBackup';
import { COPY } from './lib/i18n';
import { STARTER_PRODUCTS } from './lib/starterCatalog';
import {
  BLUEPRINT_LIMITS,
  PRODUCT_CATEGORIES,
  clampNumber,
  clampText,
  roundMoney,
  type ActiveTab,
  type CartItem,
  type CategoryRecord,
  type CurrencyCode,
  type CustomerRecord,
  type HeldOrderItemRecord,
  type HeldOrderRecord,
  type Language,
  type OrderItemRecord,
  type OrderRecord,
  type PaymentMethod,
  type Product,
  type StoreProfile,
  type ThemeMode,
} from './types/pos';

function toDate(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

async function getDocsOfflineFirst<T = DocumentData>(q: Query<T>) {
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (isOffline) {
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) return cached;
    } catch {
      // fall back to network/default getDocs
    }
  }
  return getDocs(q);
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loginLang, setLoginLang] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem('kadedesk_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [store, setStore] = useState<StoreProfile | null>(null);
  const [storeLoading, setStoreLoading] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categoryDocs, setCategoryDocs] = useState<CategoryRecord[]>([]);
  const [categoriesInitializedLocal, setCategoriesInitializedLocal] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [heldOrders, setHeldOrders] = useState<HeldOrderRecord[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('register');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [cartHydratedUid, setCartHydratedUid] = useState<string | null>(null);
  const [pendingSources, setPendingSources] = useState<Record<string, boolean>>({});
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [openNewProductFromRegister, setOpenNewProductFromRegister] = useState(false);

  // Receipt modal state
  const [receiptOrder, setReceiptOrder] = useState<OrderRecord | null>(null);
  const [receiptItems, setReceiptItems] = useState<OrderItemRecord[]>([]);
  const [loadingReceiptItems, setLoadingReceiptItems] = useState(false);

  const lang: Language = store?.language ?? loginLang;
  const t = COPY[lang];
  const hasPendingSync = useMemo(
    () => Object.values(pendingSources).some(Boolean),
    [pendingSources]
  );

  const markPending = (key: string, pending: boolean) => {
    setPendingSources((prev) => (prev[key] === pending ? prev : { ...prev, [key]: pending }));
  };

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#020617' : '#0f766e');
    }
    try {
      window.localStorage.setItem('kadedesk_theme', theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // 1. Auth readiness gate + local cart hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setStore(null);
        setProducts([]);
        setCategoryDocs([]);
        setCategoriesInitializedLocal(false);
        setOrders([]);
        setCustomers([]);
        setHeldOrders([]);
        setPendingSources({});
        setCart([]);
        setSelectedCustomerId('');
        setDiscountPercent(0);
        setCartHydratedUid(null);
      } else {
        try {
          setCategoriesInitializedLocal(
            window.localStorage.getItem(`kadedesk_cats_init_${nextUser.uid}`) === '1'
          );
          const savedCartRaw = window.localStorage.getItem(`kadedesk_cart_${nextUser.uid}`);
          if (savedCartRaw) {
            const parsed = JSON.parse(savedCartRaw) as {
              cart?: CartItem[];
              selectedCustomerId?: string;
              discountPercent?: number;
            };
            if (Array.isArray(parsed.cart)) {
              setCart(parsed.cart);
            }
            if (typeof parsed.selectedCustomerId === 'string') {
              setSelectedCustomerId(parsed.selectedCustomerId);
            }
            if (typeof parsed.discountPercent === 'number') {
              setDiscountPercent(clampNumber(parsed.discountPercent, 0, 100));
            }
          }
        } catch {
          setCategoriesInitializedLocal(false);
        } finally {
          setCartHydratedUid(nextUser.uid);
        }
      }
    });
    return unsubscribe;
  }, []);

  // Persist active cart locally so offline reloads never lose an in-progress bill
  useEffect(() => {
    if (!user || cartHydratedUid !== user.uid) return;
    try {
      window.localStorage.setItem(
        `kadedesk_cart_${user.uid}`,
        JSON.stringify({ cart, selectedCustomerId, discountPercent })
      );
    } catch {
      // ignore storage quota failure
    }
  }, [user, cartHydratedUid, cart, selectedCustomerId, discountPercent]);

  // 2. Ensure Store profile exists and subscribe to Store doc
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const storePath = `stores/${uid}`;
    const storeRef = doc(db, 'stores', uid);
    let active = true;
    let unsubscribeStore: (() => void) | undefined;

    const initAndSubscribe = async () => {
      setStoreLoading(true);
      setAuthError(null);
      try {
        const snap = await getDocOfflineFirst(storeRef);
        if (!snap.exists()) {
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            if (!active) return;
            setStoreLoading(false);
            setAuthError(
              loginLang === 'si'
                ? 'පළමු වරට මෙම උපාංගයේ ගිණුම සැකසීමට අන්තර්ජාල සම්බන්ධතාවය අවශ්‍ය වේ.'
                : 'An internet connection is required for first-time store setup on this device.'
            );
            return;
          }
          await setDoc(storeRef, {
            ownerId: uid,
            storeName: clampText(user.displayName ? `${user.displayName}'s Store` : 'KadeDesk Store', BLUEPRINT_LIMITS.storeNameMax),
            address: '',
            phone: '',
            currency: 'LKR',
            language: loginLang,
            taxRate: 0,
            lowStockThreshold: 5,
            receiptFooter: 'Thank you for shopping with us!',
            logoUrl: '',
            nextOrderSeq: 1001,
            seededDemo: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (!active) return;

        unsubscribeStore = onSnapshot(
          storeRef,
          { includeMetadataChanges: true },
          (docSnap) => {
            markPending('store', docSnap.metadata.hasPendingWrites);
            if (!docSnap.exists()) return;
            const d = docSnap.data();
            setStore({
              id: docSnap.id,
              ownerId: String(d.ownerId ?? uid),
              storeName: String(d.storeName ?? 'KadeDesk Store'),
              address: String(d.address ?? ''),
              phone: String(d.phone ?? ''),
              currency: (d.currency as CurrencyCode) ?? 'LKR',
              language: (d.language as Language) ?? 'en',
              taxRate: Number(d.taxRate ?? 0),
              lowStockThreshold: Number(d.lowStockThreshold ?? 5),
              receiptFooter: String(d.receiptFooter ?? ''),
              logoUrl: String(d.logoUrl ?? ''),
              nextOrderSeq: Number(d.nextOrderSeq ?? 1001),
              seededDemo: Boolean(d.seededDemo),
              createdAt: toDate(d.createdAt),
              updatedAt: toDate(d.updatedAt),
            });
            setStoreLoading(false);
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, storePath);
          }
        );
      } catch (error) {
        setStoreLoading(false);
        handleFirestoreError(error, OperationType.WRITE, storePath);
      }
    };

    void initAndSubscribe();
    return () => {
      active = false;
      unsubscribeStore?.();
    };
  }, [authReady, user, loginLang]);

  // 3. Subscribe to Products, Orders, Customers, HeldOrders when store is ready
  useEffect(() => {
    if (!authReady || !user || !store) return;
    const uid = user.uid;

    const categoriesPath = `stores/${uid}/categories`;
    const unsubCategories = onSnapshot(
      query(collection(db, 'stores', uid, 'categories'), where('ownerId', '==', uid), limit(100)),
      { includeMetadataChanges: true },
      (snap) => {
        markPending('categories', snap.metadata.hasPendingWrites);
        const list: CategoryRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            name: String(d.name ?? ''),
            createdAt: toDate(d.createdAt),
            updatedAt: toDate(d.updatedAt),
          };
        });
        list.sort((a, b) => {
          const idxA = PRODUCT_CATEGORIES.indexOf(a.name);
          const idxB = PRODUCT_CATEGORIES.indexOf(b.name);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return a.name.localeCompare(b.name);
        });
        setCategoryDocs(list);
        if (list.length > 0) {
          setCategoriesInitializedLocal(true);
          try {
            window.localStorage.setItem(`kadedesk_cats_init_${uid}`, '1');
          } catch {
            // ignore storage failure
          }
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, categoriesPath)
    );

    const productsPath = `stores/${uid}/products`;
    const unsubProducts = onSnapshot(
      query(collection(db, 'stores', uid, 'products'), where('ownerId', '==', uid), limit(200)),
      { includeMetadataChanges: true },
      (snap) => {
        markPending('products', snap.metadata.hasPendingWrites);
        const list: Product[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            name: String(d.name ?? ''),
            sku: String(d.sku ?? ''),
            category: d.category ?? 'Other',
            price: Number(d.price ?? 0),
            cost: Number(d.cost ?? 0),
            stock: Number(d.stock ?? 0),
            imageUrl: String(d.imageUrl ?? ''),
            active: Boolean(d.active ?? true),
            createdAt: toDate(d.createdAt),
            updatedAt: toDate(d.updatedAt),
          };
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setProducts(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, productsPath)
    );

    const ordersPath = `stores/${uid}/orders`;
    const unsubOrders = onSnapshot(
      query(collection(db, 'stores', uid, 'orders'), where('ownerId', '==', uid), limit(100)),
      { includeMetadataChanges: true },
      (snap) => {
        markPending('orders', snap.metadata.hasPendingWrites);
        const list: OrderRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            orderNumber: String(d.orderNumber ?? ''),
            cashierName: String(d.cashierName ?? 'Cashier'),
            customerId: String(d.customerId ?? ''),
            customerName: String(d.customerName ?? 'Walk-in Customer'),
            itemCount: Number(d.itemCount ?? 1),
            itemsSummary: String(d.itemsSummary ?? ''),
            subtotal: Number(d.subtotal ?? 0),
            discountAmount: Number(d.discountAmount ?? 0),
            taxAmount: Number(d.taxAmount ?? 0),
            total: Number(d.total ?? 0),
            paymentMethod: d.paymentMethod ?? 'cash',
            amountTendered: Number(d.amountTendered ?? 0),
            changeDue: Number(d.changeDue ?? 0),
            status: d.status ?? 'completed',
            note: String(d.note ?? ''),
            createdAt: toDate(d.createdAt),
            updatedAt: toDate(d.updatedAt),
          };
        });
        list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
        setOrders(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, ordersPath)
    );

    const customersPath = `stores/${uid}/customers`;
    const unsubCustomers = onSnapshot(
      query(collection(db, 'stores', uid, 'customers'), where('ownerId', '==', uid), limit(200)),
      { includeMetadataChanges: true },
      (snap) => {
        markPending('customers', snap.metadata.hasPendingWrites);
        const list: CustomerRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            name: String(d.name ?? ''),
            phone: String(d.phone ?? ''),
            email: String(d.email ?? ''),
            visits: Number(d.visits ?? 0),
            totalSpent: Number(d.totalSpent ?? 0),
            createdAt: toDate(d.createdAt),
            updatedAt: toDate(d.updatedAt),
          };
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setCustomers(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, customersPath)
    );

    const heldPath = `stores/${uid}/heldOrders`;
    const unsubHeld = onSnapshot(
      query(collection(db, 'stores', uid, 'heldOrders'), where('ownerId', '==', uid), limit(30)),
      { includeMetadataChanges: true },
      (snap) => {
        markPending('heldOrders', snap.metadata.hasPendingWrites);
        const list: HeldOrderRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            label: String(d.label ?? ''),
            customerId: String(d.customerId ?? ''),
            customerName: String(d.customerName ?? 'Walk-in Customer'),
            discountPercent: Number(d.discountPercent ?? 0),
            note: String(d.note ?? ''),
            itemCount: Number(d.itemCount ?? 1),
            totalPreview: Number(d.totalPreview ?? 0),
            createdAt: toDate(d.createdAt),
            updatedAt: toDate(d.updatedAt),
          };
        });
        list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
        setHeldOrders(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, heldPath)
    );

    return () => {
      unsubCategories();
      unsubProducts();
      unsubOrders();
      unsubCustomers();
      unsubHeld();
    };
  }, [authReady, user, store]);

  const categories: CategoryRecord[] = useMemo(() => {
    if (!user) return [];
    if (categoryDocs.length > 0 || categoriesInitializedLocal) {
      return categoryDocs;
    }
    return PRODUCT_CATEGORIES.map((name) => ({
      id: `default_${name.toLowerCase()}`,
      ownerId: user.uid,
      name,
    }));
  }, [user, categoryDocs, categoriesInitializedLocal]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    setAuthError(null);
    try {
      clearDriveAccessToken();
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Account switch failed or dismissed:', error);
    }
  };

  const handleSignOut = async () => {
    clearDriveAccessToken();
    await signOut(auth);
  };

  // Cart Handlers
  const handleAddToCart = (product: Product, qty = 1) => {
    if (product.stock <= 0) return;
    const addQty = Math.max(1, Math.floor(qty));
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id && !c.isCustom);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + addQty);
        if (nextQty === existing.quantity) return prev;
        return prev.map((c) =>
          c.lineKey === existing.lineKey ? { ...c, quantity: nextQty } : c
        );
      }
      return [
        ...prev,
        {
          lineKey: `prod_${product.id}`,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          unitPrice: product.price,
          quantity: Math.min(product.stock, addQty),
          isCustom: false,
        },
      ];
    });
  };

  const handleAddCustomItem = (name: string, unitPrice: number, quantity: number) => {
    setCart((prev) => [
      ...prev,
      {
        lineKey: makeDocId('custom'),
        productId: 'custom',
        name,
        sku: 'CUSTOM',
        unitPrice,
        quantity,
        isCustom: true,
      },
    ]);
  };

  const handleUpdateCartQty = (lineKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.lineKey !== lineKey) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (!item.isCustom) {
            const product = products.find((p) => p.id === item.productId);
            if (product && nextQty > product.stock) return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const handleRemoveCartItem = (lineKey: string) => {
    setCart((prev) => prev.filter((item) => item.lineKey !== lineKey));
  };

  const handleClearCart = () => {
    setCart([]);
    setSelectedCustomerId('');
    setDiscountPercent(0);
  };

  // Starter Catalog Seeding (guarded one-time user action)
  const handleLoadStarterCatalog = async () => {
    if (!user || !store || store.seededDemo || seedingStarter) return;
    setSeedingStarter(true);
    const uid = user.uid;
    try {
      const batch = writeBatch(db);
      for (const item of STARTER_PRODUCTS) {
        const prodRef = doc(db, 'stores', uid, 'products', item.id);
        batch.set(prodRef, {
          ownerId: uid,
          name: clampText(item.name, BLUEPRINT_LIMITS.productNameMax),
          sku: clampText(item.sku, BLUEPRINT_LIMITS.skuMax),
          category: item.category,
          price: item.price,
          cost: item.cost,
          stock: item.stock,
          imageUrl: item.imageUrl,
          active: item.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'stores', uid), {
        seededDemo: true,
        updatedAt: serverTimestamp(),
      });
      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred starter catalog sync error:', err)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stores/${uid}/products`);
    } finally {
      setSeedingStarter(false);
    }
  };

  // Hold / Resume Ticket
  const handleHoldOrder = async (label: string) => {
    if (!user || !store || cart.length === 0) return;
    const uid = user.uid;
    const heldId = makeDocId('held');
    const customer = customers.find((c) => c.id === selectedCustomerId);
    const subtotal = roundMoney(cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0));
    const discountAmount = roundMoney((subtotal * discountPercent) / 100);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxAmount = roundMoney((taxable * store.taxRate) / 100);
    const totalPreview = roundMoney(taxable + taxAmount);
    const itemCount = cart.reduce((s, i) => s + i.quantity, 0);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'stores', uid, 'heldOrders', heldId), {
        ownerId: uid,
        label: clampText(label, BLUEPRINT_LIMITS.heldLabelMax) || 'Held Ticket',
        customerId: customer?.id ?? '',
        customerName: clampText(customer?.name ?? t.register.walkIn, BLUEPRINT_LIMITS.customerNameMax),
        discountPercent: clampNumber(discountPercent, 0, 100),
        note: '',
        itemCount,
        totalPreview,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cart.forEach((item, idx) => {
        const itemRef = doc(db, 'stores', uid, 'heldOrders', heldId, 'items', `itm_${idx}`);
        batch.set(itemRef, {
          ownerId: uid,
          heldOrderId: heldId,
          productId: item.productId,
          name: clampText(item.name, BLUEPRINT_LIMITS.productNameMax),
          sku: clampText(item.sku, BLUEPRINT_LIMITS.skuMax),
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          createdAt: serverTimestamp(),
        });
      });
      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred held order sync error:', err)
      );
      handleClearCart();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `stores/${uid}/heldOrders/${heldId}`);
    }
  };

  const handleResumeHeldOrder = async (held: HeldOrderRecord) => {
    if (!user) return;
    const uid = user.uid;
    const itemsPath = `stores/${uid}/heldOrders/${held.id}/items`;
    try {
      const snap = await getDocsOfflineFirst(
        query(
          collection(db, 'stores', uid, 'heldOrders', held.id, 'items'),
          where('ownerId', '==', uid),
          where('heldOrderId', '==', held.id),
          limit(100)
        )
      );
      const resumedItems: CartItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as HeldOrderItemRecord;
        const isCustom = d.productId === 'custom';
        return {
          lineKey: isCustom ? makeDocId('custom') : `prod_${d.productId}`,
          productId: d.productId,
          name: d.name,
          sku: d.sku,
          unitPrice: Number(d.unitPrice),
          quantity: Number(d.quantity),
          isCustom,
        };
      });

      const batch = writeBatch(db);
      snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
      batch.delete(doc(db, 'stores', uid, 'heldOrders', held.id));
      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred resume held order sync error:', err)
      );

      setCart(resumedItems);
      setSelectedCustomerId(held.customerId);
      setDiscountPercent(held.discountPercent);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, itemsPath);
    }
  };

  const handleDeleteHeldOrder = async (heldId: string) => {
    if (!user) return;
    const uid = user.uid;
    try {
      const snap = await getDocsOfflineFirst(
        query(
          collection(db, 'stores', uid, 'heldOrders', heldId, 'items'),
          where('ownerId', '==', uid),
          where('heldOrderId', '==', heldId),
          limit(100)
        )
      );
      const batch = writeBatch(db);
      snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
      batch.delete(doc(db, 'stores', uid, 'heldOrders', heldId));
      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred delete held order sync error:', err)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stores/${uid}/heldOrders/${heldId}`);
    }
  };

  // Complete Sale (Atomic Batch: Order + Line Items + Stock Decrement + Store Seq + Customer Spend)
  const handleCompleteSale = async (payload: {
    paymentMethod: PaymentMethod;
    amountTendered: number;
    changeDue: number;
    note: string;
  }) => {
    if (!user || !store || cart.length === 0) return;
    const uid = user.uid;
    const orderId = makeDocId('ord');
    const orderNumber = `INV-${store.nextOrderSeq}`;
    const customer = customers.find((c) => c.id === selectedCustomerId);

    const subtotal = roundMoney(cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0));
    const discountAmount = roundMoney((subtotal * discountPercent) / 100);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxAmount = roundMoney((taxable * store.taxRate) / 100);
    const total = roundMoney(taxable + taxAmount);
    const itemCount = cart.reduce((s, i) => s + i.quantity, 0);
    const itemsSummary = clampText(
      cart.map((i) => `${i.quantity}× ${i.name}`).join(', '),
      BLUEPRINT_LIMITS.itemsSummaryMax
    );
    const cashierName = clampText(
      user.displayName || user.email || 'Cashier',
      BLUEPRINT_LIMITS.cashierNameMax
    );
    const customerName = clampText(
      customer?.name ?? t.register.walkIn,
      BLUEPRINT_LIMITS.customerNameMax
    );

    const localReceiptItems: OrderItemRecord[] = [];

    try {
      const batch = writeBatch(db);
      const orderRef = doc(db, 'stores', uid, 'orders', orderId);
      batch.set(orderRef, {
        ownerId: uid,
        orderNumber,
        cashierName,
        customerId: customer?.id ?? '',
        customerName,
        itemCount,
        itemsSummary: itemsSummary || 'Sale',
        subtotal,
        discountAmount,
        taxAmount,
        total,
        paymentMethod: payload.paymentMethod,
        amountTendered: payload.amountTendered,
        changeDue: payload.changeDue,
        status: 'completed',
        note: clampText(payload.note, BLUEPRINT_LIMITS.noteMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      cart.forEach((item, idx) => {
        const lineId = `itm_${idx}`;
        const lineTotal = roundMoney(item.unitPrice * item.quantity);
        const itemRef = doc(db, 'stores', uid, 'orders', orderId, 'items', lineId);
        batch.set(itemRef, {
          ownerId: uid,
          orderId,
          productId: item.productId,
          name: clampText(item.name, BLUEPRINT_LIMITS.productNameMax),
          sku: clampText(item.sku, BLUEPRINT_LIMITS.skuMax),
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal,
          createdAt: serverTimestamp(),
        });

        localReceiptItems.push({
          id: lineId,
          ownerId: uid,
          orderId,
          productId: item.productId,
          name: item.name,
          sku: item.sku,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal,
          createdAt: new Date(),
        });

        if (!item.isCustom) {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            batch.update(doc(db, 'stores', uid, 'products', prod.id), {
              stock: Math.max(0, prod.stock - item.quantity),
              updatedAt: serverTimestamp(),
            });
          }
        }
      });

      batch.update(doc(db, 'stores', uid), {
        nextOrderSeq: increment(1),
        updatedAt: serverTimestamp(),
      });

      if (customer) {
        batch.update(doc(db, 'stores', uid, 'customers', customer.id), {
          visits: increment(1),
          totalSpent: increment(total),
          updatedAt: serverTimestamp(),
        });
      }

      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred checkout sync error:', err)
      );

      const completedOrder: OrderRecord = {
        id: orderId,
        ownerId: uid,
        orderNumber,
        cashierName,
        customerId: customer?.id ?? '',
        customerName,
        itemCount,
        itemsSummary,
        subtotal,
        discountAmount,
        taxAmount,
        total,
        paymentMethod: payload.paymentMethod,
        amountTendered: payload.amountTendered,
        changeDue: payload.changeDue,
        status: 'completed',
        note: payload.note,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      handleClearCart();
      setReceiptItems(localReceiptItems);
      setReceiptOrder(completedOrder);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stores/${uid}/orders/${orderId}`);
    }
  };

  // Inspect & Refund Order
  const handleInspectOrder = async (order: OrderRecord) => {
    if (!user) return;
    setReceiptOrder(order);
    setReceiptItems([]);
    setLoadingReceiptItems(true);
    const uid = user.uid;
    const path = `stores/${uid}/orders/${order.id}/items`;
    try {
      const snap = await getDocsOfflineFirst(
        query(
          collection(db, 'stores', uid, 'orders', order.id, 'items'),
          where('ownerId', '==', uid),
          where('orderId', '==', order.id),
          limit(100)
        )
      );
      const items: OrderItemRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          orderId: String(data.orderId ?? order.id),
          productId: String(data.productId ?? ''),
          name: String(data.name ?? ''),
          sku: String(data.sku ?? ''),
          unitPrice: Number(data.unitPrice ?? 0),
          quantity: Number(data.quantity ?? 1),
          lineTotal: Number(data.lineTotal ?? 0),
          createdAt: toDate(data.createdAt),
        };
      });
      setReceiptItems(items);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    } finally {
      setLoadingReceiptItems(false);
    }
  };

  const handleRefundOrder = async (order: OrderRecord, items: OrderItemRecord[]) => {
    if (!user || order.status === 'refunded') return;
    const uid = user.uid;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', uid, 'orders', order.id), {
        status: 'refunded',
        updatedAt: serverTimestamp(),
      });

      for (const item of items) {
        if (item.productId && item.productId !== 'custom') {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            batch.update(doc(db, 'stores', uid, 'products', prod.id), {
              stock: Math.min(BLUEPRINT_LIMITS.maxStock, prod.stock + item.quantity),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred refund sync error:', err)
      );
      setReceiptOrder((prev) => (prev ? { ...prev, status: 'refunded' } : null));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${uid}/orders/${order.id}`);
    }
  };

  // Inventory CRUD
  const handleSaveProduct = async (data: ProductFormData): Promise<Product | undefined> => {
    if (!user) return undefined;
    const uid = user.uid;
    const prodId = data.id || makeDocId('prod');
    const path = `stores/${uid}/products/${prodId}`;
    const cleanName = clampText(data.name, BLUEPRINT_LIMITS.productNameMax);
    const cleanSku = clampText(data.sku, BLUEPRINT_LIMITS.skuMax);
    const cleanImageUrl = clampText(data.imageUrl, BLUEPRINT_LIMITS.imageUrlMax);
    try {
      if (data.id) {
        await runFirestoreWrite(
          updateDoc(doc(db, 'stores', uid, 'products', prodId), {
            name: cleanName,
            sku: cleanSku,
            category: data.category,
            price: data.price,
            cost: data.cost,
            stock: data.stock,
            imageUrl: cleanImageUrl,
            active: data.active,
            updatedAt: serverTimestamp(),
          }),
          (err) => console.error('Deferred product update sync error:', err)
        );
      } else {
        await runFirestoreWrite(
          setDoc(doc(db, 'stores', uid, 'products', prodId), {
            ownerId: uid,
            name: cleanName,
            sku: cleanSku,
            category: data.category,
            price: data.price,
            cost: data.cost,
            stock: data.stock,
            imageUrl: cleanImageUrl,
            active: data.active,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          (err) => console.error('Deferred product create sync error:', err)
        );
      }
      return {
        id: prodId,
        ownerId: uid,
        name: cleanName,
        sku: cleanSku,
        category: data.category,
        price: data.price,
        cost: data.cost,
        stock: data.stock,
        imageUrl: cleanImageUrl,
        active: data.active,
      };
    } catch (error) {
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleAdjustStock = async (product: Product, delta: number) => {
    if (!user) return;
    const uid = user.uid;
    const nextStock = clampNumber(product.stock + delta, 0, BLUEPRINT_LIMITS.maxStock);
    try {
      await runFirestoreWrite(
        updateDoc(doc(db, 'stores', uid, 'products', product.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        }),
        (err) => console.error('Deferred stock update sync error:', err)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${uid}/products/${product.id}`);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!user) return;
    const uid = user.uid;
    try {
      await runFirestoreWrite(
        deleteDoc(doc(db, 'stores', uid, 'products', productId)),
        (err) => console.error('Deferred product delete sync error:', err)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stores/${uid}/products/${productId}`);
    }
  };

  // Categories CRUD
  const handleAddCategory = async (rawName: string) => {
    if (!user) return;
    const uid = user.uid;
    const cleanName = clampText(rawName, BLUEPRINT_LIMITS.categoryNameMax);
    if (!cleanName) return;
    if (categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) return;

    const catId = makeDocId('cat');
    try {
      const batch = writeBatch(db);
      if (categoryDocs.length === 0 && !categoriesInitializedLocal) {
        for (const defName of PRODUCT_CATEGORIES) {
          batch.set(doc(db, 'stores', uid, 'categories', `cat_${defName.toLowerCase()}`), {
            ownerId: uid,
            name: defName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.set(doc(db, 'stores', uid, 'categories', catId), {
        ownerId: uid,
        name: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred category add sync error:', err)
      );
      setCategoriesInitializedLocal(true);
      try {
        window.localStorage.setItem(`kadedesk_cats_init_${uid}`, '1');
      } catch {
        // ignore storage failure
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `stores/${uid}/categories/${catId}`);
    }
  };

  const handleDeleteCategory = async (targetCategory: CategoryRecord) => {
    if (!user) return;
    const uid = user.uid;
    const remaining = categories.filter((c) => c.id !== targetCategory.id);
    if (remaining.length === 0) return;

    const fallbackCategory =
      remaining.find((c) => c.name === 'Other')?.name ?? remaining[0].name;

    try {
      const batch = writeBatch(db);
      if (categoryDocs.length === 0 && !categoriesInitializedLocal) {
        for (const rem of remaining) {
          batch.set(doc(db, 'stores', uid, 'categories', `cat_${rem.name.toLowerCase()}`), {
            ownerId: uid,
            name: rem.name,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        batch.delete(doc(db, 'stores', uid, 'categories', targetCategory.id));
      }

      for (const prod of products) {
        if (prod.category === targetCategory.name) {
          batch.update(doc(db, 'stores', uid, 'products', prod.id), {
            category: fallbackCategory,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await runFirestoreWrite(batch.commit(), (err) =>
        console.error('Deferred category delete sync error:', err)
      );
      setCategoriesInitializedLocal(true);
      try {
        window.localStorage.setItem(`kadedesk_cats_init_${uid}`, '1');
      } catch {
        // ignore storage failure
      }
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `stores/${uid}/categories/${targetCategory.id}`
      );
    }
  };

  // Customers CRUD
  const handleSaveCustomer = async (data: CustomerFormData): Promise<string | undefined> => {
    if (!user) return undefined;
    const uid = user.uid;
    const custId = data.id || makeDocId('cust');
    const path = `stores/${uid}/customers/${custId}`;
    try {
      if (data.id) {
        await runFirestoreWrite(
          updateDoc(doc(db, 'stores', uid, 'customers', custId), {
            name: clampText(data.name, BLUEPRINT_LIMITS.customerNameMax),
            phone: clampText(data.phone, BLUEPRINT_LIMITS.phoneMax),
            email: clampText(data.email, BLUEPRINT_LIMITS.emailMax),
            updatedAt: serverTimestamp(),
          }),
          (err) => console.error('Deferred customer update sync error:', err)
        );
      } else {
        await runFirestoreWrite(
          setDoc(doc(db, 'stores', uid, 'customers', custId), {
            ownerId: uid,
            name: clampText(data.name, BLUEPRINT_LIMITS.customerNameMax),
            phone: clampText(data.phone, BLUEPRINT_LIMITS.phoneMax),
            email: clampText(data.email, BLUEPRINT_LIMITS.emailMax),
            visits: 0,
            totalSpent: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          (err) => console.error('Deferred customer create sync error:', err)
        );
      }
      return custId;
    } catch (error) {
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleDeleteCustomer = async (customerId: string) => {
    if (!user) return;
    const uid = user.uid;
    try {
      await runFirestoreWrite(
        deleteDoc(doc(db, 'stores', uid, 'customers', customerId)),
        (err) => console.error('Deferred customer delete sync error:', err)
      );
      if (selectedCustomerId === customerId) setSelectedCustomerId('');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stores/${uid}/customers/${customerId}`);
    }
  };

  // Save Store Settings
  const handleSaveSettings = async (payload: {
    storeName: string;
    address: string;
    phone: string;
    currency: CurrencyCode;
    language: Language;
    taxRate: number;
    lowStockThreshold: number;
    receiptFooter: string;
    logoUrl: string;
  }) => {
    if (!user) return;
    const uid = user.uid;
    try {
      await runFirestoreWrite(
        updateDoc(doc(db, 'stores', uid), {
          storeName: clampText(payload.storeName, BLUEPRINT_LIMITS.storeNameMax),
          address: clampText(payload.address, BLUEPRINT_LIMITS.addressMax),
          phone: clampText(payload.phone, BLUEPRINT_LIMITS.phoneMax),
          currency: payload.currency,
          language: payload.language,
          taxRate: payload.taxRate,
          lowStockThreshold: payload.lowStockThreshold,
          receiptFooter: clampText(payload.receiptFooter, BLUEPRINT_LIMITS.receiptFooterMax),
          logoUrl: clampText(payload.logoUrl, BLUEPRINT_LIMITS.storeLogoMax),
          updatedAt: serverTimestamp(),
        }),
        (err) => console.error('Deferred settings update sync error:', err)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${uid}`);
    }
  };

  // Google Drive Backup Builder & Safe Firestore Restore
  const handleBuildBackupPayload = async (): Promise<KadeDeskBackupPayload> => {
    if (!user || !store) {
      throw new Error('Store not ready');
    }
    const uid = user.uid;
    const ordersWithItems: BackupOrderRecord[] = await Promise.all(
      orders.slice(0, 100).map(async (ord) => {
        const snap = await getDocs(
          query(
            collection(db, 'stores', uid, 'orders', ord.id, 'items'),
            where('ownerId', '==', uid),
            where('orderId', '==', ord.id),
            limit(100)
          )
        );
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId ?? uid),
            orderId: String(data.orderId ?? ord.id),
            productId: String(data.productId ?? ''),
            name: String(data.name ?? ''),
            sku: String(data.sku ?? ''),
            unitPrice: Number(data.unitPrice ?? 0),
            quantity: Number(data.quantity ?? 1),
            lineTotal: Number(data.lineTotal ?? 0),
            createdAt: toDate(data.createdAt)?.toISOString() ?? null,
          };
        });
        return {
          ...ord,
          createdAt: ord.createdAt?.toISOString() ?? null,
          updatedAt: ord.updatedAt?.toISOString() ?? null,
          items,
        };
      })
    );

    return {
      version: 1,
      app: 'KadeDesk POS',
      exportedAt: new Date().toISOString(),
      store: {
        storeName: store.storeName,
        address: store.address,
        phone: store.phone,
        currency: store.currency,
        language: store.language,
        taxRate: store.taxRate,
        lowStockThreshold: store.lowStockThreshold,
        receiptFooter: store.receiptFooter,
        logoUrl: store.logoUrl ?? '',
        nextOrderSeq: store.nextOrderSeq,
      },
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
      products: products.map(({ ownerId: _o, createdAt: _c, updatedAt: _u, ...rest }) => rest),
      customers: customers.map(({ ownerId: _o, createdAt: _c, updatedAt: _u, ...rest }) => rest),
      orders: ordersWithItems,
    };
  };

  const handleRestoreBackup = async (payload: KadeDeskBackupPayload) => {
    if (!user || !store) return;
    const uid = user.uid;
    const isValidDocId = (id: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(id);

    type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
    const ops: BatchOp[] = [];

    // 1. Restore Store profile fields allowed by rules
    if (payload.store) {
      const allowedCurrencies: CurrencyCode[] = ['LKR', 'USD', 'EUR', 'GBP'];
      const currency = allowedCurrencies.includes(payload.store.currency)
        ? payload.store.currency
        : store.currency;
      const language: Language = payload.store.language === 'si' ? 'si' : 'en';
      ops.push((batch) => {
        batch.update(doc(db, 'stores', uid), {
          storeName:
            clampText(payload.store.storeName, BLUEPRINT_LIMITS.storeNameMax) ||
            store.storeName,
          address: clampText(payload.store.address ?? '', BLUEPRINT_LIMITS.addressMax),
          phone: clampText(payload.store.phone ?? '', BLUEPRINT_LIMITS.phoneMax),
          currency,
          language,
          taxRate: clampNumber(Number(payload.store.taxRate ?? 0), 0, BLUEPRINT_LIMITS.maxTaxRate),
          lowStockThreshold: Math.floor(
            clampNumber(
              Number(payload.store.lowStockThreshold ?? 5),
              0,
              BLUEPRINT_LIMITS.maxLowStockThreshold
            )
          ),
          receiptFooter: clampText(
            payload.store.receiptFooter ?? '',
            BLUEPRINT_LIMITS.receiptFooterMax
          ),
          logoUrl: clampText(payload.store.logoUrl ?? '', BLUEPRINT_LIMITS.storeLogoMax),
          updatedAt: serverTimestamp(),
        });
      });
    }

    // 2. Restore missing categories (preserving existing docs; category updates are disallowed)
    const existingDocCatNames = new Set(categoryDocs.map((c) => c.name.toLowerCase()));
    const existingDocCatIds = new Set(categoryDocs.map((c) => c.id));
    const incomingCats = Array.isArray(payload.categories) ? payload.categories : [];
    for (const cat of incomingCats) {
      const cleanCatName = clampText(cat.name ?? '', BLUEPRINT_LIMITS.categoryNameMax);
      if (!cleanCatName) continue;
      const lower = cleanCatName.toLowerCase();
      if (existingDocCatNames.has(lower)) continue;
      existingDocCatNames.add(lower);

      const candidateId =
        cat.id && isValidDocId(cat.id) && !existingDocCatIds.has(cat.id)
          ? cat.id
          : makeDocId('cat');
      existingDocCatIds.add(candidateId);

      ops.push((batch) => {
        batch.set(doc(db, 'stores', uid, 'categories', candidateId), {
          ownerId: uid,
          name: cleanCatName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    // 3. Restore products
    const existingProductIds = new Set(products.map((p) => p.id));
    for (const prod of payload.products ?? []) {
      const cleanName = clampText(prod.name ?? '', BLUEPRINT_LIMITS.productNameMax);
      const cleanSku = clampText(prod.sku ?? '', BLUEPRINT_LIMITS.skuMax);
      const cleanCat =
        clampText(prod.category ?? 'Other', BLUEPRINT_LIMITS.categoryNameMax) || 'Other';
      if (!cleanName || !cleanSku) continue;
      const prodId = prod.id && isValidDocId(prod.id) ? prod.id : makeDocId('prod');
      const baseFields = {
        name: cleanName,
        sku: cleanSku,
        category: cleanCat,
        price: roundMoney(clampNumber(Number(prod.price ?? 0), 0, BLUEPRINT_LIMITS.maxPrice)),
        cost: roundMoney(clampNumber(Number(prod.cost ?? 0), 0, BLUEPRINT_LIMITS.maxPrice)),
        stock: Math.floor(clampNumber(Number(prod.stock ?? 0), 0, BLUEPRINT_LIMITS.maxStock)),
        imageUrl: clampText(prod.imageUrl ?? '', BLUEPRINT_LIMITS.imageUrlMax),
        active: Boolean(prod.active ?? true),
        updatedAt: serverTimestamp(),
      };
      if (existingProductIds.has(prodId)) {
        ops.push((batch) => {
          batch.update(doc(db, 'stores', uid, 'products', prodId), baseFields);
        });
      } else {
        ops.push((batch) => {
          batch.set(doc(db, 'stores', uid, 'products', prodId), {
            ownerId: uid,
            ...baseFields,
            createdAt: serverTimestamp(),
          });
        });
      }
    }

    // 4. Restore customers
    const existingCustomerIds = new Set(customers.map((c) => c.id));
    for (const cust of payload.customers ?? []) {
      const cleanName = clampText(cust.name ?? '', BLUEPRINT_LIMITS.customerNameMax);
      if (!cleanName) continue;
      const custId = cust.id && isValidDocId(cust.id) ? cust.id : makeDocId('cust');
      const cleanPhone = clampText(cust.phone ?? '', BLUEPRINT_LIMITS.phoneMax);
      const cleanEmail = clampText(cust.email ?? '', BLUEPRINT_LIMITS.emailMax);
      if (existingCustomerIds.has(custId)) {
        ops.push((batch) => {
          batch.update(doc(db, 'stores', uid, 'customers', custId), {
            name: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        ops.push((batch) => {
          batch.set(doc(db, 'stores', uid, 'customers', custId), {
            ownerId: uid,
            name: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            visits: Math.floor(clampNumber(Number(cust.visits ?? 0), 0, 1000000)),
            totalSpent: roundMoney(clampNumber(Number(cust.totalSpent ?? 0), 0, 1000000000)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }
    }

    // Commit in safe batches of 400
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        op(batch);
      }
      await batch.commit();
    }

    if (incomingCats.length > 0) {
      setCategoriesInitializedLocal(true);
      try {
        window.localStorage.setItem(`kadedesk_cats_init_${uid}`, '1');
      } catch {
        // ignore storage failure
      }
    }
  };

  const navItems: { id: ActiveTab; label: string; icon: typeof Calculator }[] = useMemo(
    () => [
      { id: 'register', label: t.nav.register, icon: Calculator },
      { id: 'orders', label: t.nav.orders, icon: Receipt },
      { id: 'inventory', label: t.nav.inventory, icon: Boxes },
      { id: 'customers', label: t.nav.customers, icon: UsersIcon },
      { id: 'settings', label: t.nav.settings, icon: SettingsIcon },
    ],
    [t]
  );

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading workspace...</div>
      </div>
    );
  }

  // Unauthenticated Welcome / Sign-In Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {t.brand}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={t.settings.darkMode}
                title={t.settings.darkMode}
                className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setLoginLang((prev) => (prev === 'en' ? 'si' : 'en'))}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {loginLang === 'en' ? 'සිංහල' : 'English'}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-400">
                <StoreIcon className="w-5 h-5" />
              </div>
              <PWAInstallButton lang={loginLang} compact />
            </div>

            <div className="space-y-2.5">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight [text-wrap:balance]">
                {t.auth.title}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{t.auth.subtitle}</p>
            </div>

            <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 border-t border-b border-slate-100 dark:border-slate-800 py-4">
              {t.auth.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2.5">
                  <span className="font-mono text-teal-600 dark:text-teal-400 font-bold">·</span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            {authError && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-lg px-3.5 py-2.5">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[48px] px-5 py-3 inline-flex items-center justify-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm disabled:opacity-50 transition-colors"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{signingIn ? t.auth.signingIn : t.auth.signIn}</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Waiting for store document initialization (or offline first-setup notice)
  if (storeLoading || !store) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        {authError ? (
          <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-400">{authError}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
              >
                {lang === 'si' ? 'නැවත උත්සාහ කරන්න' : 'Retry'}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                {t.auth.signOut}
              </button>
            </div>
          </div>
        ) : (
          <div className="text-sm font-medium text-slate-500 dark:text-slate-400">Preparing store register...</div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col pb-20 md:pb-0">
      <OfflineIndicator lang={lang} hasPendingSync={hasPendingSync} />
      {/* 3-Zone Top Navigation Bar (Compact 48px on mobile, 64px on desktop) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Store Logo + Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className="inline-flex items-center gap-2.5 font-display text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 text-left max-w-[200px] sm:max-w-xs"
          >
            {store.logoUrl && (
              <img
                src={store.logoUrl}
                alt={store.storeName}
                className="w-7 h-7 md:w-8 md:h-8 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            )}
            <span className="truncate">{store.storeName}</span>
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-teal-600 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Quick Theme Toggle & Account Email */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
              {user.email}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.settings.darkMode}
              title={t.settings.darkMode}
              className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'register' && (
          <RegisterView
            store={store}
            products={products}
            categories={categories}
            customers={customers}
            heldOrders={heldOrders}
            cart={cart}
            selectedCustomerId={selectedCustomerId}
            discountPercent={discountPercent}
            lang={lang}
            seedingStarter={seedingStarter}
            onAddToCart={handleAddToCart}
            onAddCustomItem={handleAddCustomItem}
            onUpdateCartQty={handleUpdateCartQty}
            onRemoveCartItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onSelectCustomer={setSelectedCustomerId}
            onChangeDiscount={setDiscountPercent}
            onHoldOrder={handleHoldOrder}
            onResumeHeldOrder={handleResumeHeldOrder}
            onDeleteHeldOrder={handleDeleteHeldOrder}
            onCompleteSale={handleCompleteSale}
            onLoadStarterCatalog={handleLoadStarterCatalog}
            onSaveCustomer={handleSaveCustomer}
            onOpenNewProduct={() => {
              setActiveTab('inventory');
              setOpenNewProductFromRegister(true);
            }}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView
            orders={orders}
            store={store}
            lang={lang}
            onInspectOrder={(order) => void handleInspectOrder(order)}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            products={products}
            categories={categories}
            store={store}
            lang={lang}
            seedingStarter={seedingStarter}
            externalModalOpen={openNewProductFromRegister}
            onCloseExternalModal={() => setOpenNewProductFromRegister(false)}
            onSaveProduct={handleSaveProduct}
            onAdjustStock={handleAdjustStock}
            onDeleteProduct={handleDeleteProduct}
            onAddCategory={handleAddCategory}
            onDeleteCategory={handleDeleteCategory}
            onLoadStarterCatalog={handleLoadStarterCatalog}
          />
        )}

        {activeTab === 'customers' && (
          <CustomersView
            customers={customers}
            store={store}
            lang={lang}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onStartOrderForCustomer={(customerId) => {
              setSelectedCustomerId(customerId);
              setActiveTab('register');
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            store={store}
            orders={orders}
            products={products}
            categories={categories}
            userEmail={user.email}
            lang={lang}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSaveSettings={handleSaveSettings}
            onBuildBackupPayload={handleBuildBackupPayload}
            onRestoreBackup={handleRestoreBackup}
            onSwitchAccount={handleSwitchAccount}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (56px height + safe area, <= 15% mobile sticky cap) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center h-14 pb-safe px-1"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors whitespace-nowrap ${
                isActive ? 'text-teal-700 dark:text-teal-400 font-semibold' : 'text-slate-500 dark:text-slate-400 font-medium'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className="text-[10px] tracking-tight truncate max-w-[64px]">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Printable / Digital Receipt Modal */}
      {receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          items={receiptItems}
          store={store}
          lang={lang}
          loadingItems={loadingReceiptItems}
          onClose={() => setReceiptOrder(null)}
          onRefund={handleRefundOrder}
        />
      )}
    </div>
  );
}
