import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BLUEPRINT_LIMITS,
  clampString,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  sanitizeSlug,
  signInWithGoogle,
  signOutFirebase,
  subscribeFirebaseAuth,
  testConnection,
} from '../firebase';
import type { Product } from '../types/commerce';

export interface WishlistRecord {
  ownerUid: string;
  productId: string;
  slug: string;
  name: string;
  nameBn: string;
  category: string;
  priceBdt: number;
  mediaKey: string;
  selectedSize: string;
  selectedColor: string;
  addedAt?: unknown;
}

export interface SheetSyncLogRecord {
  id: string;
  ownerUid: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  direction: 'read' | 'export_catalogue' | 'export_orders';
  rowCount: number;
  syncedAt?: unknown;
}

export interface WishlistToastItem {
  id: string;
  productId: string;
  name: string;
  nameBn: string;
  category: string;
  priceBdt: number;
  mediaKey: string;
  selectedSize: string;
  selectedColor: string;
  totalSaved: number;
}

interface FirebaseContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  firestoreStatus: 'connecting' | 'connected' | 'offline';
  workspaceToken: string | null;
  needsWorkspaceAuth: boolean;
  wishlist: WishlistRecord[];
  wishlistIds: Set<string>;
  wishlistToast: WishlistToastItem | null;
  dismissWishlistToast: () => void;
  sheetSyncLogs: SheetSyncLogRecord[];
  authBusy: boolean;
  authError: string;
  signInGoogle: (includeWorkspaceScopes?: boolean) => Promise<string | null>;
  signOutGoogle: () => Promise<void>;
  toggleWishlist: (
    product: Product,
    selectedSize?: string,
    selectedColor?: string
  ) => Promise<boolean>;
  removeWishlistItem: (productId: string) => Promise<void>;
  clearWishlist: () => Promise<void>;
  logSheetSync: (entry: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    sheetName: string;
    direction: 'read' | 'export_catalogue' | 'export_orders';
    rowCount: number;
  }) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({
  children,
  preferredLang = 'en',
}: {
  children: ReactNode;
  preferredLang?: 'en' | 'bn';
}) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState<'connecting' | 'connected' | 'offline'>('connecting');
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [wishlist, setWishlist] = useState<WishlistRecord[]>([]);
  const [wishlistToast, setWishlistToast] = useState<WishlistToastItem | null>(null);
  const [sheetSyncLogs, setSheetSyncLogs] = useState<SheetSyncLogRecord[]>([]);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const dismissWishlistToast = useCallback(() => {
    setWishlistToast(null);
  }, []);

  useEffect(() => {
    let active = true;
    void testConnection()
      .then((online) => {
        if (active) setFirestoreStatus(online ? 'connected' : 'offline');
      })
      .catch(() => {
        if (active) setFirestoreStatus('offline');
      });
    const unsub = subscribeFirebaseAuth((user, token) => {
      setFirebaseUser(user);
      setWorkspaceToken(token);
      setAuthReady(true);
      if (!user) {
        setWishlist([]);
        setSheetSyncLogs([]);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const ensureUserDocs = useCallback(
    async (user: User, hasWorkspaceToken: boolean) => {
      if (!user.emailVerified) return;
      const uid = sanitizeId(user.uid);
      const userPath = `users/${uid}`;
      const userRef = doc(db, 'users', uid);

      try {
        const snap = await getDoc(userRef);
        const safeName = clampString(
          user.displayName || user.email?.split('@')[0] || 'Guest Shopper',
          BLUEPRINT_LIMITS.displayNameMax,
          'Guest Shopper'
        );
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid,
            displayName: safeName,
            preferredLang: preferredLang === 'bn' ? 'bn' : 'en',
            workspaceConnected: hasWorkspaceToken,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(userRef, {
            displayName: safeName,
            preferredLang: preferredLang === 'bn' ? 'bn' : 'en',
            workspaceConnected: Boolean(hasWorkspaceToken || snap.data()?.workspaceConnected),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }

      const privatePath = `users/${uid}/private/info`;
      const privateRef = doc(db, 'users', uid, 'private', 'info');
      try {
        await setDoc(
          privateRef,
          {
            ownerUid: uid,
            email: clampString(
              user.email || `${uid}@users.local`,
              BLUEPRINT_LIMITS.emailMax,
              `${uid}@users.local`
            ),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, privatePath);
      }
    },
    [preferredLang]
  );

  // Sync user doc + attach real-time listeners only when authReady && firebaseUser
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let active = true;

    const uid = sanitizeId(firebaseUser.uid);
    const wishlistPath = `users/${uid}/wishlist`;
    const logsPath = `users/${uid}/sheetSyncLogs`;

    void ensureUserDocs(firebaseUser, Boolean(workspaceToken)).catch((err) => {
      console.error('Failed ensuring Firestore user profile:', err);
    });

    const wishlistQuery = query(collection(db, 'users', uid, 'wishlist'), limit(100));
    const unsubWishlist = onSnapshot(
      wishlistQuery,
      (snap) => {
        if (!active) return;
        const next: WishlistRecord[] = [];
        snap.forEach((docSnap) => {
          next.push(docSnap.data() as WishlistRecord);
        });
        setWishlist(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, wishlistPath);
      }
    );

    const logsQuery = query(
      collection(db, 'users', uid, 'sheetSyncLogs'),
      orderBy('syncedAt', 'desc'),
      limit(12)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        if (!active) return;
        const next: SheetSyncLogRecord[] = [];
        snap.forEach((docSnap) => {
          next.push({
            id: docSnap.id,
            ...(docSnap.data() as Omit<SheetSyncLogRecord, 'id'>),
          });
        });
        setSheetSyncLogs(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, logsPath);
      }
    );

    return () => {
      active = false;
      unsubWishlist();
      unsubLogs();
    };
  }, [authReady, firebaseUser, workspaceToken, ensureUserDocs]);

  const signInGoogle = useCallback(
    async (includeWorkspaceScopes = true): Promise<string | null> => {
      setAuthBusy(true);
      setAuthError('');
      try {
        const { user, accessToken } = await signInWithGoogle(includeWorkspaceScopes);
        setFirebaseUser(user);
        setWorkspaceToken(accessToken);
        await ensureUserDocs(user, Boolean(accessToken));
        return accessToken;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
        setAuthError(msg);
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureUserDocs]
  );

  const signOutGoogle = useCallback(async () => {
    setAuthError('');
    await signOutFirebase();
    setFirebaseUser(null);
    setWorkspaceToken(null);
    setWishlist([]);
    setSheetSyncLogs([]);
  }, []);

  const wishlistIds = useMemo(
    () => new Set(wishlist.map((item) => item.productId)),
    [wishlist]
  );

  const toggleWishlist = useCallback(
    async (product: Product, selectedSize?: string, selectedColor?: string): Promise<boolean> => {
      let currentUser = firebaseUser;
      if (!currentUser) {
        await signInGoogle(true);
        currentUser = auth.currentUser;
        if (!currentUser) {
          return false;
        }
      }
      if (!currentUser.emailVerified) {
        setAuthError('Please verify your Google account email to save cloud wishlist items.');
        return false;
      }

      const uid = sanitizeId(currentUser.uid);
      const productId = sanitizeId(product.id);
      const itemPath = `users/${uid}/wishlist/${productId}`;
      const itemRef = doc(db, 'users', uid, 'wishlist', productId);

      if (wishlistIds.has(productId)) {
        try {
          await deleteDoc(itemRef);
          setWishlistToast((prev) => (prev?.productId === productId ? null : prev));
          return false;
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, itemPath);
        }
      }

      let defaultSize = 'M';
      let defaultColor = 'Obsidian';
      try {
        const sizes = JSON.parse(product.sizes_json || '["M"]') as string[];
        if (sizes[0]) defaultSize = sizes[0];
      } catch {
        // fallback
      }
      try {
        const colors = JSON.parse(product.colors_json || '["Obsidian"]') as string[];
        if (colors[0]) defaultColor = colors[0];
      } catch {
        // fallback
      }

      const safeName = clampString(product.name, BLUEPRINT_LIMITS.productNameMax, 'Garment');
      const safeNameBn = clampString(product.name_bn || product.name, BLUEPRINT_LIMITS.productNameMax, 'পোশাক');
      const safeCategory = clampString(product.category, BLUEPRINT_LIMITS.categoryMax, 'Apparel');
      const safePriceBdt = Math.max(0, Math.min(10000000, Number(product.price_bdt) || 0));
      const safeMediaKey = clampString(product.media_key, BLUEPRINT_LIMITS.mediaKeyMax, 'hero_editorial');
      const safeSize = clampString(selectedSize || defaultSize, BLUEPRINT_LIMITS.sizeMax, 'M');
      const safeColor = clampString(selectedColor || defaultColor, BLUEPRINT_LIMITS.colorMax, 'Obsidian');

      try {
        await ensureUserDocs(currentUser, Boolean(workspaceToken));
        await setDoc(itemRef, {
          ownerUid: uid,
          productId,
          slug: sanitizeSlug(product.slug),
          name: safeName,
          nameBn: safeNameBn,
          category: safeCategory,
          priceBdt: safePriceBdt,
          mediaKey: safeMediaKey,
          selectedSize: safeSize,
          selectedColor: safeColor,
          addedAt: serverTimestamp(),
        });
        setWishlistToast({
          id: `${productId}_${Date.now()}`,
          productId,
          name: safeName,
          nameBn: safeNameBn,
          category: safeCategory,
          priceBdt: safePriceBdt,
          mediaKey: safeMediaKey,
          selectedSize: safeSize,
          selectedColor: safeColor,
          totalSaved: wishlistIds.size + 1,
        });
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, itemPath);
      }
    },
    [firebaseUser, wishlistIds, ensureUserDocs, workspaceToken, signInGoogle]
  );

  const removeWishlistItem = useCallback(
    async (productId: string) => {
      if (!firebaseUser) return;
      const uid = sanitizeId(firebaseUser.uid);
      const safeProdId = sanitizeId(productId);
      const itemPath = `users/${uid}/wishlist/${safeProdId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'wishlist', safeProdId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, itemPath);
      }
    },
    [firebaseUser]
  );

  const clearWishlist = useCallback(async () => {
    if (!firebaseUser) return;
    const uid = sanitizeId(firebaseUser.uid);
    try {
      const batch = writeBatch(db);
      for (const item of wishlist) {
        const ref = doc(db, 'users', uid, 'wishlist', sanitizeId(item.productId));
        batch.delete(ref);
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/wishlist`);
    }
  }, [firebaseUser, wishlist]);

  const logSheetSync = useCallback(
    async (entry: {
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetName: string;
      direction: 'read' | 'export_catalogue' | 'export_orders';
      rowCount: number;
    }) => {
      if (!firebaseUser || !firebaseUser.emailVerified) return;
      const uid = sanitizeId(firebaseUser.uid);
      const logId = sanitizeId(`sync_${Date.now()}`);
      const logPath = `users/${uid}/sheetSyncLogs/${logId}`;

      try {
        await ensureUserDocs(firebaseUser, Boolean(workspaceToken));
        await setDoc(doc(db, 'users', uid, 'sheetSyncLogs', logId), {
          ownerUid: uid,
          spreadsheetId: sanitizeId(entry.spreadsheetId, 'sheet'),
          spreadsheetTitle: clampString(
            entry.spreadsheetTitle,
            BLUEPRINT_LIMITS.spreadsheetTitleMax,
            'Spreadsheet'
          ),
          sheetName: clampString(entry.sheetName, BLUEPRINT_LIMITS.sheetNameMax, 'Sheet1'),
          direction: entry.direction,
          rowCount: Math.max(0, Math.min(BLUEPRINT_LIMITS.maxRowCount, Math.floor(entry.rowCount))),
          syncedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, logPath);
      }
    },
    [firebaseUser, ensureUserDocs, workspaceToken]
  );

  const value: FirebaseContextValue = {
    firebaseUser,
    authReady,
    firestoreStatus,
    workspaceToken,
    needsWorkspaceAuth: !firebaseUser || !workspaceToken,
    wishlist,
    wishlistIds,
    wishlistToast,
    dismissWishlistToast,
    sheetSyncLogs,
    authBusy,
    authError,
    signInGoogle,
    signOutGoogle,
    toggleWishlist,
    removeWishlistItem,
    clearWishlist,
    logSheetSync,
  };

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
